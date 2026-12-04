# WME Lemon Box

A personal toolbox for the [Waze Map Editor](https://www.waze.com/editor) (WME). It puts several userscripts into one **Lemon Box** tab in the WME sidebar, and each tool gets its own section that you can fold away.

**[➜ Install Lemon Box](https://raw.githubusercontent.com/lemoncitronwaze/wme-lemon-box/main/wme-lemon-box.user.js)** (needs [Tampermonkey](https://www.tampermonkey.net/))

## What's inside

| Tool | What it does |
|---|---|
| **RPP Lock Harmonizer** | Finds Residential Place Points locked below a chosen level (default L3) on screen, in a managed area, in a drawn area or in your own editable area, then uplocks them. It never downlocks. It pauses at a cap of unsaved edits (100 at most). |
| **RA to Standard Road** | Turns a roundabout into ordinary segments. Geometry, connections, direction, lock, elevation, speed limits, flags and address stay the same. Restrictions, lanes, closures and speed history don't carry over. |
| **Route Callouts** | Select two segments. It lists every route Waze's routing server offers, the turn instruction at each junction and roughly where the app would announce it. It also shows per-segment speeds, like WME Route Speeds. |
| **Traffic Watch** | Times movements through an intersection with Waze's routing server (a typical-day profile and a live log). It compares peak and off-peak delays and flags possible junction box candidates at complex (H / #) intersections. |

Each tool also exists as a standalone script. Lemon Box is built from those with `build-toolbox.mjs`, so **turn off any standalone copies in Tampermonkey while Lemon Box is on**. Otherwise they run twice.

## Install

1. Install the [Tampermonkey](https://www.tampermonkey.net/) browser extension.
2. Click **[Install Lemon Box](https://raw.githubusercontent.com/lemoncitronwaze/wme-lemon-box/main/wme-lemon-box.user.js)**. Tampermonkey opens its install page, and you click **Install**.
3. Open or reload WME. Lemon Box appears as a tab in the sidebar.

## Updates

Tampermonkey checks this repo and installs new versions automatically, on the interval set in its own settings. To get an update right away, open the Tampermonkey menu and choose **Check for userscript updates**.

## Good to know

- **Nothing is saved for you.** None of the tools save edits by themselves. The one exception is RPP Lock Harmonizer, and only when you tick "Save for me at the cap". Always review your edits before you save.
- **Your rank still applies.** The tools can't edit anything you couldn't edit by hand. RPP Lock Harmonizer only offers lock levels up to your own rank.
- **Some parts rely on WME internals.** RA to Standard Road reconnects segments using WME's own internal edit actions. RPP Lock Harmonizer switches the Area Managers layer through the layer menu. Neither is part of the official WME SDK, so a WME update could break them. When that happens, the tool says so.
- **Routing requests.** Route Callouts and Traffic Watch ask Waze's live-map routing server for routes, through Tampermonkey (`@connect waze.com`). Traffic Watch spaces its requests apart.
- **Estimates.** Callout distances are simulated from the Wazeopedia audible-instruction rules. The metric approach distances aren't documented and are estimates that you can adjust. Junction box hints are a heuristic, not a rule.
- **Your data stays in your browser.** Settings and Traffic Watch samples are kept in each browser's local storage. They don't sync between computers. Use **Export CSV** to move Traffic Watch data.

## Building (for changes)

```
node build-toolbox.mjs <folder with the standalone scripts> wme-lemon-box.user.js <version x.y.z>
```

Raise the version on every build, or Tampermonkey won't see the update.

## Disclaimer

This is an independent, community-made script. It isn't made, endorsed or supported by Waze or Google. Use it under your community's editing guidelines.

## License

[MIT](LICENSE)
