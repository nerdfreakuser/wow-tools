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
- `maps/`, `ground/`: map pictures and walking grids for the old continents, Outland and Northrend, made by `tools/terrain/`
- `data/*.json`: travel network for each version, made by `tools/build.js`
- `herbs.html`: made by `tools/make-herbs.js` from the original guide
- `tools/measure.js`: run after `tools/build.js`; swaps guessed walking distances for measured ones
- `tools/test.js [version]`: route checks. `tools/test-paths.js [version]`: every walking link has a real path

## Rebuild the terrain

Only needed when Blizzard changes the land. `tools/terrain/` reads an installed copy of WoW Forever (set `WOW` to its folder) and never writes to it. Needs Python with numpy, scipy, numba and Pillow. In a working folder put `liquid.csv` (LiquidType) and `area.csv` (AreaTable) from wago.tools, `files.csv` (the community file name list) and a folder called `out`, then for each map (0, 1, 2991):

Outland (530) and Northrend (571) are not in that install. For those, run `download.py 530 571` first: it fetches about 1.6 GB from wago.tools into `net/`, one file at a time (over an hour). Mists has the old continents as Cataclysm reshaped them: they are maps 100 (Eastern Kingdoms) and 101 (Kalimdor) here, `download.py 101 100` fetches them (2.7 GB, about two hours) into `net_mop/`, with the 5.5.4 tables as `liquid_mop.csv` and `area_mop.csv`. Also save the 3.80.2 tables as `liquid_wrath.csv` and `area_wrath.csv`.

1. `textures.py`, `names.py` once, then `extract.py <maps>`
2. `solve.py <map>`: works out where you can stand and walk
3. `node short.js <ground folder>/ 1 w` lists links that look too short or are cut; `carve.py <map>` traces the cut ones in 3D
4. `pack.py <map>` writes `ground/`, `render.py <map>` writes `maps/`, then `render.py index` lists them
5. `tools/measure.js` and the tests

The other versions use the same land with the parts only Forever has closed off (`NEW` in `paths.js`).

## Claude skill

`skill.html` offers `downloads/wow-tools-skill.zip`, which gives Claude the same planner and herb guide. The instructions and scripts are in `skill/`; the engine, data and herb logic are copied from the site. After changing any of them, rebuild it:

    python tools/make-skill.py

## Credits and licence

Code and data are under GPL-3.0 (see `LICENSE`). Flight paths, docks, portals and places come from the game's own tables, exported by [wago.tools](https://wago.tools). The walking map of the old continents is data from [ForeverDB.net](https://foreverdb.net), build 1.60.1.71346, GPL-3.0, with 32 estimated links added and rearranged into `data/*.json`. The maps are drawn by this project from the game's terrain shapes; no Blizzard map art or textures are included. The herb guide lists its own sources.

Fan project, not made or endorsed by Blizzard Entertainment. World of Warcraft is a trademark of Blizzard Entertainment, Inc. Artwork is AI-generated.
