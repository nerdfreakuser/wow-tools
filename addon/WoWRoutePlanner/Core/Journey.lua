-- Reads the line of text the website makes (journey.js there writes it).
--   WTJ1;<checksum>;V,<version>,<a|h>,<from>,<to>,<seconds>;S,...
-- S  a step: kind, seconds, text, detail
-- W  why a step is dangerous: its detail without the warnings, a headline, then the reasons
-- P  its path: land, first point, then the change to each next point (north, west)
-- I  an instruction: the path point it ends at, text, warning
-- A, B  where a flight, boat or portal starts and ends: land, north, west
local _, RP = ...

local GAMES = { forever = "WoW Forever", era = "Classic Era", tbc = "Burning Crusade", wrath = "Wrath", mop = "Mists Classic", retail = "Retail" }
local KINDS = { walk = 1, fly = 1, taxi = 1, boat = 1, zeppelin = 1, airship = 1, portal = 1, passage = 1, tram = 1, lift = 1, tele = 1 }

local function split(s, sep)
    local out, from = {}, 1
    while true do
        local at = s:find(sep, from, true)
        out[#out + 1] = s:sub(from, at and at - 1)
        if not at then return out end
        from = at + 1
    end
end

local function plain(s)
    s = (s or ""):gsub("%%(%x%x)", function(h) return string.char(tonumber(h, 16)) end)
    -- pasted text must not be able to add colours, links or textures
    return (s:gsub("|", "||"):gsub("%c", " "))
end

local function checksum(s)
    local h = 7
    for i = 1, #s do h = (h * 31 + s:byte(i)) % 1000003 end
    return h
end

local function num(v, low, high)
    v = tonumber(v)
    if not v or v ~= v or v < (low or -1e5) or v > (high or 1e5) then error("bad number", 0) end
    return v
end

local function build(body, journey)
    local step
    for _, record in ipairs(split(body, ";")) do
        local f = split(record, ",")
        local kind = f[1]
        if kind == "V" then
            journey.game, journey.side = f[2], f[3]
            journey.from, journey.to, journey.seconds = plain(f[4]), plain(f[5]), num(f[6], 0, 1e6)
        elseif kind == "S" then
            if not KINDS[f[2]] then error("unknown step", 0) end
            step = { kind = f[2], seconds = num(f[3], 0, 1e6), text = plain(f[4]), detail = plain(f[5]), says = {} }
            journey.steps[#journey.steps + 1] = step
        elseif kind == "W" then
            step.detail, step.danger, step.reasons = plain(f[2]), plain(f[3]), {}
            for i = 4, #f do step.reasons[#step.reasons + 1] = plain(f[i]) end
        elseif kind == "P" then
            local land, n, w, along = num(f[2], 0), 0, 0, 0
            local pts = {}
            for i = 3, #f, 2 do
                local dn, dw = num(f[i]), num(f[i + 1])
                n, w = n + dn, w + dw
                if #pts > 0 then along = along + math.sqrt(dn * dn + dw * dw) end
                pts[#pts + 1] = { n = n, w = w, at = along }
            end
            if #pts < 2 then error("empty path", 0) end
            step.land, step.path, step.length = land, pts, along
        elseif kind == "I" then
            local last = step.path[num(f[2], 1, #step.path)]
            step.says[#step.says + 1] = { at = last.at, text = plain(f[3]), warn = f[4] ~= "" and plain(f[4]) or nil }
        elseif kind == "A" or kind == "B" then
            step[kind == "A" and "start" or "finish"] = { land = num(f[2], 0), n = num(f[3]), w = num(f[4]) }
        end
    end
    for _, s in ipairs(journey.steps) do
        if not (s.path or s.finish) then error("a step has no place", 0) end
    end
    if #journey.steps == 0 or not journey.to then error("no steps", 0) end
end

-- journey, or nil and a sentence for the player
function RP:ReadJourney(text)
    text = tostring(text or ""):gsub("[\r\n\t]", "")
    if not text:find("%S") then return nil, "Paste a route first. Press Copy for WoW on the website to get one." end
    if text:find("/way", 1, true) then return nil, "That's the TomTom list. Use Copy for WoW on the website instead." end
    local sum, body = text:match("WTJ1;(%d+);(.-)%s*$")
    if not body then
        if text:find("WTJ%d") then return nil, "This route needs a newer version of the addon. Download it from the website." end
        return nil, "That isn't a route from the website. Press Copy for WoW there, then paste here."
    end
    if tonumber(sum) ~= checksum(body) then return nil, "Part of the route is missing. Copy it again and paste all of it." end
    local journey = { steps = {}, code = "WTJ1;" .. sum .. ";" .. body }
    local ok, err = pcall(build, body, journey)
    if not ok then
        self:Error("read journey", err)
        return nil, "This route couldn't be read. Copy it again from the website."
    end
    if not self.game then return nil, "The website has no routes for this version of the game yet." end
    if journey.game ~= self.game then
        return nil, "This route is for " .. (GAMES[journey.game] or "another version") .. ". Pick " .. GAMES[self.game] .. " on the website."
    end
    return journey
end
