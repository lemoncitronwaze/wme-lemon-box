# WME Lemon Box

A toolbox for the [Waze Map Editor](https://www.waze.com/editor) (WME). It puts several userscripts into one **Lemon Box** tab in the WME sidebar. Each tool gets its own section that you can fold away, and each tool unlocks at the editor rank it needs, the way WME Toolbox holds back features until you reach the right rank.

**[➜ Install Lemon Box](https://raw.githubusercontent.com/lemoncitronwaze/wme-lemon-box/main/wme-lemon-box.user.js)** (needs [Tampermonkey](https://www.tampermonkey.net/))

What changed in each version: [CHANGELOG.md](CHANGELOG.md).

## What's inside

| Tool | Unlocks at | What it does |
|---|---|---|
| **Rank Script Guide (Canada)** | R1 | Shows which WME scripts fit each editor rank under the Canadian locking standard, with the skills for that rank. Pick any rank, lower or higher than yours, to build a list for a mentee or see what's ahead, and copy it for Discord or a PM. Its list also sets the rank that unlocks each Lemon Box tool. Read-only. |
| **Route Callouts** | R2 | Select two segments. It lists every route Waze's routing server offers, the turn instruction at each junction and roughly where the app would announce it. It also shows per-segment speeds, like WME Route Speeds. Read-only. |
| **RPP Lock Harmonizer** | R3 | Finds Residential Place Points locked below a chosen level (default L3) on screen, in a managed area, in a drawn area or in your own editable area, then uplocks them. It never downlocks. It also lists RPPs with no entry point and can add one on the RPP's address street when that street is close to the pin (default 50 m); the rest are listed to fix by hand. It pauses at a cap of unsaved edits (100 at most). |
| **RA to Standard Road** | R3 | Turns a roundabout into ordinary segments. Geometry, connections, direction, lock, elevation, speed limits, flags and address stay the same. Restrictions, lanes, closures and speed history don't carry over. |
| **Traffic Watch** | R4 | Times movements through an intersection with Waze's routing server (a typical-day profile and a live log). It compares peak and off-peak delays and flags possible junction box candidates at complex (H / #) intersections. Read-only. |

Each tool also exists as a standalone script. Lemon Box is built from those with `build-toolbox.mjs`, so **turn off any standalone copies in Tampermonkey while Lemon Box is on**. Otherwise they run twice.

## Rank locks

- Lemon Box reads your editor rank when WME opens. Tools at or below your rank start as usual. Tools above it show as **🔒 locked** with the rank that unlocks them, and their code never runs.
- The ranks come from the Rank Script Guide's list. To move a lock, change that tool's rank in the guide and rebuild.
- **View as** (at the top of the tab) shows Lemon Box as any rank from R1 to R6 sees it. Save your edits and reload WME to apply it. The Rank Script Guide opens on the same rank.
  - **A lower rank** locks the tools above it, for example to walk a mentee through what they'll have.
  - **A higher rank** shows that rank's extra tools as 👁 previews: the name, the rank that unlocks it, and what it does. They don't run.
  - **The owner account (LemonCitron)** can view a higher rank with those tools running, for testing. WME still limits edits to the account's real rank.
- If Lemon Box can't read your rank (for example, you aren't signed in), only the R1 tools unlock.
- The lock is a convenience, not security. WME's own permissions still decide what you can edit, inside Lemon Box or not.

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
- **Some parts rely on WME internals.** RA to Standard Road reconnects segments using WME's own internal edit actions. RPP Lock Harmonizer switches the Area Managers layer through the layer menu. Neither is part of the official WME SDK, so a WME update could break them. When that happens, the tool says so.
- **Routing requests.** Route Callouts and Traffic Watch ask Waze's live-map routing server for routes, through Tampermonkey (`@connect waze.com`). Traffic Watch spaces its requests apart.
- **Estimates.** Callout distances are simulated from the Wazeopedia audible-instruction rules. The metric approach distances aren't documented and are estimates that you can adjust. Junction box hints are a heuristic, not a rule.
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
