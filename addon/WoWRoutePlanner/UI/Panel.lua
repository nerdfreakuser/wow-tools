-- The guide window: arrow, instruction, distance and what comes next
local _, RP = ...

local WIDTH, PAD, SIDE = 330, 12, 84 -- SIDE: where the text starts, right of the arrow
local panel

local function text(size, r, g, b)
    local fs = panel:CreateFontString(nil, "OVERLAY")
    fs:SetFont(STANDARD_TEXT_FONT, size, "")
    fs:SetTextColor(r, g, b)
    fs:SetJustifyH("LEFT")
    fs:SetShadowOffset(1, -1)
    fs:SetWordWrap(true)
    fs:SetSpacing(2)
    return fs
end

function RP:Button(parent, label, width, tip, onClick)
    local b = CreateFrame("Button", nil, parent)
    b:SetSize(width, 22)
    local edge = b:CreateTexture(nil, "BACKGROUND")
    edge:SetAllPoints()
    edge:SetColorTexture(0.55, 0.36, 0.14, 1)
    local bg = b:CreateTexture(nil, "BORDER")
    bg:SetPoint("TOPLEFT", 1, -1)
    bg:SetPoint("BOTTOMRIGHT", -1, 1)
    bg:SetColorTexture(0.23, 0.11, 0.05, 1)
    local hl = b:CreateTexture(nil, "HIGHLIGHT")
    hl:SetAllPoints()
    hl:SetColorTexture(1, 0.8, 0.35, 0.22)
    b.label = b:CreateFontString(nil, "OVERLAY")
    b.label:SetFont(STANDARD_TEXT_FONT, 12, "")
    b.label:SetTextColor(1, 0.88, 0.6)
    b.label:SetPoint("CENTER")
    b.label:SetText(label)
    b:SetScript("OnClick", function() RP:Try("button " .. label, onClick) end)
    b:SetScript("OnEnter", function(self)
        GameTooltip:SetOwner(self, "ANCHOR_TOP")
        GameTooltip:SetText(tip)
        GameTooltip:Show()
    end)
    b:SetScript("OnLeave", GameTooltip_Hide)
    return b
end

-- A dark wooden board with a brass edge
function RP:Board(frame)
    local function layer(inset, sub, r, g, b, a)
        local t = frame:CreateTexture(nil, "BACKGROUND", nil, sub)
        t:SetPoint("TOPLEFT", inset, -inset)
        t:SetPoint("BOTTOMRIGHT", -inset, inset)
        t:SetColorTexture(r, g, b, a)
    end
    layer(-2, -3, 0.05, 0.02, 0.01, 1)
    layer(-1, -2, 0.62, 0.42, 0.17, 1)
    layer(1, -1, 0.12, 0.06, 0.03, 0.96)
end

function RP:CreatePanel()
    if panel then return end
    panel = CreateFrame("Frame", "WoWRoutePlannerPanel", UIParent)
    panel:SetSize(WIDTH, 120)
    panel:SetFrameStrata("MEDIUM")
    panel:SetClampedToScreen(true)
    panel:SetMovable(true)
    panel:EnableMouse(true)
    panel:RegisterForDrag("LeftButton")
    panel:SetScale(self.db.scale)
    local pos = self.db.pos
    if pos then panel:SetPoint(pos[1], UIParent, pos[2], pos[3], pos[4])
    else panel:SetPoint("TOP", UIParent, "TOP", 0, -120) end
    panel:SetScript("OnDragStart", function() if not RP.db.locked then panel:StartMoving() end end)
    panel:SetScript("OnDragStop", function()
        panel:StopMovingOrSizing()
        local point, _, relative, x, y = panel:GetPoint()
        RP.db.pos = { point, relative, x, y }
    end)
    panel:SetScript("OnMouseUp", function(_, which) if which == "RightButton" then RP:OpenMenu(panel) end end)
    self:Board(panel)

    panel.arrow = panel:CreateTexture(nil, "ARTWORK")
    panel.arrow:SetTexture("Interface\\AddOns\\WoWRoutePlanner\\Media\\arrow")
    panel.arrow:SetSize(64, 64)
    panel.arrow:SetPoint("TOPLEFT", 10, -12)
    panel.yards = text(15, 1, 1, 1)
    panel.yards:SetPoint("TOP", panel, "TOPLEFT", 42, -80)
    panel.yards:SetJustifyH("CENTER")

    panel.title = text(14, 1, 0.82, 0.4)
    panel.body = text(13, 0.97, 0.93, 0.84)
    panel.warn = text(12, 1, 0.5, 0.35)
    -- the warning is short; a click on it opens the reasons
    panel.why = CreateFrame("Button", nil, panel)
    panel.why:SetAllPoints(panel.warn)
    local glow = panel.why:CreateTexture(nil, "HIGHLIGHT")
    glow:SetAllPoints()
    glow:SetColorTexture(1, 0.5, 0.35, 0.18)
    panel.why:SetScript("OnClick", function() RP:Try("why", RP.ToggleWhy, RP) end)
    panel.why:SetScript("OnEnter", function(b)
        GameTooltip:SetOwner(b, "ANCHOR_TOP")
        GameTooltip:SetText("Click to see why")
        GameTooltip:Show()
    end)
    panel.why:SetScript("OnLeave", GameTooltip_Hide)
    panel.next = text(12, 0.72, 0.66, 0.56)
    for _, fs in ipairs({ panel.title, panel.body, panel.warn, panel.next }) do fs:SetWidth(WIDTH - SIDE - PAD) end

    panel.buttons = {
        self:Button(panel, "Back", 52, "Go back an instruction", function() RP:Skip(-1) end),
        self:Button(panel, "Next", 52, "Skip to the next instruction", function() RP:Skip(1) end),
        self:Button(panel, "Map", 48, "Show the route on the map", function() RP:OpenMap() end),
        self:Button(panel, "New route", 80, "Paste another route", function() RP:OpenImport() end),
        self:Button(panel, "Stop", 48, "End this route and close", function() RP:StopJourney() end),
    }
    for i, b in ipairs(panel.buttons) do
        if i == 1 then b:SetPoint("BOTTOMLEFT", PAD, 10)
        else b:SetPoint("LEFT", panel.buttons[i - 1], "RIGHT", 6, 0) end
    end

    -- takes the place of Back and Next while the window counts down
    panel.cancel = self:Button(panel, "Cancel", 110, "Keep this window open", function() RP:CancelClose() end)
    panel.cancel:SetPoint("BOTTOMLEFT", PAD, 10)
    panel.cancel:Hide()

    local slow = 0
    panel:SetScript("OnUpdate", function(_, dt)
        slow = slow + dt
        if slow >= 0.2 then
            slow = 0
            RP:Try("track", RP.Track, RP)
            RP:Try("panel", RP.UpdatePanel, RP)
            RP:Try("TomTom", RP.UpdateTomTom, RP)
        end
        RP:Try("arrow", RP.TurnArrow, RP)
    end)
    panel:Hide()
