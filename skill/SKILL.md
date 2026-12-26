---
name: wow-tools
description: Plans the quickest route between any two places in World of Warcraft (Retail, WoW Forever, Classic Era, Hardcore, Season of Discovery, Burning Crusade, Wrath and Mists Classic) with real flight paths, boats, zeppelins, portals and travel times, and gives Herbalism levelling advice for WoW Forever. Use this whenever someone asks how to get somewhere in WoW, the fastest way to a zone, city, dungeon or raid, which boat, zeppelin, portal or flight path to take, how to run somewhere without a flight path, how long a trip takes, for a code to paste into the Route Planner addon or TomTom, or where to pick herbs, level Herbalism or find a Herbalism trainer in Forever, even if they only use nicknames like "org to bb" or never say "route". Don't answer WoW travel questions from memory, because the travel network differs between versions.
license: GPL-3.0. See LICENSE.
compatibility: Needs Node.js to run the bundled scripts. No internet access or packages needed.
---

# WoW tools

Two scripts with their own data. Run them from anywhere; the paths below are relative to this folder. They work offline.

Answer from the script output, not from memory. Boats, portals and flight points moved between expansions, so a remembered route is often right for the wrong version.

## Travel: `scripts/route.cjs`

```bash
node scripts/route.cjs "org" "booty bay" --version forever --faction horde --level 35
```

**Version** is required: `forever`, `retail`, `era` (also Hardcore and Season of Discovery), `tbc`, `wrath` or `mop`. Take it from the conversation. "Classic" alone is ambiguous, and Forever is a separate game from Classic Era. If nothing points to a version, ask, since the answer changes with it.

**Everything else is optional.** Pass what the player mentioned (`--faction`, `--level`, `--mount`, `--class`, `--hearth`, `--dalaran`, `--prefer`, `--no-flights`), and don't quiz them for the rest. Without a faction the script works out both. Without a level it assumes the cap, so say that you did. `--help` lists every value.

- Check the "read as" lines. Names repeat across the world and typos are guessed at. If the script picked the wrong place, use `--find "name"` to list matches, then use a fuller name.
- Bracketed ids such as `[f12]` mark steps a player might not have. If they say "I don't have that flight path", run it again with `--without f12`, adding to any ids already ruled out.
- Pass `--level` along with `--class`: mages, druids and death knights learn their teleports at set levels. They also have to be trained, so if the player hasn't got one, rule it out by its id, such as `--without tsw`.
- Pass on every NOTE line. It says when a dungeon or raid isn't open yet in that version, or needs a key or flying. If the script finds no match for a dungeon the player is sure about, it may not exist in that version, so say that rather than treating it as a typo.
- Dire Maul and Stratholme have several entrances. If the player names a wing ("dm west", "strat ud"), pass it on as they said it. If they don't, the script gives a route to every entrance: show them all, each under its own name with its directions, coordinates and any key it needs, and don't pick one for the player. A `--code` leads to one entrance, so ask which one they want, or run it once per entrance.
- Flying in Northrend (Wrath) starts at level 77 and in Pandaria (Mists) at 90. The script applies this and prints a NOTE. If the player already flies there on a lower character, thanks to the account-wide tome, add `--can-fly`.
- When a step says the dungeon's portal is further inside, the coordinates are the way in from outside. Tell the player to go in and follow the way to the portal.
- If the script answers with "Did you mean", it found no match. Don't pick one yourself: ask, unless the player's words make it obvious.
- If they have no flight paths, or say they have to run or walk there, use `--no-flights`.
- Lines starting with `-` under a step are walking directions worked out from the real terrain, with map coordinates to check on the way. Include them when the player is new to the area, has no flight path, or asks how to get there on foot. Otherwise `--brief` leaves them out.
- Only pass `--hearth` when the hearthstone is off cooldown.

### Codes to paste into the game

Add `--code` when the player asks for a code, an import string, waypoints, or an arrow to follow in the game. It needs `--faction`, so ask if you don't know it.

```bash
node scripts/route.cjs "thelsamar" "menethil" --version forever --faction alliance --level 24 --no-flights --code addon --save route.txt
```

- `--code addon` is for the free Route Planner addon, in any version: type `/route` in the game and press Ctrl+V. If they don't have it yet, or it says the route is for another version (they have the old Forever-only addon), the latest is at https://nerdfreakuser.github.io/wow-tools/addon.html
- `--code tomtom` is for the TomTom addon in any version: type `/ttpaste`, paste, press Paste. TomTom heads for the nearest point next, not the next in order.

Use `addon` unless they mention TomTom.

Put the code in a code block by itself, so it has a copy button. Copy it from the output character for character: don't wrap, shorten, tidy or re-order it, and don't fix the `%` signs or numbers. The TomTom list runs from the end of the trip to the start on purpose. The addon rejects a code with a wrong character, but TomTom has no such check and would quietly send the player to the wrong spot. So if you can give the player files, also give them the one written by `--save`, especially for a long TomTom list.

Never write or edit a code yourself. If the route changes, run the script again. Always include the map link too: its "Copy for WoW" and "Copy for TomTom" buttons are the backup if a paste is refused.

The code holds the best route only. To give another one, rule out a step with `--without` and run it again.

## Herbalism in WoW Forever: `scripts/herbs.cjs`

```bash
node scripts/herbs.cjs --skill 120 --level 24 --faction horde
node scripts/herbs.cjs --zone "Westfall" --skill 80
node scripts/herbs.cjs --herb "Mageroyal"
node scripts/herbs.cjs --trainers --faction alliance
node scripts/herbs.cjs --facts
```

Skill is the profession skill (1-300), level is the character level (1-60). They are easy to mix up, so ask if it isn't clear which one a number is. Skill colours: orange always gives a point, yellow usually, green sometimes, grey never.

This data is for Forever only. For another version, say so instead of passing it off: some herbs, zones and skill thresholds differ.

The two scripts work well together: after suggesting a zone, offer the route there.

## Answering

Players usually read this mid-game, so lead with the total time and the numbered steps, short enough to follow at a glance. Keep place names and map coordinates exactly as printed. Leave the bracketed ids out. Mention another route only if it's a useful choice. Pass on every WARNING line, because those are the ones that get characters killed. Finish with the map link if there is one.

Times are estimates, so say "about". A walking step with no yard-by-yard directions is a straight-line estimate, so treat its time as rougher. Some Retail portals need a quest first. If the script finds no way, say that instead of inventing one.

## If Node.js isn't available

Point the player to https://nerdfreakuser.github.io/wow-tools/, which does the same in a browser. Don't make up a route.
