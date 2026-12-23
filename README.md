# WoW tools

A small static site: a route planner for every version of World of Warcraft, and a herb guide for WoW Forever.

**Live:** https://nerdfreakuser.github.io/wow-tools/

## Add a tab

1. Put a new `.html` page in this folder, with `<script src="nav.js"></script>` as the first thing in its `<body>`.
2. Add one line to the `TABS` list in `nav.js`.

## Files

- `index.html`, `style.css`, `app.js`: the planner page
- `engine.js`: place search and route finding
- `data/*.json`: travel network for each version, made by `tools/build.js`
- `herbs.html`: made by `tools/make-herbs.js` from the original guide
- `tools/test.js`: route checks (`node tools/test.js`)

## Claude skill

`skill.html` offers `downloads/wow-tools-skill.zip`, which gives Claude the same planner and herb guide. The instructions and scripts are in `skill/`; the engine, data and herb logic are copied from the site. After changing any of them, rebuild it:

    python tools/make-skill.py

## Credits and licence

Code and data are under GPL-3.0 (see `LICENSE`). Flight paths, docks, portals and places come from the game's own tables, exported by [wago.tools](https://wago.tools). The walking map of the old continents is data from [ForeverDB.net](https://foreverdb.net), build 1.60.1.71346, GPL-3.0, with 32 estimated links added and rearranged into `data/*.json`. The herb guide lists its own sources.

Fan project, not made or endorsed by Blizzard Entertainment. World of Warcraft is a trademark of Blizzard Entertainment, Inc. Artwork is AI-generated.
