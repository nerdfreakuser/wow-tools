-- Why a road is dangerous: a small window opened from the warning in the guide window
local _, RP = ...

local window

function RP:CloseWhy()
    if window then window:Hide() end
end

function RP:ToggleWhy()
    if window and window:IsShown() then return window:Hide() end
    local now = self:Now()
    if not (now and now.why) then return end
    if not window then
        window = CreateFrame("Frame", "WoWRoutePlannerWhy", UIParent)
        window:SetSize(380, 160)
        window:SetPoint("CENTER", 0, 60)
        window:SetFrameStrata("DIALOG")
        window:SetClampedToScreen(true)
        window:SetMovable(true)
        window:EnableMouse(true)
        window:RegisterForDrag("LeftButton")
        window:SetScript("OnDragStart", window.StartMoving)
        window:SetScript("OnDragStop", window.StopMovingOrSizing)
        self:Board(window)
        if UISpecialFrames then table.insert(UISpecialFrames, "WoWRoutePlannerWhy") end -- Escape closes it
        local function line(size, r, g, b, y)
            local fs = window:CreateFontString(nil, "OVERLAY")
            fs:SetFont(STANDARD_TEXT_FONT, size, "")
            fs:SetTextColor(r, g, b)
            fs:SetJustifyH("LEFT")
            fs:SetWordWrap(true)
            fs:SetSpacing(4)
            fs:SetWidth(348)
            fs:SetPoint("TOPLEFT", 16, y)
            return fs
        end
        window.title = line(18, 1, 0.82, 0.4, -14)
        window.body = line(13, 0.97, 0.93, 0.84, -44)
        local close = self:Button(window, "Close", 70, "Close this window", function() window:Hide() end)
        close:SetPoint("BOTTOMRIGHT", -16, 12)
    end
    window.title:SetText(now.warn)
    window.body:SetText(table.concat(now.why, "\n\n"))
    window:Show()
    window:SetHeight(window.body:GetStringHeight() + 100)
end
