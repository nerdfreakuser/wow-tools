-- Follows a journey: where the player is along it, where the arrow points,
-- and when to move on. Lengths in yards; angles counter-clockwise from north,
-- the way GetPlayerFacing counts.
local _, RP = ...

local AHEAD = 18     -- the next instruction shows this far before the turn
local BEND = 9       -- the arrow swings to the next bend this far before it
local STRAY = 70     -- further than this from the path is off course
local ARRIVE = 20
local OVER = 30       -- close enough when flying in from above
local CLOSE = 3       -- seconds from arriving to the window closing itself
local DOCK = 40       -- ships stop a little way off the end of the dock
local sqrt, atan2, min, max, huge = math.sqrt, math.atan2, math.min, math.max, math.huge

local function dist(n, w, p) return sqrt((p.n - n) ^ 2 + (p.w - w) ^ 2) end

-- Nearest spot on a path between two lengths along it: yards away, length along
local function nearest(step, n, w, from, to)
    local best, at = huge, 0
    local pts = step.path
    for i = 2, #pts do
        local a, b = pts[i - 1], pts[i]
        if b.at >= from and a.at <= to then
            local dn, dw = b.n - a.n, b.w - a.w
            local len = b.at - a.at
            local t = len > 0 and ((n - a.n) * dn + (w - a.w) * dw) / (len * len) or 0
            if len > 0 then t = max(max(0, (from - a.at) / len), min(min(1, (to - a.at) / len), t)) end
            local d = sqrt((a.n + dn * t - n) ^ 2 + (a.w + dw * t - w) ^ 2)
            if d < best - 0.01 then best, at = d, a.at + len * t end
        end
    end
    return best, at
end

