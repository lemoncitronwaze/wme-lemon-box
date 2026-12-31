# WME Lemon Box

A toolbox for the [Waze Map Editor](https://www.waze.com/editor) (WME). It puts several userscripts into one **Lemon Box** tab in the WME sidebar. Each tool gets its own section that you can fold away. Every tool works at any rank, and each one shows the rank it's suggested for, so newer editors know what to leave for later.

**[➜ Install Lemon Box](https://raw.githubusercontent.com/lemoncitronwaze/wme-lemon-box/main/wme-lemon-box.user.js)** (needs [Tampermonkey](https://www.tampermonkey.net/))

What changed in each version: [CHANGELOG.md](CHANGELOG.md).

## What's inside

| Tool | Suggested from | What it does |
|---|---|---|
| **Rank Script Guide (Canada)** | R1 | Shows which WME scripts fit each editor rank under the Canadian locking standard, with the skills for that rank. Pick any rank, lower or higher than yours, to build a list for a mentee or see what's ahead, and copy it for Discord or a PM. Its list also sets the rank each Lemon Box tool is suggested for. Read-only. |
| **Mall Mapper** | R2 | Adds a mall's stores as places. Mark the mall's entrances, paste a store list, then click the map once per store. It fills in the name, category and address, and puts the entry point at the right mall entrance. It also lists which entrance serves which stores. |
| **RPP Lock Harmonizer** | R3 | Finds Residential Place Points locked below a chosen level (default L3) on screen, in a managed area, in a drawn area or in your own editable area, then uplocks them. It never downlocks. It also lists RPPs with no entry point and can add one on the RPP's address street when that street is close to the pin (default 50 m); the rest are listed to fix by hand. It pauses at a cap of unsaved edits (100 at most). |
| **RA to Standard Road** | R3 | Turns a roundabout into ordinary segments. Geometry, connections, direction, lock, elevation, speed limits, flags and address stay the same. Restrictions, lanes, closures and speed history don't carry over. |
| **Route Callouts** | R4 | Select two segments. It lists every route Waze's routing server offers, the turn instruction at each junction and roughly where the app would announce it. It also shows per-segment speeds, like WME Route Speeds. Read-only. |
| **PLR U-turn Tester** | R4 | Select a parking lot road segment and the exit. It compares a U-turn at the end of the segment with the way around the lot, using Waze's routing server, and says whether the U-turn is worth mapping (by default when it saves at least 30 s and 25 %). Read-only. |
| **Traffic Watch** | R4 | Times movements through an intersection with Waze's routing server (a typical-day profile and a live log). It compares peak and off-peak delays and flags possible junction box candidates at complex (H / #) intersections. Read-only. |

Each tool also exists as a standalone script. Lemon Box is built from those with `build-toolbox.mjs`, so **turn off any standalone copies in Tampermonkey while Lemon Box is on**. Otherwise they run twice.

## Suggested ranks

- Nothing is locked. Every tool runs for every editor.
- Each rank has a focus: **R1** segments, **R2** places, **R3** solving URs and how segments and places fit together, **R4** routing. Tools that use Waze's routing server are suggested from R4.
- Lemon Box reads your editor rank when WME opens. A tool suggested for a higher rank shows **suggested from R4** (for example) and a short note saying it may not be much use to you yet.
- The ranks come from the Rank Script Guide's list. To change one, change that tool's rank in the guide and rebuild.
- **View as** (at the top of the tab) shows Lemon Box as any rank from R1 to R6 sees it, for example to walk a mentee through what's ahead. It only changes which tools carry the note. Save your edits and reload WME to apply it. The Rank Script Guide opens on the same rank.
- WME's own permissions still decide what you can edit, inside Lemon Box or not.

## Install

1. Install the [Tampermonkey](https://www.tampermonkey.net/) browser extension.
2. Click **[Install Lemon Box](https://raw.githubusercontent.com/lemoncitronwaze/wme-lemon-box/main/wme-lemon-box.user.js)**. Tampermonkey opens its install page, and you click **Install**.
3. Open or reload WME. Lemon Box appears as a tab in the sidebar.

## Updates

Tampermonkey checks this repo and installs new versions automatically, on the interval set in its own settings. To get an update right away, open the Tampermonkey menu and choose **Check for userscript updates**.

## Good to know

- **Nothing is saved for you.** None of the tools save edits by themselves. The one exception is RPP Lock Harmonizer, and only when you tick "Save for me at the cap". Always review your edits before you save.
- **Your rank still applies.** The tools can't edit anything you couldn't edit by hand. RPP Lock Harmonizer only offers lock levels up to your own rank.
- **Entry points are placed by rule, not by eye.** RPP Lock Harmonizer puts a missing entry point on the nearest point of the address street (kept 5 m in from junctions), not at the driveway. Check a sample before saving a large batch.
- **Mall Mapper guesses need a look.** Without a category in your list it guesses one from the store name, and leaves it for you to pick when it can't. Without an entrance it uses the closest one in a straight line, which isn't always the best door. It skips stores already on the map near the mall, pauses at 80 unsaved edits by default, and never saves.
- **Some parts rely on WME internals.** RA to Standard Road reconnects segments using WME's own internal edit actions. RPP Lock Harmonizer switches the Area Managers layer through the layer menu. Neither is part of the official WME SDK, so a WME update could break them. When that happens, the tool says so.
- **Routing requests.** Route Callouts, PLR U-turn Tester and Traffic Watch ask Waze's live-map routing server for routes, through Tampermonkey (`@connect waze.com`). Traffic Watch spaces its requests apart.
- **Estimates.** Callout distances are simulated from the Wazeopedia audible-instruction rules. The metric approach distances aren't documented and are estimates that you can adjust. Junction box hints are a heuristic, not a rule. PLR U-turn Tester estimates the U-turn side itself, because the routing server can't route a U-turn that isn't mapped yet. Its U-turn cost (default 20 s) is a guess, since Waze doesn't publish its U-turn penalty, and turn delays inside the lot aren't counted.
- **Your data stays in your browser.** Settings, "I have it" ticks in the guide and Traffic Watch samples are kept in each browser's local storage. They don't sync between computers. Use **Export CSV** to move Traffic Watch data.

## Building (for changes)

```
node build-toolbox.mjs <folder with the standalone scripts> wme-lemon-box.user.js <version x.y.z>
```

Raise the version on every build, or Tampermonkey won't see the update. Every tool needs an entry in the Rank Script Guide, or the build stops. Add a line to `CHANGELOG.md` with each release.

## Disclaimer

This is an independent, community-made script. It isn't made, endorsed or supported by Waze or Google. Use it under your community's editing guidelines.

## License

[MIT](LICENSE)
