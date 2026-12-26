-- The route as a dotted line on the world map, and TomTom's arrow if wanted
local _, RP = ...

local overlay
local dots, used = {}, 0
local MAX_DOTS = 700

local geo = {}
-- How a map lies on the world: its north-west corner and size in yards
local function lie(mapID)
    if geo[mapID] then return geo[mapID] end
    local land, corner = C_Map.GetWorldPosFromMapPos(mapID, CreateVector2D(0, 0))
    local _, middle = C_Map.GetWorldPosFromMapPos(mapID, CreateVector2D(0.5, 0.5))
    if not (land and corner and middle) then return end
    local top, left = corner:GetXY()
    local n, w = middle:GetXY()
    local g = { land = land, top = top, left = left, height = (top - n) * 2, width = (left - w) * 2 }
    if g.width <= 0 or g.height <= 0 then return end
    geo[mapID] = g
    return g
end

local function toMap(g, n, w) return (g.left - w) / g.width, (g.top - n) / g.height end

local function dot(x, y, size, r, g, b, a, layer)
    if x < 0 or x > 1 or y < 0 or y > 1 or used >= MAX_DOTS then return end
    used = used + 1
    local t = dots[used]
    if not t then
        t = overlay:CreateTexture(nil, "ARTWORK")
        t:SetTexture("Interface\\AddOns\\WoWRoutePlanner\\Media\\dot")
        dots[used] = t
    end
    local canvas = WorldMapFrame:GetCanvas()
    local width, height = canvas:GetSize()
    t:SetDrawLayer("ARTWORK", layer or 0)
    t:SetSize(size, size)
    t:SetVertexColor(r, g, b, a or 1)
    t:ClearAllPoints()
    t:SetPoint("CENTER", overlay, "TOPLEFT", x * width, -y * height)
    t:Show()
end