local function pointAt(step, at)
    local pts = step.path
    for i = 2, #pts do
        local a, b = pts[i - 1], pts[i]
        if b.at >= at and b.at > a.at then
            local t = max(0, (at - a.at) / (b.at - a.at))
            return { n = a.n + (b.n - a.n) * t, w = a.w + (b.w - a.w) * t }
        end
    end
    return pts[#pts]
end

-- No written path to keep to: flying, or land the website has no path for. The arrow points straight at each stop in turn.
local function direct(step) return step.path and #step.says == 0 end

-- Argus: the Vindicaar can be docked over any of three zones, and a route only knows one of them.
-- Aboard it, the player counts as being on the copy the current step means.
local ARGUS, BERTHS = 1669, { { n = 500, w = 1470 }, { n = 4727, w = 9862 }, { n = -2636, w = 8699 } }
local function berth(land, p)
    if land ~= ARGUS or not p then return end
    for _, b in ipairs(BERTHS) do if dist(p.n, p.w, b) < 200 then return b end end
end
-- How far to move the player's position, and whether they have just come aboard where this step leads
local function docked(step, n, w, land)
    local here = berth(land, { n = n, w = w })
    if not here then return 0, 0 end
    local from = step.start and berth(step.start.land, step.start)
    local to = step.finish and berth(step.finish.land, step.finish)
    if step.path then
        from = berth(step.land, step.path[1])
        if from ~= berth(step.land, step.path[#step.path]) then from = nil end
    end
    local want = from or to
    if not want then return 0, 0 end
    return want.n - here.n, want.w - here.w, to and not from
end

---------------------------------------------------------------------------
-- Starting, stopping, moving on
---------------------------------------------------------------------------
function RP:StartJourney(journey, step, along)
    self.journey = journey
    self.step = min(max(step or 1, 1), #journey.steps)
    self.along = along or 0
    self.said, self.arrived, self.off, self.hold, self.fresh, self.closing = nil, nil, nil, nil, true, nil
    self.db.code = journey.code
    self:SaveSpot()
    if self.CloseWhy then self:CloseWhy() end
    self:Changed()
end

function RP:StopJourney()
    if self.CloseWhy then self:CloseWhy() end
    self.journey, self.goal, self.arrived, self.closing = nil, nil, nil, nil
    self.db.code, self.db.step, self.db.along = nil, nil, nil
    self:Changed()
end

function RP:SaveSpot()
    self.db.step, self.db.along = self.step, math.floor(self.along)
end

-- Keep the window open after all
function RP:CancelClose()
    self.closing = nil
    self:Changed()
end

-- chosen: the player pressed a button to get here, so the window doesn't close by itself
function RP:GoToStep(i, along, chosen)
    local journey = self.journey
    if not journey then return end
    if i > #journey.steps then
        self.arrived = true
        self.closing = self.db.autoclose and not chosen and GetTime() + CLOSE or nil
        self.goal = nil
        self.db.code, self.db.step, self.db.along = nil, nil, nil
        self:Chime(true)
        return self:Changed()
    end
    self.step, self.along, self.arrived, self.off, self.closing = max(1, i), along or 0, nil, nil, nil
    self:SaveSpot()
    self:Chime()
    self:Changed()
end

-- The buttons: the next or last instruction, or step when there is none
function RP:Skip(by)
    local journey = self.journey
    if not journey then return end
    self.fresh = nil
    if self.arrived then
        if by < 0 then self.db.code = journey.code; self:GoToStep(#journey.steps) end
        return
    end
    local step = journey.steps[self.step]
    local k = self:SayIndex(step)
    if k and by > 0 and k < #step.says then self.along = step.says[k].at
    elseif k and by < 0 and k > 1 then self.along = k > 2 and step.says[k - 2].at or 0
    else
        self:GoToStep(self.step + by, nil, true)
        self.hold = GetTime() + 8
        return
    end
    self.hold = GetTime() + 8 -- leave the player's choice alone for a moment
    self:SaveSpot()
    self:Changed()
end

-- Which of a step's instructions applies at self.along
function RP:SayIndex(step)
    for i, s in ipairs(step.says) do
        if self.along < s.at - AHEAD or i == #step.says then return i end
    end
end

---------------------------------------------------------------------------
-- Tracking, several times a second
---------------------------------------------------------------------------
-- Has a flight, boat, portal or lift brought the player to its other end?
local function landed(self, step, n, w, land)
    local finish, start = step.finish, step.start
    if land == finish.land then
        local reach = 150
        if start and start.land == land then
            local apart = dist(start.n, start.w, finish)
            reach = min(150, max(12, apart * 0.4))
            if apart < 25 then reach = 0 end -- straight up or down: the next path tells
        end
        if dist(n, w, finish) <= reach then return 0 end
    end
    local after = self.journey.steps[self.step + 1]
    if after and after.path and after.land == land then
        local d, at = nearest(after, n, w, 0, after.length)
        local away = start and start.land == land and dist(n, w, start) or huge
        if d < 40 and at > 50 and away > 60 then return at end
    end
end

-- Off course: is the player on a later part of the trip instead?
local function rejoin(self, n, w, land)
    local steps = self.journey.steps
    for i = self.step, #steps do
        local s = steps[i]
        if s.path and s.land == land then
            local d, at = nearest(s, n, w, i == self.step and self.along or 0, s.length)
            if d < 45 then return i, at end
        end
    end
end

-- Works out self.goal = { yards, angle, n, w, land, note, off } and self.left
function RP:Track()
    local journey = self.journey
    if self.closing and GetTime() >= self.closing then return self:StopJourney() end
    if not journey or self.arrived then self.goal = nil return end
    local step = journey.steps[self.step]
    local n, w, land = self:PlayerPos()
    if self:OnTaxi() then
        self.goal, self.wasFlying = { note = "In flight" }, true
        return
    end
    if not n then
        -- through the door of the dungeon the trip was for
        local last = step.path and self.step == #journey.steps and step.length - self.along < 90
        if last and IsInInstance() then return self:GoToStep(self.step + 1) end
        self.goal = { note = IsInInstance() and "Waiting until you're back outside" or "The game isn't sharing your position here" }
        return
    end
    local held = self.hold and GetTime() < self.hold
    local dn, dw, boarded = docked(step, n, w, land)
    n, w, self.shiftN, self.shiftW = n + dn, w + dw, dn, dw
    if step.finish then
        local at = not held and (boarded and 0 or landed(self, step, n, w, land))
        if at then
            self:GoToStep(self.step + 1, at)
            return self:Track()
        end
        if self.wasFlying or self.fresh then -- got off early, or the route was loaded part way
            local i, along = rejoin(self, n, w, land)
            if i and not held then self.wasFlying = nil; self.fresh = nil; self:GoToStep(i, along) return self:Track() end
        end
        self.wasFlying, self.fresh = nil, nil
        self:Aim(step.start, n, w, land, step)
        if self.goal.note then self.goal.note = "On the way" end
        return
    end
    self.wasFlying = nil
    if land ~= step.land then
        local i, along = rejoin(self, n, w, land)
        if i and not held then self:GoToStep(i, along) return self:Track() end
        self:Aim({ land = step.land }, n, w, land, step)
        return
    end
    if direct(step) then
        local d, at = nearest(step, n, w, 0, step.length)
        if self.fresh and not held then -- loaded part way through the trip
            if d <= STRAY then self.along = at
            else
                local i, along = rejoin(self, n, w, land)
                if i and i ~= self.step then self.fresh = nil; self:GoToStep(i, along) return self:Track() end
            end
        end
        self.fresh, self.off = nil, nil
        local pts, k = step.path, 2
        while k < #pts and pts[k].at <= self.along + 1 do k = k + 1 end
        local yards = dist(n, w, pts[k])
        if yards < (step.kind == "fly" and OVER or ARRIVE) and not held then
            if k == #pts then self:GoToStep(self.step + 1) else self.along = pts[k].at + 1 end
            return self:Track()
        end
        self.along = max(pts[k - 1].at, pts[k].at - yards)
        self:Aim({ n = pts[k].n, w = pts[k].w, land = step.land }, n, w, land, step)
        return
    end
    if not held then
        local d, at = nearest(step, n, w, max(0, self.along - 60), self.along + 260)
        if d > STRAY then
            local i, along = rejoin(self, n, w, land)
            if i and i ~= self.step then self:GoToStep(i, along) return self:Track() end
            if along then d, at = 0, along end
        end
        self.off = d > STRAY and d or nil
        if not self.off then self.along = at end
        self.fresh = nil
        local final = step.path[#step.path]
        local after = journey.steps[self.step + 1]
        local reach = after and (after.kind == "boat" or after.kind == "zeppelin" or after.kind == "airship") and DOCK or ARRIVE
        if not self.off and step.length - self.along < reach + 5 and dist(n, w, final) < reach then
            self:GoToStep(self.step + 1)
            return self:Track()
        end
    end
    if self.off and not held then
        local d, at = nearest(step, n, w, self.along, step.length)
        local p = pointAt(step, at)
        p.land = step.land
        self:Aim(p, n, w, land, step)
        self.goal.off = d
        return
    end
    -- the next checkpoint: the first bend that isn't already underfoot
    local pts, target, index = step.path, step.path[#step.path], #step.path
    for i = 2, #pts do
        if pts[i].at > self.along + BEND then target, index = pts[i], i break end
    end
    self:Aim({ n = target.n, w = target.w, land = step.land }, n, w, land, step)
    self.goal.point = index
end

function RP:Aim(p, n, w, land, step)
    local goal = { land = p and p.land }
    if p and p.n and p.land == land then
        goal.n, goal.w = p.n - (self.shiftN or 0), p.w - (self.shiftW or 0) -- where it really is
        goal.yards = dist(n, w, p)
        goal.angle = atan2(p.w - w, p.n - n)
    elseif p and p.land and p.land ~= land then
        goal.note = "On another continent"
    end
    self.goal = goal
    -- a new instruction gets a chime
    local say = step.path and self:SayIndex(step)
    local key = self.step .. ":" .. tostring(say)
    if self.said and self.said ~= key and not self.quiet then self:Chime() end
    if self.said ~= key then
        self.said = key
        self:SaveSpot()
        self:Changed()
    end
end

---------------------------------------------------------------------------
-- What to show
---------------------------------------------------------------------------
function RP:Now()
    local journey = self.journey
    if not journey then return end
    if self.arrived then
        local closing = self.closing and min(CLOSE, max(1, math.ceil(self.closing - GetTime())))
        return { title = "You've arrived", text = journey.to, done = true, closing = closing }
    end
    local step, goal = journey.steps[self.step], self.goal or {}
    local now = { title = step.text, text = step.detail, note = goal.note, angle = goal.angle, yards = goal.yards }
    if step.path then
        local k = self:SayIndex(step)
        local say = k and step.says[k]
        now.text = say and say.text or step.detail
        -- one short line; the reasons open in their own window (UI/Why.lua)
        local here = say and say.warn
        if here or step.danger then
            now.warn = step.danger or "Danger on this stretch"
            now.why = {}
            for _, r in ipairs(step.reasons or {}) do now.why[#now.why + 1] = r end
            if here then now.why[#now.why + 1] = "On this stretch: " .. here .. "." end
        end
        now.left = max(0, (say and say.at or step.length) - self.along)
        if goal.off then
            now.off = true
            now.note = string.format("Off the path: %d yd back to it", goal.off)
        end
    elseif goal.yards and goal.yards > 60 then
        now.left = goal.yards
    end
    local after = journey.steps[self.step + 1]
    now.next = after and after.text or nil
    local seconds = step.path and step.seconds * (1 - self.along / max(1, step.length)) or step.seconds
    for i = self.step + 1, #journey.steps do seconds = seconds + journey.steps[i].seconds end
    now.minutes = max(1, math.floor(seconds / 60 + 0.5))
    now.count = string.format("Step %d of %d", self.step, #journey.steps)
    return now
end

function RP:Chime(final)
    if self.db.sound and not self.quiet then
        local sound = final and SOUNDKIT.IG_QUEST_LIST_COMPLETE or SOUNDKIT.IG_MAINMENU_OPTION_CHECKBOX_ON
        if sound then PlaySound(sound) end
    end
end

-- Something other than the arrow changed: redraw text, map and TomTom
function RP:Changed()
    if self.UpdatePanel then self:Try("panel", self.UpdatePanel, self) end
    if self.DrawMap then self:Try("map", self.DrawMap, self) end
end
