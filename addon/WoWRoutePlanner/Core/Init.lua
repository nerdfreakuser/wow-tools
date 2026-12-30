-- Route Planner: events, errors and saved settings
local _, RP = ...

RP.version = "1.3.0"

-- the game version, as the website names it; nil where the website has no routes
local build = select(4, GetBuildInfo())
RP.game = build >= 100000 and "retail"
    or build >= 50000 and build < 60000 and "mop"
    or build >= 30000 and build < 40000 and "wrath"
    or build >= 20000 and build < 30000 and "tbc"
    or build >= 16000 and build < 20000 and "forever"
    or build < 16000 and "era" or nil

function RP:Print(msg)
    DEFAULT_CHAT_FRAME:AddMessage("|cffffd166Route Planner|r " .. tostring(msg))
end

-- Each different error is kept once in WoWRoutePlannerDB.errors (see /route diag)
local seen = {}
function RP:Error(where, err)
    local text = tostring(where) .. ": " .. tostring(err)
    if seen[text] then return end
    seen[text] = true
    local list = WoWRoutePlannerDB and WoWRoutePlannerDB.errors
    if list and #list < 40 then list[#list + 1] = text end
end

-- Run fn; on failure note it and return nil
function RP:Try(where, fn, ...)
    local ok, a, b, c, d = pcall(fn, ...)
    if ok then return a, b, c, d end
    self:Error(where, a)
end

-- The game can hand addons "secret" values that raise an error when used
local function known(v)
    if issecretvalue and issecretvalue(v) then return nil end -- first: even comparing one is an error
    return v
end

-- north, west (yards) and the land's number; nil inside dungeons
function RP:PlayerPos()
    local north, west, _, land = UnitPosition("player")
    north, west, land = known(north), known(west), known(land)
    if north and west and land then return north, west, land end
end

function RP:Facing()
    return known(GetPlayerFacing())
end

function RP:OnTaxi()
    return UnitOnTaxi and known(UnitOnTaxi("player")) or false
end

local frame, handlers = CreateFrame("Frame"), {}
frame:SetScript("OnEvent", function(_, event, ...)
    for _, fn in ipairs(handlers[event]) do RP:Try(event, fn, ...) end
end)

function RP:On(event, fn)
    if not handlers[event] then
        handlers[event] = {}
        self:Try("register " .. event, frame.RegisterEvent, frame, event)
    end
    table.insert(handlers[event], fn)
end

local defaults = {
    locked = false,
    path = true,    -- draw the route on the world map
    tomtom = false, -- also drive TomTom's arrow
    sound = true,
    autoclose = true, -- count down and close after arriving
    scale = 1,
}

function RP:LoadDB()
    WoWRoutePlannerDB = WoWRoutePlannerDB or {}
    WoWRoutePlannerDB.errors = {}
    WoWRoutePlannerDB.recent = WoWRoutePlannerDB.recent or {} -- newest first: { title, code }
    WoWRoutePlannerCharDB = WoWRoutePlannerCharDB or {}
    for k, v in pairs(defaults) do
        if WoWRoutePlannerCharDB[k] == nil then WoWRoutePlannerCharDB[k] = v end
    end
    self.global, self.db = WoWRoutePlannerDB, WoWRoutePlannerCharDB
end