end

-- Every frame, so it turns smoothly
function RP:TurnArrow()
    local goal = self.goal
    local facing = goal and goal.angle and self:Facing()
    panel.arrow:SetShown(facing and true or false)
    if not facing then return end
    local turn = (goal.angle - facing + math.pi) % (2 * math.pi) - math.pi
    panel.arrow:SetRotation(turn)
    -- green when facing the right way, through yellow, to red when facing away
    local wrong = math.min(1, math.abs(turn) / (math.pi * 0.75))
    panel.arrow:SetVertexColor(math.min(1, 0.35 + wrong * 1.6), math.max(0.25, 1 - wrong * 0.8), 0.25)
end

local function yards(y)
    if y >= 1000 then return string.format("%.1fk yd", y / 1000) end
    return string.format("%d yd", y)
end

function RP:UpdatePanel()
    if not panel then return end
    local now = self:Now()
    panel:SetShown(now ~= nil)
    if not now then return self:Try("TomTom", self.UpdateTomTom, self) end
    panel.title:SetText(now.title)
    local body = now.text or ""
    if now.note then body = "|cff9fd0ff" .. now.note .. "|r" .. (body ~= "" and "\n" .. body or "") end
    panel.body:SetText(body)
    panel.warn:SetText(now.warn and now.warn .. " |cffffd166[why?]|r" or "")
    panel.why:SetShown(now.warn ~= nil)
    local foot = {}
    if now.closing then foot[1] = "|cffffd166Closing in " .. now.closing .. "...|r" end
    if now.next then foot[1] = "Then: " .. now.next end
    if now.count then foot[#foot + 1] = string.format("%s, about %d min left", now.count, now.minutes) end
    panel.next:SetText(table.concat(foot, "\n"))
    panel.yards:SetText(now.off and yards(now.yards or 0) or now.left and yards(now.left) or "")
    -- stack the texts and fit the board round them
    local y = 11
    for _, fs in ipairs({ panel.title, panel.body, panel.warn, panel.next }) do
        local has = fs:GetText()
        if has and has ~= "" then
            fs:ClearAllPoints()
            fs:SetPoint("TOPLEFT", SIDE, -y)
            y = y + fs:GetStringHeight() + 6
        end
    end
    panel:SetHeight(math.max(y, 104) + 40)
    panel.cancel:SetShown(now.closing ~= nil)
    panel.buttons[1]:SetShown(not now.closing)
    panel.buttons[2]:SetShown(not now.closing)
    panel.buttons[1]:SetAlpha(now.done and 0.5 or 1)
    panel.buttons[2]:SetAlpha(now.done and 0.5 or 1)
    panel.buttons[5].label:SetText(now.done and "Close" or "Stop")
end

function RP:SetPanelScale(scale)
    self.db.scale = scale
    panel:SetScale(scale)
end
