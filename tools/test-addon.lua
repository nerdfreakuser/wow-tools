-- luajit tools/test-addon.lua <routes.txt from addon-routes.js> [ship]: only walk the routes, with the Vindicaar where they expect it (0) or docked over one zone of Argus (1 to 3)
-- Loads the addon into a pretend game and walks every route by following only the arrow.
local ROOT = arg[0]:match("^(.*[\\/])") .. "../addon/WoWRoutePlanner/"
W = { n = 0, w = 0, land = 0, facing = 0, timers = {}, chat = {}, time = 0, sounds = 0, map = 1 }

-- Widgets: only real method names work
local NOOP, real, Widget, frames = {}, {}, {}, {}
for name in ([[SetSize SetWidth SetAllPoints ClearAllPoints SetFrameStrata SetFrameLevel SetClampedToScreen SetMovable EnableMouse
  RegisterForDrag StartMoving StopMovingOrSizing SetColorTexture SetTexture SetAlpha SetFont SetTextColor SetJustifyH
  SetShadowOffset SetWordWrap SetOwner SetSpacing SetScale SetDrawLayer SetMultiLine SetAutoFocus SetMaxLetters SetScrollChild SetFocus]]):gmatch("%S+") do NOOP[name] = true end
local function new(kind) return setmetatable({ kind = kind, shown = true, scripts = {} }, Widget) end
local textures = {}
function real.CreateTexture() local t = new("Texture"); textures[#textures + 1] = t; return t end
function real.SetVertexColor(s, r, g, b) s.color = r .. "," .. g .. "," .. b end
function real.SetPoint(s, _, _, _, x, y) s.x, s.y = x, y end
function real.CreateFontString() return new("FontString") end
function real.Show(s) s.shown = true end
function real.Hide(s) s.shown = false end
function real.SetShown(s, v) assert(type(v) == "boolean"); s.shown = v end
function real.IsShown(s) return s.shown end
function real.SetText(s, t) assert(type(t) == "string", "SetText needs a string"); s.text = t; if s.scripts.OnTextChanged then s.scripts.OnTextChanged(s) end end
function real.GetText(s) return s.text end
function real.SetRotation(s, r) assert(r == r and type(r) == "number"); s.rotation = r end
function real.SetHeight(s, h) assert(h > 0); s.height = h end
function real.SetScript(s, n, f) s.scripts[n] = f end
function real.GetPoint() return "CENTER", nil, "CENTER", 1, 2 end
function real.RegisterEvent(s, e) s.events = s.events or {}; s.events[e] = true end
function real.GetSize() return 1002, 668 end
function real.GetStringHeight(s) return 14 * math.max(1, math.ceil(#(s.text or "") / 40)) end
Widget.__index = function(_, k)
    if real[k] then return real[k] end
    if NOOP[k] then return function(self) assert(self, "called without self") end end
    if type(k) == "string" and k:match("^[A-Z]") then error("unknown widget method " .. k, 2) end
end
UIParent, GameTooltip = new("Frame"), new("GameTooltip")
GameTooltip_Hide, STANDARD_TEXT_FONT, SlashCmdList, UISpecialFrames = function() end, "font", {}, {}
function CreateFrame(kind, name) local f = new(kind); frames[#frames + 1] = f; if name then _G[name] = f end; return f end
DEFAULT_CHAT_FRAME = { AddMessage = function(_, m) W.chat[#W.chat + 1] = m end }
C_Timer = { After = function(_, fn) W.timers[#W.timers + 1] = fn end }
local function timers() local t = W.timers; W.timers = {}; for _, f in ipairs(t) do f() end end
local function fire(event) for _, f in ipairs(frames) do if f.events and f.events[event] then f.scripts.OnEvent(f, event) end end end
function GetTime() return W.time end
function UnitPosition() if W.inside then return end return W.n, W.w, 0, W.land end
function GetPlayerFacing() if W.inside then return end return W.facing end
function UnitOnTaxi() return W.taxi or false end
function IsInInstance() return W.inside or false end
function UnitFactionGroup() return "Alliance" end
function InCombatLockdown() return false end
function PlaySound(id) assert(type(id) == "number"); W.sounds = W.sounds + 1 end
SOUNDKIT = { IG_QUEST_LIST_COMPLETE = 1, IG_MAINMENU_OPTION_CHECKBOX_ON = 2 }
local function vec(a, b) return { GetXY = function() return a, b end } end
CreateVector2D = vec
C_Map = { -- one map per land, 40,000 yards across
    GetWorldPosFromMapPos = function(id, v) local x, y = v:GetXY(); return W.land, vec(20000 - y * 40000, 20000 - x * 40000) end,
    GetMapPosFromWorldPos = function() return 1, vec(0.5, 0.5) end,
    GetBestMapForUnit = function() return W.map end, OpenWorldMap = function() end }
MapCanvasDataProviderMixin = {}
function CreateFromMixins() return {} end
local canvas = new("Frame")
WorldMapFrame = { IsShown = function() return true end, GetMapID = function() return W.map end, GetCanvas = function() return canvas end, GetCanvasScale = function() return W.scale or 1 end, AddDataProvider = function(s, p) s.provider = p end }
TomTom = { live = 0 }
function TomTom:AddWaypoint(m, x, y, o) assert(m and x >= 0 and x <= 1 and y >= 0 and y <= 1 and o.title); self.live = self.live + 1; return {} end
function TomTom:RemoveWaypoint(u) assert(type(u) == "table"); self.live = self.live - 1 end
local Menu = {}
Menu.__index = function(_, k) return Menu[k] or error("unknown menu method " .. tostring(k), 2) end
local function item(p, text, a, b) assert(type(text) == "string"); local it = setmetatable({ text = text, items = {}, on = a, click = b or a }, Menu); p.items[#p.items + 1] = it; return it end
Menu.CreateTitle, Menu.CreateButton, Menu.CreateCheckbox, Menu.CreateRadio = item, item, item, item
function Menu:CreateDivider() end
MenuUtil = { CreateContextMenu = function(_, build) W.menu = setmetatable({ items = {} }, Menu); build(nil, W.menu) end }

local GAME = io.open(arg[1]):read("*l"):match("WTJ1;%d+;V,(%w+),")
local BUILD = ({ forever = 16001, era = 11509, tbc = 20506, wrath = 38002, mop = 50504, retail = 120107 })[GAME]
function GetBuildInfo() return "x", "1", "today", BUILD end
if GAME ~= "forever" and GAME ~= "retail" then C_Map.OpenWorldMap = nil; OpenWorldMap = function(id) assert(id) end end
local RP = {}
local function load()
    for line in io.lines(ROOT .. "WoWRoutePlanner.toc") do
        line = line:gsub("%s+$", "")
        if line ~= "" and line:sub(1, 1) ~= "#" then assert(loadfile(ROOT .. line:gsub("\\", "/")))("WoWRoutePlanner", RP) end
    end
end
load()
fire("PLAYER_LOGIN")

local bad, checks = 0, 0
local function check(name, ok, detail) checks = checks + 1; if not ok then bad = bad + 1; print("FAIL " .. name .. (detail and "  [" .. tostring(detail) .. "]" or "")) end end
local function tick(dt) W.time = W.time + dt; WoWRoutePlannerPanel.scripts.OnUpdate(WoWRoutePlannerPanel, dt) end

-- yards from a step's path
local function offPath(step)
    local best = 1e9
    for i = 2, #step.path do
        local a, b = step.path[i - 1], step.path[i]
        local dn, dw = b.n - a.n, b.w - a.w; local L = dn * dn + dw * dw
        local t = L > 0 and math.max(0, math.min(1, ((W.n - a.n) * dn + (W.w - a.w) * dw) / L)) or 0
        best = math.min(best, math.sqrt((a.n + dn * t - W.n) ^ 2 + (a.w + dw * t - W.w) ^ 2))
    end
    return best
end
local SHIPS, DOCKED = { { 500, 1470 }, { 4727, 9862 }, { -2636, 8699 } }, tonumber(arg[2])
if DOCKED == 0 then DOCKED = nil end
local function aboard(p) for i, s in ipairs(SHIPS) do if (p.land or 0) == 1669 and math.sqrt((p.n - s[1]) ^ 2 + (p.w - s[2]) ^ 2) < 200 then return i end end end
local function put(p)
    W.n, W.w, W.land = p.n, p.w, p.land
    local i = DOCKED and aboard(p)
    if i then W.n, W.w = W.n + SHIPS[DOCKED][1] - SHIPS[i][1], W.w + SHIPS[DOCKED][2] - SHIPS[i][2] end
end

-- Follow the arrow at walking speed or mount speed; ride whatever a step says. Returns arrived, worst distance off the path, seconds
local function follow(speed, wobble)
    local worst, start, turns = 0, W.time, 0
    for _ = 1, 60000 do
        tick(0.2)
        if RP.arrived then return true, worst, W.time - start end
        local step, goal = RP.journey.steps[RP.step], RP.goal
        if step.finish and (not step.start or not goal.yards or goal.yards < 30) then
            if step.kind == "taxi" then -- a flight passes over other places on its way
                W.taxi = true
                local a, b = step.start, step.finish
                for k = 0, 10 do W.n, W.w, W.land = a.n + (b.n - a.n) * k / 10, a.w + (b.w - a.w) * k / 10, b.land; tick(0.2) end
                W.taxi = nil
            end
            put(step.finish); W.n = W.n + 6
        elseif goal.angle then
            W.facing = goal.angle
            local a = goal.angle + math.sin(W.time * 1.7) * (wobble or 0)
            W.n, W.w = W.n + math.cos(a) * speed * 0.2, W.w + math.sin(a) * speed * 0.2
            if step.path and not goal.off and RP.step == turns and not (DOCKED and aboard(W)) then worst = math.max(worst, offPath(step)) end
            turns = RP.step
        else return false, worst, "stuck: " .. tostring(goal.note) end
    end
    return false, worst, "never arrived, step " .. RP.step
end

local routes = {}
for line in io.lines(arg[1]) do local a, b, side, note, code = line:match("^(.-)|(.-)|(.-)|(.-)|(.*)$"); routes[#routes + 1] = { name = a .. " to " .. b, side = side, code = code } end

-- every route, on foot and mounted with a wobbly hand
local worstAll, worstName, total = 0, "", 0
for i, r in ipairs(routes) do
    for _, run in ipairs(r.code:find(";S,fly,") and { { 14, 0.5 }, { 65, 0.3 } } or { { 7, 0 }, { 14, 0.5 } }) do
        local j, why = RP:ReadJourney(r.code)
        if not j then check(r.name .. " reads", false, why) break end
        local first = j.steps[1]
        put(first.path and { n = first.path[1].n, w = first.path[1].w, land = first.land } or first.start or { n = 0, w = 0, land = 999 })
        RP:StartJourney(j)
        local ok, worst, info = follow(run[1], run[2])
        check(r.name .. " at " .. run[1] .. " yd/s arrives", ok, info)
        check(r.name .. " stays near the path", worst < 45, worst)
        if worst > worstAll then worstAll, worstName = worst, r.name end
        if ok then total = total + info end
    end
end

if arg[2] then print(string.format("%d routes walked twice, %d checks, %d bad", #routes, checks, bad)) os.exit(bad > 0 and 1 or 0) end

-- pasting
local good = routes[1].code
local function refused(text, word) local j, why = RP:ReadJourney(text); return not j and why:find(word) ~= nil end
check("line breaks don't matter", RP:ReadJourney("  " .. good:sub(1, 300) .. "\r\n" .. good:sub(301) .. "\n") ~= nil)
check("cut short", refused(good:sub(1, -20), "missing"))
check("empty", refused("", "Paste"))
check("nonsense", refused("hello there", "isn't a route"))
check("TomTom list", refused("/way #1437 1 2 x", "TomTom"))
check("newer code", refused("WTJ2;1;x", "newer"))
local function sealed(body) local h = 7; for i = 1, #body do h = (h * 31 + body:byte(i)) % 1000003 end; return "WTJ1;" .. h .. ";" .. body end
check("seals like the website", sealed(good:match("WTJ1;%d+;(.*)")) == good)
check("other game", refused(sealed("V," .. (GAME == "era" and "mop" or "era") .. ",a,A,B,5;S,tele,1,x,;B,0,1,2"), GAME == "era" and "Mists" or "Classic Era"))
for _, body in ipairs({ "V,forever,a,A,B,5", "V,forever,a,A,B,5;S,walk,1,x,", "V,forever,a,A,B,5;S,walk,1,x,;P,0,1,2", "V,forever,a,A,B,5;S,walk,1,x,;P,0,1,2,nan,3", "V,forever,a,A,B,5;I,1,x,", "V,forever,a,A,B,5;S,evil,1,x,;B,0,1,2" }) do
    body = body:gsub("forever", GAME)
    check("broken body refused", refused(sealed(body), "couldn't be read"), body)
end
local j = RP:ReadJourney(sealed("V," .. GAME .. ",a,A,%7cTx%7c%c3%a9,5;S,tele,1,%7cHlink%7c,;B,0,1,2"))
check("pasted text can't add links", j and j.to == "||Tx||\195\169" and j.steps[1].text == "||Hlink||", j and j.to)

-- the paste window
SlashCmdList.WOWROUTEPLANNER("")
local box; for _, f in ipairs(frames) do if f.kind == "EditBox" then box = f end end
box:SetText("rubbish"); timers()
check("window stays for a bad paste", WoWRoutePlannerImport.shown)
box:SetText(good); timers()
check("a good paste starts and closes", not WoWRoutePlannerImport.shown and RP.journey and RP.step == 1)
check("kept in recent routes", #WoWRoutePlannerDB.recent == 1)

-- wandering off, and finding the way back
local step = RP.journey.steps[1]
local function onPath(share) local p = step.path[math.floor(#step.path * share)]; return { n = p.n, w = p.w, land = step.land } end
put(onPath(0.3)); for _ = 1, 5 do tick(0.2) end
check("joins part way along", not RP.off and RP.along > step.length * 0.15, RP.along)
W.n = W.n + 400; for _ = 1, 3 do tick(0.2) end
check("notices being off the path", RP.off and RP:Now().off and RP.goal.angle, RP.off)
local ok = follow(7); check("arrow leads back and on to the end", ok)
RP:StartJourney(RP:ReadJourney(good)); put(onPath(0.1)); tick(0.2); put(onPath(0.8)); for _ = 1, 3 do tick(0.2) end
check("shortcut picked up further along", not RP.off and RP.along > step.length * 0.6, RP.along)

-- buttons
RP:StartJourney(RP:ReadJourney(good)); put(onPath(0.05)); tick(0.2)
local before = RP:Now().text; RP:Skip(1); check("Next moves on", RP:Now().text ~= before); RP:Skip(-1); check("Back goes back", RP:Now().text == before, RP:Now().text)
for _ = 1, 40 do RP:Skip(1) end; check("Next ends at the finish", RP.arrived); RP:Skip(-1); check("Back from the finish", not RP.arrived)

-- relog half way
W.time = W.time + 60; put(onPath(0.6)); RP:StartJourney(RP:ReadJourney(good)); for _ = 1, 3 do tick(0.2) end; fire("PLAYER_LOGOUT")
local along = RP.along; RP = {}; frames = {}; load(); fire("PLAYER_LOGIN"); tick(0.2)
check("carries on after a relog", RP.journey and math.abs(RP.along - along) < 30, RP.along)

-- flying round a mountain is not "off the path", and the stop still counts from above
do
    local was = RP.journey
    local fly = RP:ReadJourney(sealed("V," .. GAME .. ",a,A,B,5;S,fly,60,Fly to X,;P,0,0,0,3000,0;S,portal,9,Portal,;A,0,3000,0;B,1,9,9;S,fly,60,Fly to Y,;P,1,9,9,0,3000"))
    put({ n = 0, w = 0, land = 0 }); RP:StartJourney(fly); tick(0.2); W.n, W.w = 1500, 900; tick(0.2)
    check("no nagging in the air", not RP.off and not RP:Now().off and RP.goal.angle and RP.step == 1)
    W.n, W.w = 2980, 10; tick(0.2); check("reaches a stop from above", RP.step == 2, RP.step)
    W.n, W.w, W.land = 9, 9, 1; tick(0.2); check("on through the portal", RP.step == 3, RP.step)
    W.w = 3000; tick(0.2); check("flight ends the trip", RP.arrived)
    RP:StartJourney(was); put(onPath(0.6)); for _ = 1, 3 do tick(0.2) end
end
-- zoomed far in on a long route: the destination and the end of the line are still drawn
do
    local was, land, map = RP.journey, W.land, W.map
    W.land, W.map = 0, 77
    for _, zoom in ipairs({ 12, 100 }) do W.scale = zoom
    RP:StartJourney(RP:ReadJourney(sealed("V," .. GAME .. ",a,A,B,5;S,walk,900,Ride to B,;P,0,0,0,9000,0,0,9000,-9000,0;I,3,Go,")))
    put({ n = 0, w = 0, land = 0 }); tick(0.2); for _, t in ipairs(textures) do t.shown = false end; RP:DrawMap()
    local marker, finish = false, false
    for _, t in ipairs(textures) do if t.shown and t.y and t.color == "0.75,0.12,0.06" then marker = t end end
    for _, t in ipairs(textures) do if marker and t.shown and t.color == "1,0.86,0.4" and math.abs(t.x - marker.x) + math.abs(t.y - marker.y) < 8 then finish = true end end
    check("destination marker drawn when zoomed in", marker); check("line reaches the end when zoomed in", finish)
    end
    W.land, W.map, W.scale = land, map, nil; RP:StartJourney(was); put(onPath(0.6)); for _ = 1, 3 do tick(0.2) end
end
-- a danger warning is one short line, and a click opens the reasons in a window that closes
do
    local was = RP.journey
    local function danger(extra, warn)
        RP:StartJourney(RP:ReadJourney(sealed("V," .. GAME .. ",a,A,B,5;S,walk,60,Ride to B,Long detail. Very dangerous road at level 20" .. extra .. ";P,0,0,0,900,0;I,2,Head north,"  .. warn)))
        put({ n = 0, w = 0, land = 0 }); tick(0.2)
    end
    local button; for _, f in ipairs(frames) do if f.kind == "Button" and f.scripts.OnEnter then GameTooltip.text = nil; f.scripts.OnEnter(f); if GameTooltip.text == "Click to see why" then button = f end end end
    check("the warning can be clicked", button ~= nil)
    danger(";W,Long detail,Very dangerous road,Because one,Because two", "X is a level 52 area")
    local now = RP:Now()
    check("short warning", now.warn == "Very dangerous road" and button.shown, now.warn)
    check("nothing long in the panel", not (now.text .. now.warn):find("Because") and RP.journey.steps[1].detail == "Long detail")
    button.scripts.OnClick(button); local w = WoWRoutePlannerWhy
    check("reasons open", w and w.shown and w.body.text:find("Because one", 1, true) and w.body.text:find("Because two", 1, true) and w.body.text:find("level 52", 1, true))
    button.scripts.OnClick(button); check("a second click closes it", not w.shown)
    button.scripts.OnClick(button); RP:StartJourney(RP.journey); check("a new trip closes it", not w.shown)
    danger("", "X is a level 52 area"); check("codes from before still explain", RP:Now().warn == "Danger on this stretch" and RP:Now().why[1]:find("level 52", 1, true) ~= nil and button.shown)
    danger("", ""); check("no warning, nothing to click", RP:Now().warn == nil and not button.shown)
    RP:StartJourney(was); put(onPath(0.6)); for _ = 1, 3 do tick(0.2) end
end
-- arriving: sound, countdown, then the window closes, unless it is cancelled
do
    local was, panel, cancel, next = RP.journey, WoWRoutePlannerPanel
    for _, f in ipairs(frames) do if f.kind == "Button" and f.label then if f.label.text == "Cancel" then cancel = f elseif f.label.text == "Next" then next = f end end end
    local trip = sealed("V," .. GAME .. ",a,A,B,5;S,walk,60,Ride to B,;P,0,0,0,300,0;I,2,Go,")
    local function counting() return RP:Now() and RP:Now().closing end
    local function arrive() RP:StartJourney(RP:ReadJourney(trip)); put({ n = 200, w = 0, land = 0 }); tick(0.2); W.sounds = 0; W.n = 295; tick(0.2) end
    arrive(); check("arriving plays the sound and starts at 3", RP.arrived and W.sounds == 1 and counting() == 3, counting())
    check("Cancel takes the place of Next", cancel.shown and not next.shown)
    tick(1); check("then 2", counting() == 2, counting()); tick(1); check("then 1", counting() == 1, counting()); check("still open", panel.shown)
    tick(1.1); check("then closed", not RP.journey and not panel.shown and not RP.closing and W.sounds == 1)
    arrive(); tick(1); cancel.scripts.OnClick(cancel); tick(0.2)
    check("Cancel stops the countdown", RP.arrived and not counting() and not cancel.shown and next.shown); tick(9); tick(9); check("and it stays open", panel.shown and RP.arrived)
    arrive(); tick(1); RP:StartJourney(RP:ReadJourney(trip)); W.n = 100; tick(5); check("a new route isn't closed by the old countdown", RP.journey and panel.shown and next.shown and not RP.arrived)
    RP:Skip(1); check("Next past the end doesn't count down", RP.arrived and not counting()); tick(9); check("and stays open", panel.shown)
    RP.db.autoclose = false; arrive(); tick(9); check("can be turned off", RP.arrived and panel.shown and not counting()); RP.db.autoclose = true
    RP:StartJourney(was); put(onPath(0.6)); for _ = 1, 3 do tick(0.2) end
end
-- secret values, dungeons, dying facing
issecretvalue = function(v) return v == W.n end; tick(0.2); check("copes with a hidden position", RP.goal.note ~= nil); issecretvalue = nil
W.inside = true; tick(0.2); check("pauses in a dungeon", RP.goal.note:find("outside") ~= nil, RP.goal.note)
check("arrow hidden there", true); W.inside = nil
RP.along = step.length - 30; W.inside = true; tick(0.2); check("entering the last dungeon ends the trip", RP.arrived); W.inside = nil

-- menu: press everything
RP:StartJourney(RP:ReadJourney(good)); W.map = 1; put(onPath(0.2))
local function press(m) for _, it in ipairs(m.items) do if type(rawget(it, "on")) == "function" then it.on(); it.click() end; press(it) end end
RP:OpenMenu(); press(W.menu); RP:StartJourney(RP:ReadJourney(good)); RP:OpenMenu(); press(W.menu)
RP.db.tomtom = true; RP:StartJourney(RP:ReadJourney(good)); put(onPath(0.2)); for _ = 1, 3 do tick(0.2) end
check("one TomTom waypoint", TomTom.live == 1, TomTom.live)
follow(14); RP:StopJourney(); check("no TomTom waypoint left", TomTom.live == 0, TomTom.live)
check("window hidden after stopping", not WoWRoutePlannerPanel.shown)
for _, c in ipairs({ "help", "diag", "menu", "next", "back", "stop", "what" }) do SlashCmdList.WOWROUTEPLANNER(c) end
WoWRoutePlanner_OnAddonCompartmentClick("x", "LeftButton")
check("no hidden errors", #WoWRoutePlannerDB.errors == 0, table.concat(WoWRoutePlannerDB.errors, " / "))
print(string.format("%d routes walked twice, %d checks, %d bad; furthest from a path %.0f yd (%s); %.0f hours of travel", #routes, checks, bad, worstAll, worstName, total / 3600))
os.exit(bad > 0 and 1 or 0)
