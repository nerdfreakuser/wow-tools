-- The window a route is pasted into. A good route starts at once.
local _, RP = ...

local window
local HELP = "1. On the website, plan a route and press |cffffd166Copy for WoW|r.\n2. Click the box below and press |cffffd166Ctrl+V|r."

local function check()
    local text = window.box:GetText()
    if not text:find("%S") then return window.say:SetText("") end
    local journey, problem = RP:ReadJourney(text)
    if not journey then return window.say:SetText(problem) end
    window:Hide()
    RP:Load(journey)
end

function RP:OpenImport()
    if not window then
        window = CreateFrame("Frame", "WoWRoutePlannerImport", UIParent)
        window:SetSize(430, 260)
        window:SetPoint("CENTER", 0, 80)
        window:SetFrameStrata("DIALOG")
        window:SetClampedToScreen(true)
        window:SetMovable(true)
        window:EnableMouse(true)
        window:RegisterForDrag("LeftButton")
        window:SetScript("OnDragStart", window.StartMoving)
        window:SetScript("OnDragStop", window.StopMovingOrSizing)
        self:Board(window)
        if UISpecialFrames then table.insert(UISpecialFrames, "WoWRoutePlannerImport") end -- Escape closes it

        local function line(size, r, g, b)
            local fs = window:CreateFontString(nil, "OVERLAY")
            fs:SetFont(STANDARD_TEXT_FONT, size, "")
            fs:SetTextColor(r, g, b)
            fs:SetJustifyH("LEFT")
            fs:SetWordWrap(true)
            fs:SetSpacing(4)
            fs:SetWidth(398)
            return fs
        end
        local title = line(18, 1, 0.82, 0.4)
        title:SetPoint("TOPLEFT", 16, -14)
        title:SetText("Route Planner")
        local help = line(13, 0.97, 0.93, 0.84)
        help:SetPoint("TOPLEFT", 16, -44)
        help:SetText(HELP)

        local back = CreateFrame("Button", nil, window)
        back:SetPoint("TOPLEFT", 16, -90)
        back:SetPoint("BOTTOMRIGHT", -16, 78)
        local shade = back:CreateTexture(nil, "BACKGROUND")
        shade:SetAllPoints()
        shade:SetColorTexture(0, 0, 0, 0.55)
        local scroll = CreateFrame("ScrollFrame", nil, back, "UIPanelScrollFrameTemplate")
        scroll:SetPoint("TOPLEFT", 8, -8)
        scroll:SetPoint("BOTTOMRIGHT", -28, 8)
        local box = CreateFrame("EditBox", nil, scroll)
        box:SetMultiLine(true)
        box:SetAutoFocus(false)
        box:SetMaxLetters(0)
        box:SetFont(STANDARD_TEXT_FONT, 11, "")
        box:SetTextColor(0.8, 0.76, 0.68)
        box:SetWidth(355)
        scroll:SetScrollChild(box)
        box:SetScript("OnEscapePressed", function() window:Hide() end)
        local waiting
        box:SetScript("OnTextChanged", function()
            if waiting then return end
            waiting = true -- a long paste can arrive in pieces
            C_Timer.After(0.15, function() waiting = nil; if window:IsShown() then RP:Try("paste", check) end end)
        end)
        back:SetScript("OnClick", function() box:SetFocus() end)
        window.box = box

        window.say = line(12, 1, 0.55, 0.4)
        window.say:SetPoint("TOPLEFT", 16, -190)
        local close = self:Button(window, "Close", 70, "Close this window", function() window:Hide() end)
        close:SetPoint("BOTTOMRIGHT", -16, 12)
        local recent = self:Button(window, "Recent routes", 110, "Load a route you've used before", function() RP:OpenRecent(window) end)
        recent:SetPoint("BOTTOMLEFT", 16, 12)
    end
    window.box:SetText("")
    window.say:SetText("")
    window:Show()
    window.box:SetFocus()
end
