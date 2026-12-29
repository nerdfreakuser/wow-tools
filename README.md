# WoW tools

A small static site: a route planner for every version of World of Warcraft, and a herb guide for WoW Forever.

**Live:** https://nerdfreakuser.github.io/wow-tools/

## Add a tab

1. Put a new `.html` page in this folder, with `<script src="nav.js"></script>` as the first thing in its `<body>`.
2. Add one line to the `TABS` list in `nav.js`.

## Files

- `index.html`, `style.css`, `app.js`: the planner page
- `engine.js`: place search and route finding
- `paths.js`: real walking paths over the terrain, and the directions written from them
- `map.js`: the zoomable map
- `journey.js`: turns a route into text for the in-game addon or TomTom
- `maps/`, `ground/`: map pictures and walking grids for every land, made by `tools/terrain/`
- `data/*.json`: travel network for each version, made by `tools/build.js`
- `herbs.html`: made by `tools/make-herbs.js` from the original guide
- `tools/measure.js`: run after `tools/build.js`; swaps guessed walking distances for measured ones
- `tools/fix-places.js`: run last; gives places the zone the ground says they are in, and corrects dungeons and raids. New dungeons go in its list
- `tools/test-places.js [version]`: names, zones, nicknames, shared links and teleport levels
- `tools/test.js [version]`: route checks. `tools/test-paths.js [version]`: every walking link has a real path

## Rebuild the terrain

Only needed when Blizzard changes the land. `tools/terrain/lands.py` lists every land, its id and where its terrain is read from:

- Forever's lands (0, 1, 2991): an installed copy of WoW Forever (set `WOW` to its folder), which is never written to
- Outland and Northrend (530, 571): `download.py 530 571`, from wago.tools, one file at a time (over an hour)
- everything else: `fetchnew.py <lands>`, from Blizzard's public download servers through `cdn.py` (minutes). 100 and 101 are the old continents in Mists, 200 and 201 in Retail

Needs Python with numpy, scipy, numba and Pillow. In a working folder put a folder called `out`, a `names.pkl` (file id to lower-case file name, from the community file name list), and the LiquidType and AreaTable tables from wago.tools as `liquid.csv` and `area.csv`, with `_wrath`, `_mop` and `_ret` versions. Then for each land:

1. `extract.py <land>`, `solve.py <land>`: works out where you can stand and walk
2. `node short.js <ground folder>/ 1 w` lists links that look too short or are cut; `carve.py <land>` traces the cut ones in 3D (only the old continents needed it)
3. `pack.py <land>` writes `ground/`, `render.py <land>` writes `maps/`, then `render.py index` lists them
4. after packing 0, 100 or 200: `sewers.py` keeps Undercity apart from the ruins above it. `node tools/test-undercity.js` checks it. `node tools/test-diremaul.js` checks the way to each Dire Maul entrance. `node tools/test-guess.js` checks that no walk is guessed across a mountain After that, `roads.py` (twice) closes gaps in the roads and marks steep ground, and `diremaul.py 1 101 201` maps the inside of Dire Maul. If the walking distances change, run `node tools/remeasure.js <old copy> <version>`.
5. `tools/measure.js`, `tools/fix-places.js` and the tests (`node tools/test-back.js retail h 0/4` and so on checks that every place has a way back)

`LANDS` in `engine.js` says which lands each version uses.

The other versions use the same land with the parts only Forever has closed off (`NEW` in `paths.js`).

## In-game addon

`addon.html` offers `downloads/WoWRoutePlanner.zip`, an addon for every version that follows a route pasted from the site. Its source is `addon/WoWRoutePlanner/`. The pasted line is written by `journey.js` and read by `Core/Journey.lua`, so change both together. To test and rebuild (needs LuaJIT):

    node tools/addon-routes.js routes.txt 160 0/4 forever
    luajit tools/test-addon.lua routes.txt
    python tools/make-addon.py

`forever` can be any version. `0/4` is the first of four parts, which can run at the same time.

## Claude skill

`skill.html` offers `downloads/wow-tools-skill.zip`, which gives Claude the same planner and herb guide. The instructions and scripts are in `skill/`; the engine, journey codes, data and herb logic are copied from the site. After changing any of them, rebuild it:

    python tools/make-skill.py

## Credits and licence

Code and data are under GPL-3.0 (see `LICENSE`). Flight paths, docks, portals and places come from the game's own tables, exported by [wago.tools](https://wago.tools). The walking map of the old continents is data from [ForeverDB.net](https://foreverdb.net), build 1.60.1.71346, GPL-3.0, with 32 estimated links added and rearranged into `data/*.json`. The maps are drawn by this project from the game's terrain shapes; no Blizzard map art or textures are included. The herb guide lists its own sources.

Fan project, not made or endorsed by Blizzard Entertainment. World of Warcraft is a trademark of Blizzard Entertainment, Inc. Artwork is AI-generated.
