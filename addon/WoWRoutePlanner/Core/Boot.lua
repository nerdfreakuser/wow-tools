-- Start-up and the /route command
local _, RP = ...

function RP:Load(journey)
    local title = journey.from .. " to " .. journey.to
    local list = self.global.recent
    for i = #list, 1, -1 do if list[i].title == title then table.remove(list, i) end end
    table.insert(list, 1, { title = title, code = journey.code })
    list[11] = nil
    self:StartJourney(journey)
    self:Print(title .. ": " .. #journey.steps .. (#journey.steps == 1 and " step" or " steps") .. ". Follow the arrow.")
    local side = UnitFactionGroup("player")
    if side and (journey.side == "a") ~= (side == "Alliance") then
        self:Print("|cffff8866This route was made for the " .. (journey.side == "a" and "Alliance" or "Horde") .. ". It may lead through enemy towns.|r")
    end
end

RP:On("PLAYER_LOGIN", function()
    RP:LoadDB()
    RP:CreatePanel()
    RP:InitMap()
    -- carry on with the route from last time
    local db = RP.db
    if db.code then
        local step, along = db.step, db.along
        local journey = RP:ReadJourney(db.code)
        if journey then
            RP.quiet = true
            RP:StartJourney(journey, step, along)
            RP.quiet = nil
        else db.code = nil end
    end
end)

RP:On("PLAYER_LOGOUT", function() if RP.journey and not RP.arrived then RP:SaveSpot() end end)

local commands = {
    menu = function() RP:OpenMenu() end,
    stop = function() RP:StopJourney() end,
    next = function() RP:Skip(1) end,
    back = function() RP:Skip(-1) end,
    diag = function()
        local n, w, land = RP:PlayerPos()
        RP:Print("version " .. RP.version .. ", position " .. tostring(n) .. ", " .. tostring(w) .. " land " .. tostring(land) .. ", facing " .. tostring(RP:Facing()))
        if RP.journey then RP:Print("step " .. RP.step .. " of " .. #RP.journey.steps .. ", " .. math.floor(RP.along) .. " yd along" .. (RP.off and ", off the path" or "")) end
        RP:Print(#RP.global.errors .. " errors")
        for _, e in ipairs(RP.global.errors) do RP:Print("|cffff6060" .. e:gsub("|", "||") .. "|r") end
    end,
    help = function()
        RP:Print("/route - paste a route from the website")
        RP:Print("/route menu | next | back | stop | diag")
    end,
}

SLASH_WOWROUTEPLANNER1 = "/route"
SLASH_WOWROUTEPLANNER2 = "/routeplanner"
SlashCmdList.WOWROUTEPLANNER = function(input)
    local name = input:match("^%s*(%S*)"):lower()
    if name == "" then return RP:Try("/route", RP.OpenImport, RP) end
    RP:Try("/route " .. name, commands[name] or commands.help)
end