function RP:DrawMap()
    if not (overlay and WorldMapFrame:IsShown()) then return end
    used = 0
    local journey, mapID = self.journey, WorldMapFrame:GetMapID()
    local g = journey and self.db.path and mapID and lie(mapID)
    if g then
        local scale = WorldMapFrame:GetCanvasScale()
        if not scale or scale <= 0 then scale = 1 end
        local width = WorldMapFrame:GetCanvas():GetSize()
        -- the markers first: they matter most, and there are only so many dots
        local last = journey.steps[#journey.steps]
        local goal = last.path and last.path[#last.path] or last.finish
        if (last.land or last.finish and last.finish.land) == g.land then
            local x, y = toMap(g, goal.n, goal.w)
            dot(x, y, 18 / scale, 1, 0.95, 0.8, 1, 4)
            dot(x, y, 12 / scale, 0.75, 0.12, 0.06, 1, 5)
        end
        for _, step in ipairs(journey.steps) do
            for _, p in ipairs({ step.start or false, step.finish or false }) do
                if p and p.land == g.land then
                    local x, y = toMap(g, p.n, p.w)
                    dot(x, y, 14 / scale, 0.05, 0.1, 0.25, 1, 2)
                    dot(x, y, 9 / scale, 0.5, 0.8, 1, 1, 3)
                end
            end
        end
        local gap, markers = 9 / scale / width * g.width, used -- yards between dots, 9 pixels apart on screen
        for _ = 1, 16 do -- zoomed far in on a long route there can be too many: space them wider, so the end isn't lost
            used = markers
            self:DrawPath(g, scale, gap)
            if used < MAX_DOTS then break end
            gap = gap * 1.4
        end
    end
    for i = used + 1, #dots do dots[i]:Hide() end
    overlay:Show()
end

function RP:DrawPath(g, scale, gap)
    for i, step in ipairs(self.journey.steps) do
        local past = self.arrived or i < self.step
        if step.path and step.land == g.land then
            local k, nextDot = 1, 0
            local pts = step.path
            while nextDot <= step.length and k < #pts do
                while k < #pts - 1 and pts[k + 1].at < nextDot do k = k + 1 end
                local a, b = pts[k], pts[k + 1]
                local t = b.at > a.at and math.min(1, (nextDot - a.at) / (b.at - a.at)) or 0
                local x, y = toMap(g, a.n + (b.n - a.n) * t, a.w + (b.w - a.w) * t)
                local done = past or (i == self.step and nextDot < self.along)
                if done then dot(x, y, 5 / scale, 0.55, 0.5, 0.42, 0.8)
                else
                    dot(x, y, 8 / scale, 0.1, 0.03, 0, 0.9, 0)
                    dot(x, y, 5 / scale, 1, 0.86, 0.4, 1, 1)
                end
                nextDot = nextDot + gap
            end
        elseif step.start and step.start.land == g.land and step.finish.land == g.land then
            local a, b = step.start, step.finish
            local n = math.floor(math.sqrt((a.n - b.n) ^ 2 + (a.w - b.w) ^ 2) / gap / 1.6)
            for k = 1, n - 1 do
                local x, y = toMap(g, a.n + (b.n - a.n) * k / n, a.w + (b.w - a.w) * k / n)
                dot(x, y, 4 / scale, 0.45, 0.75, 1, past and 0.4 or 0.9)
            end
        end
    end
end

function RP:InitMap()
    if overlay or not (WorldMapFrame and MapCanvasDataProviderMixin) then return end
    local canvas = WorldMapFrame:GetCanvas()
    overlay = CreateFrame("Frame", nil, canvas)
    overlay:SetAllPoints(canvas)
    overlay:SetFrameLevel(2050)
    local provider = CreateFromMixins(MapCanvasDataProviderMixin)
    local function draw() RP:Try("map", RP.DrawMap, RP) end
    function provider:RemoveAllData() overlay:Hide() end
    function provider:RefreshAllData() draw() end
    function provider:OnMapChanged() draw() end
    function provider:OnCanvasScaleChanged() draw() end
    WorldMapFrame:AddDataProvider(provider)
end

function RP:OpenMap()
    if InCombatLockdown() then return self:Print("The map can't be opened by addons in combat.") end
    local map = C_Map.GetBestMapForUnit("player")
    if not map then return end
    if C_Map.OpenWorldMap then C_Map.OpenWorldMap(map) elseif OpenWorldMap then OpenWorldMap(map) end -- the second is Classic's
end

---------------------------------------------------------------------------
-- TomTom: one waypoint, moved along with our arrow
---------------------------------------------------------------------------
local waypoint, shownAt
function RP:UpdateTomTom()
    if not (TomTom and TomTom.AddWaypoint) then return end
    local goal = self.db.tomtom and self.journey and not self.arrived and self.goal
    local n, w = goal and goal.n, goal and goal.w
    local key = n and string.format("%d:%.0f:%.0f", goal.land, n, w)
    -- back to the path, the nearest point slides: only follow it in larger moves
    if key and shownAt and goal.off and waypoint and shownAt.off
        and math.abs(shownAt.n - n) + math.abs(shownAt.w - w) < 60 then return end
    if key == (shownAt and shownAt.key) then return end
    if waypoint then self:Try("TomTom remove", TomTom.RemoveWaypoint, TomTom, waypoint) end
    waypoint, shownAt = nil, nil
    if not key then return end
    local map = C_Map.GetBestMapForUnit("player")
    local g = map and lie(map)
    local x, y
    if g and g.land == goal.land then x, y = toMap(g, n, w) end
    if not x or x < 0 or x > 1 or y < 0 or y > 1 then
        local found, pos = C_Map.GetMapPosFromWorldPos(goal.land, CreateVector2D(n, w))
        if not (found and pos) then return end
        map, x, y = found, pos:GetXY()
    end
    shownAt = { key = key, n = n, w = w, off = goal.off }
    waypoint = self:Try("TomTom add", TomTom.AddWaypoint, TomTom, map, x, y, {
        title = self.journey.steps[self.step].text, from = "Route Planner",
        persistent = false, silent = true, minimap = true, world = false, crazy = true,
        cleardistance = 0, arrivaldistance = 0, -- we move it on ourselves
    })
end
