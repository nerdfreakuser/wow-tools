-- Right-click menu
local _, RP = ...

local function open(owner, build)
    if not (MenuUtil and MenuUtil.CreateContextMenu) then return RP:Print("This client has no menu support. Type /route help.") end
    RP:Try("menu", MenuUtil.CreateContextMenu, owner or UIParent, build)
end

local function recents(root)
    local list = RP.global.recent
    if #list == 0 then root:CreateTitle("No recent routes yet") end
    for _, r in ipairs(list) do
        root:CreateButton(r.title, function()
            local journey, problem = RP:ReadJourney(r.code)
            if journey then RP:Load(journey) else RP:Print(problem) end
            if WoWRoutePlannerImport then WoWRoutePlannerImport:Hide() end
        end)
    end
end

function RP:OpenRecent(owner)
    open(owner, function(_, root)
        root:CreateTitle("Recent routes")
        recents(root)
    end)
end

function RP:OpenMenu(owner)
    open(owner, function(_, root)
        local function check(label, key, after)
            root:CreateCheckbox(label, function() return RP.db[key] end, function()
                RP.db[key] = not RP.db[key]
                if after then after() end
            end)
        end
        root:CreateTitle("Route Planner")
        root:CreateButton("Paste a new route", function() RP:OpenImport() end)
        recents(root:CreateButton("Recent routes"))
        if RP.journey then
            root:CreateButton("Start this route again", function() RP:StartJourney(RP.journey) end)
            root:CreateButton("Stop", function() RP:StopJourney() end)
        end
        root:CreateDivider()
        check("Draw the route on the map", "path", function() RP:DrawMap() end)
        if TomTom then check("Use TomTom's arrow too", "tomtom", function() RP:UpdateTomTom() end) end
        check("Sounds", "sound")
        check("Close by itself when you arrive", "autoclose", function() if RP.closing then RP:CancelClose() end end)
        check("Lock the window in place", "locked")
        local size = root:CreateButton("Size")
        for _, s in ipairs({ 0.8, 1, 1.2, 1.4 }) do
            size:CreateRadio(string.format("%d%%", s * 100), function() return RP.db.scale == s end, function() RP:SetPanelScale(s) end)
        end
    end)
end

-- Named in the .toc: a click in the minimap's addon list
function WoWRoutePlanner_OnAddonCompartmentClick(_, which)
    if RP.journey or which == "RightButton" then RP:OpenMenu() else RP:OpenImport() end
end
