// ==UserScript==
// @name        WME Lemon Box
// @namespace   https://greasyfork.org/users/wme-lemon-box
// @version     1.12.0
// @description LemonCitron's WME tools in one sidebar tab, each marked with the editor rank it suits: Rank Script Guide (Canada) v0.2.3, Mall Mapper v0.1.0, RPP Lock Harmonizer v0.11.0, RA to Standard Road v0.2.0, Route Callouts v0.3.1, PLR U-turn Tester v0.1.0, Traffic Watch v0.3.0. Never saves on its own.
// @homepageURL https://github.com/lemoncitronwaze/wme-lemon-box
// @updateURL   https://raw.githubusercontent.com/lemoncitronwaze/wme-lemon-box/main/wme-lemon-box.user.js
// @downloadURL https://raw.githubusercontent.com/lemoncitronwaze/wme-lemon-box/main/wme-lemon-box.user.js
// @match       https://www.waze.com/editor*
// @match       https://www.waze.com/*/editor*
// @match       https://beta.waze.com/editor*
// @match       https://beta.waze.com/*/editor*
// @exclude     https://www.waze.com/user/editor*
// @grant       GM_xmlhttpRequest
// @grant       unsafeWindow
// @connect     waze.com
// @run-at      document-end
// ==/UserScript==

/* WME Lemon Box v1.12.0 — built 2026-12-31 by build-toolbox.mjs. Do not edit by hand:
 * edit the standalone script, then rebuild. Contents (suggested from):
 *   - Rank Script Guide (Canada) v0.2.3  R1+  (wme-rank-script-guide.user.js)
 *   - Mall Mapper v0.1.0  R2+  (wme-mall-mapper.user.js)
 *   - RPP Lock Harmonizer v0.11.0  R3+  (wme-rpp-lock-harmonizer.user.js)
 *   - RA to Standard Road v0.2.0  R3+  (wme-ra-to-standard-road.user.js)
 *   - Route Callouts v0.3.1  R4+  (wme-route-callouts.user.js)
 *   - PLR U-turn Tester v0.1.0  R4+  (wme-plr-uturn-tester.user.js)
 *   - Traffic Watch v0.3.0  R4+  (wme-traffic-watch.user.js)
 * Suggested ranks come from the Rank Script Guide. Every tool runs at any rank; one suggested for a
 * higher rank than yours carries a note. "View as" (in the tab) shows Lemon Box as any rank R1-R6
 * sees it, after reloading WME.
 * Turn off the standalone copies of these tools in Tampermonkey while this is on, or they run twice.
 * Hosted at https://github.com/lemoncitronwaze/wme-lemon-box (Tampermonkey updates from there when the version goes up).
 */

const LEMONBOX = (function () {
  'use strict';
  const TB_ID = 'wme-lemon-box';
  const TB_NAME = 'Lemon Box';
  const TB_VERSION = '1.12.0';
  const FOCUS = {"1":"segments","2":"places","3":"solving URs, and how segments and places fit together","4":"routing"};
  const MODULES = [{"id":"wme-rank-script-guide","name":"Rank Script Guide (Canada)","version":"0.2.3","minRank":1,"what":"This guide. In Lemon Box it also sets the rank each Lemon Box tool is suggested for"},{"id":"wme-mall-mapper","name":"Mall Mapper","version":"0.1.0","minRank":2,"what":"Adds the stores of a mall as places from a pasted list, one map click each, with an entry point at the right mall entrance"},{"id":"wme-rpp-lock-harmonizer","name":"RPP Lock Harmonizer","version":"0.11.0","minRank":3,"what":"Uplocks RPPs to L3 (Canadian standard) and finds RPPs with no entry point, adding one on the address street (within 50 m by default). You cannot lock above your own rank, so R3 minimum"},{"id":"wme-ra-to-standard-road","name":"RA to Standard Road","version":"0.2.0","minRank":3,"what":"Converts a roundabout to standard roads; turn-restricted segments must be L3"},{"id":"wme-route-callouts","name":"Route Callouts","version":"0.3.1","minRank":4,"what":"Checks turn instructions and announcement distances. Read-only"},{"id":"wme-plr-uturn-tester","name":"PLR U-turn Tester","version":"0.1.0","minRank":4,"what":"Estimates how much time a U-turn at the end of a parking lot road would save over the way around the lot, to decide whether it is worth mapping. Read-only"},{"id":"wme-traffic-watch","name":"Traffic Watch","version":"0.3.0","minRank":4,"what":"Live traffic at a complex intersection, to judge whether a junction box is needed"}];
  const OPEN_KEY = 'wme-lemon-box-open';
  const VIEW_KEY = 'wme-lemon-box-view-as';
  // The page's own window. With any @grant, Tampermonkey's `window` is a sandbox wrapper.
  const PAGE = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

  const sections = {};
  const waiting = {};       // tool id -> its start function, until the tab is built
  let resolveRoot;
  const rootReady = new Promise(r => { resolveRoot = r; });
  let openState = {};
  try { openState = JSON.parse(localStorage.getItem(OPEN_KEY) || '{}'); } catch (e) { /* */ }

  // Editor rank 1-6 (WME stores it 0-based), or null if it cannot be read.
  function readRank(sdk) {
    let r = null;
    try { const i = sdk.State.getUserInfo(); if (i && typeof i.rank === 'number') r = i.rank; } catch (e) { /* */ }
    if (r === null) { try { r = PAGE.W.loginManager.user.getRank(); } catch (e) { /* */ } }
    if (r === null) { try { r = PAGE.W.loginManager.user.attributes.rank; } catch (e) { /* */ } }
    return typeof r === 'number' && r >= 0 && r <= 5 ? r + 1 : null;
  }
  async function buildTab(sdk) {
    const real = readRank(sdk);
    let viewAs = null;
    try { viewAs = Number(localStorage.getItem(VIEW_KEY)) || null; } catch (e) { /* */ }
    if (!real || !(viewAs >= 1 && viewAs <= 6) || viewAs === real) viewAs = null;
    // Every tool runs. A tool suggested for a rank above this one gets a note.
    const rank = viewAs || real;

    const { tabLabel, tabPane } = await sdk.Sidebar.registerScriptTab();
    tabLabel.textContent = 'Lemon Box';
    tabLabel.title = `${TB_NAME} v${TB_VERSION}`;
    const ahead = rank ? MODULES.filter(m => m.minRank > rank).length : 0;
    const head = document.createElement('div');
    head.style.cssText = 'padding:6px 8px;font-size:11px;color:#666';
    head.textContent = `${TB_NAME} v${TB_VERSION} · ${real ? `You are R${real}` : 'Rank not readable'}`
      + `${viewAs ? ` · viewing as R${viewAs}` : ''} · ${MODULES.length} tools`
      + `${ahead ? ` · ${ahead} suggested for a higher rank` : ''}`;
    tabPane.appendChild(head);
    if (real) {
      // View as any rank: changes which tools carry a "suggested from" note. Applies after a reload.
      const row = document.createElement('label');
      row.style.cssText = 'display:block;padding:0 8px 6px;font-size:11px;color:#666';
      const sel = document.createElement('select');
      sel.style.fontSize = '11px';
      for (let r = 6; r >= 1; r--) {
        const o = document.createElement('option');
        o.value = r === real ? '' : String(r);
        o.textContent = r === real ? `R${r} (you)` : `R${r}`;
        sel.appendChild(o);
      }
      sel.value = viewAs ? String(viewAs) : '';
      const note = document.createElement('span');
      sel.addEventListener('change', () => {
        try { if (sel.value) localStorage.setItem(VIEW_KEY, sel.value); else localStorage.removeItem(VIEW_KEY); } catch (e) { /* */ }
        note.textContent = ' Save your edits, then reload WME to apply.';
      });
      row.append('View as ', sel, note);
      tabPane.appendChild(row);
    }

    for (const m of MODULES) {
      const later = !!rank && m.minRank > rank;
      const d = document.createElement('details');
      d.style.cssText = 'border-top:1px solid #ddd';
      d.open = !!openState[m.id];
      const s = document.createElement('summary');
      s.style.cssText = 'padding:6px 8px;font-weight:bold;cursor:pointer;user-select:none';
      s.textContent = `${m.name} `;
      const v = document.createElement('small');
      v.style.cssText = 'font-weight:normal;color:#888';
      v.textContent = `v${m.version}`;
      s.appendChild(v);
      if (later) {
        const tag = document.createElement('small');
        tag.style.cssText = 'font-weight:normal;color:#b36b00;margin-left:6px';
        tag.textContent = `suggested from R${m.minRank}`;
        s.appendChild(tag);
      }
      d.appendChild(s);
      if (later) {
        const focus = FOCUS[m.minRank] ? ` (${FOCUS[m.minRank]})` : '';
        const hint = document.createElement('div');
        hint.style.cssText = 'margin:0 8px 4px;padding:4px 6px;font-size:11px;color:#7a4a00;background:#fff8e1;border-radius:3px';
        hint.textContent = `Suggested from R${m.minRank}${focus}. At R${rank} it may not be much use yet: ${m.what}. `
          + 'It still works, and WME only lets you edit what your own rank allows.';
        d.appendChild(hint);
      }
      const body = document.createElement('div');
      body.textContent = 'Loading…';
      d.appendChild(body);
      d.addEventListener('toggle', () => {
        openState[m.id] = d.open;
        try { localStorage.setItem(OPEN_KEY, JSON.stringify(openState)); } catch (e) { /* */ }
      });
      tabPane.appendChild(d);
      sections[m.id] = body;
      if (waiting[m.id]) { const go = waiting[m.id]; delete waiting[m.id]; go(); }
    }
    resolveRoot();
  }

  function init() {
    const sdk = PAGE.getWmeSdk({ scriptId: TB_ID, scriptName: TB_NAME });
    const start = () => buildTab(sdk).catch(e => console.error(`${TB_NAME}: could not build tab`, e));
    if (sdk.State.isReady && sdk.State.isReady()) start();
    else sdk.Events.once({ eventName: 'wme-ready' }).then(start);
  }
  (function waitForSdk() {
    if (PAGE.SDK_INITIALIZED) PAGE.SDK_INITIALIZED.then(init);
    else setTimeout(waitForSdk, 250);
  })();

  // What a tool sees as `window` (and `unsafeWindow`): the real page window, except getWmeSdk
  // gives an SDK whose Sidebar.registerScriptTab() returns this tool's section of the Lemon Box tab.
  function moduleWindow(id) {
    const getWmeSdk = opts => {
      const real = PAGE.getWmeSdk(opts);
      const sidebar = new Proxy(real.Sidebar, {
        get(t, k) {
          if (k === 'registerScriptTab') {
            return async () => {
              await rootReady;
              const pane = sections[id];
              pane.textContent = '';
              return { tabLabel: document.createElement('span'), tabPane: pane };
            };
          }
          const v = Reflect.get(t, k);
          return typeof v === 'function' ? v.bind(t) : v;
        },
      });
      return new Proxy(real, { get: (t, k) => (k === 'Sidebar' ? sidebar : Reflect.get(t, k)) });
    };
    return new Proxy(PAGE, {
      get(t, k) {
        if (k === 'getWmeSdk') return getWmeSdk;
        const v = Reflect.get(t, k);
        // Bind plain functions (setTimeout etc.) to the real window; leave classes alone.
        return typeof v === 'function' && !/^[A-Z]/.test(String(k)) ? v.bind(t) : v;
      },
    });
  }

  // Tools wait here until the tab is built, then all of them start.
  function run(id, fn) {
    waiting[id] = () => {
      try { const w = moduleWindow(id); fn(w, w); }
      catch (e) { console.error(`${TB_NAME}: ${id} failed to start`, e); }
    };
  }

  return { run };
})();

// ═════════════════════════════════════════════════════════════════════════════════════════════
// TOOL: Rank Script Guide (Canada) v0.2.3 (suggested from R1) — verbatim from wme-rank-script-guide.user.js (header removed)
// ═════════════════════════════════════════════════════════════════════════════════════════════
LEMONBOX.run("wme-rank-script-guide", function (window, unsafeWindow) {

/* How it works (v0.2.3)
 * v0.2.3: lists Mall Mapper (R2, places).
 * v0.2.2: Lemon Box no longer locks tools. The "Yours" r below is now the rank each Lemon Box
 *         tool is SUGGESTED for: every tool runs, and one above your rank shows a note saying it
 *         may not be much use yet. Mentoring focus per rank (RANK_FOCUS: R1 segments, R2 places,
 *         R3 URs and how segments and places fit together, R4 routing) is shown for each rank and
 *         used in those notes. Routing tools are suggested from R4: Route Callouts (was R2), the new
 *         PLR U-turn Tester, Traffic Watch, and WME Route Checker / Route Speeds (was R2).
 * v0.2.1: opens on Lemon Box's "View as" rank when one is set (any rank R1-R6), so the guide and
 *         the rank locks show the same rank. The rank buttons still pick any rank.
 * v0.2.0: part of Lemon Box. The "Yours" entries below are also Lemon Box's rank locks: each
 *         Lemon Box tool unlocks at the r given here (build-toolbox.mjs reads them). Change an r
 *         and rebuild to move a lock. Every Lemon Box tool must have an entry, or the build stops.
 * v0.1.1: RPP Lock Harmonizer entry updated for its v0.11.0 (also finds and adds missing entry
 *         points) and tagged Bulk.
 * - Adds a "Script Guide" tab to the WME sidebar.
 * - Reads your rank (WME SDK getUserInfo) and opens on it. Use the rank picker to look at any
 *   other rank, e.g. a mentee's.
 * - For the chosen rank it shows:
 *     1. What that rank can now edit under the Canadian minimum locking standard (Canada Main Page).
 *     2. Skills: Canadian ones, plus the global "Build the Ladder" skills for R3-R6. Canada has not
 *        published its own ladder, so those are labelled "Global ladder".
 *     3. Scripts: everything up to that rank (default), or only the ones new at that rank.
 * - Tags: CA = named on a Canadian Wazeopedia page. "Active 2026" = a release or an active forum
 *   thread in 2026. "Not checked" = not verified; check the Scripts Inventory before recommending it.
 *   "Yours" = Lemon Box scripts (not published).
 * - "I have it" ticks are remembered in this browser only. They track your own setup; nothing
 *   detects installed scripts automatically.
 * - "Copy list" copies the chosen rank's list as plain text to paste in Discord or a PM.
 * - The data comes from the doc "WME Scripts by Editor Rank (Canada)", as of 2026-12-03.
 */

(function () {
  'use strict';

  const SCRIPT_ID = 'wme-rank-script-guide';
  const SCRIPT_NAME = 'Rank Script Guide (Canada)';
  const VERSION = '0.2.3';
  const LEMONBOX_VIEW_KEY = 'wme-lemon-box-view-as'; // set by Lemon Box's "View as"
  const DATA_AS_OF = '2026-12-03';
  const SETTINGS_KEY = 'wme-rank-script-guide-settings';
  const INVENTORY_URL = 'https://docs.google.com/spreadsheets/d/1yrEZMrQyMjhgBAJuNj7Y8z0GxdKWgIEkHIQBhUM2H9k/edit#gid=0';
  const CANADA_MAIN_URL = 'https://www.waze.com/discuss/t/main-page/375323';

  // ---------- data ----------
  // Mentoring focus per rank (LemonCitron's framework). R5-R6 not set yet.
  // build-toolbox.mjs reads this too, for Lemon Box's "suggested from" notes.
  const RANK_FOCUS = { 1: 'segments', 2: 'places', 3: 'solving URs, and how segments and places fit together', 4: 'routing' };
  // r = rank 1-6 (not 0-based).
  const RANKS = [
    {
      r: 1, title: 'New editor', edits: 'Start', radius: '1 mi',
      locks: ['Street (L1)'],
      skills: ['Street segments: name, city, direction, connections', 'Canadian name abbreviations',
        'Update requests (URs) where you have driven', 'Basic places'],
      ladder: [],
      focus: 'Learn the basics',
    },
    {
      r: 2, title: 'Beginner editor', edits: '3K, automatic', radius: '2 mi',
      locks: ['Primary Street (L2)'],
      skills: ['Place update requests (PURs) and RPPs', 'House numbers', 'Parking-lot roads',
        'Speed limits', 'Checking that an edit routes correctly'],
      ladder: [],
      focus: 'Skill and edit quality',
    },
    {
      r: 3, title: 'Proficient editor (most AMs)', edits: '25K, automatic', radius: '3 mi',
      locks: ['Minor Highway (L3)', 'Unlabeled segment types (L3)', 'Segments with turn restrictions (L3)',
        'Completed places (L3)', 'Gas stations (L3)', 'Police / fire stations (L3)'],
      skills: ['AM area upkeep', 'Locking completed places to L3'],
      ladder: ['Road closures', 'Lane guidance', 'Moderating suggested edits', 'School zones', 'Permanent hazards'],
      focus: 'Skill and quality; most AMs hold R3',
    },
    {
      r: 4, title: 'Advanced editor', edits: '100K, request + review', radius: '4 mi',
      locks: ['Freeway (L4)', 'Major Highway (L4)', 'Railroad (L4)', 'Airports, hospitals, major landmarks (L4)',
        'Junction boxes (R4+ in Canada)', 'Traffic locks (capped at L4)'],
      skills: ['Junction boxes', 'L4 unlock and update requests (Canada forum, Discord)'],
      ladder: ['Lanes on junction boxes', 'Paths and far turns', 'Segment restrictions', 'Crisis response',
        'Mentoring and welcoming new editors'],
      focus: 'Communication and community involvement',
    },
    {
      r: 5, title: 'Expert editor and mentor', edits: '250K, request + review', radius: '4 mi',
      locks: ['Anything locked at L5, e.g. highways locked above the minimum'],
      skills: ['Minimum rank to request Country Manager (after time as a Provincial Manager)', 'Mentoring and leadership'],
      ladder: ['Requesting new imagery', 'Running map raids and projects', 'Working with country coordinators',
        'At least 3 community roles beyond Map Editor (Script Writer counts)'],
      focus: 'Mentoring and leadership',
    },
    {
      r: 6, title: 'Champ', edits: 'Champ selection', radius: 'Country-wide',
      locks: ['Everything'],
      skills: ['Leadership and community development'],
      ladder: [],
      focus: 'Leadership and community development',
    },
  ];

  // status: 'active' (Active 2026) | 'unchecked' | 'tool' (web tool, not a script) | 'yours' (Lemon Box)
  // start: true = one of the first five to give a new R1 mentee.
  // bulk: true = changes many objects quickly; introduce once single edits are clean.
  // url: install or info page; when absent, a Greasy Fork search link is built from the name.
  const SCRIPTS = [
    // R1
    { id: 'rankguide', r: 1, name: 'Rank Script Guide (Canada)', status: 'yours',
      what: 'This guide. In Lemon Box it also sets the rank each Lemon Box tool is suggested for' },
    { id: 'toolbox', r: 1, name: 'WME Toolbox', start: true, status: 'active',
      what: 'Shows segment locks, fixes junction nodes with the Q key, measures roads',
      url: 'https://www.waze.com/discuss/search?q=WME%20Toolbox' },
    { id: 'validator', r: 1, name: 'WME Validator + Validator Localization for Canada', start: true, ca: true, status: 'active',
      what: 'Highlights errors, including wrongly abbreviated Canadian street names (Localization: not checked)',
      url: 'https://greasyfork.org/en/scripts/1571-wme-validator',
      url2: 'https://greasyfork.org/en/scripts/11907-wme-validator-localization-for-canada' },
    { id: 'urce', r: 1, name: 'URComments-Enhanced (URC-E)', start: true, ca: true, status: 'unchecked',
      what: 'Standard UR replies, including the Canadian "4+0" follow-up' },
    { id: 'wmeph', r: 1, name: 'WME Place Harmonizer (WMEPH)', start: true, ca: true, status: 'unchecked',
      what: 'Standardizes place names and chain websites, parses phone numbers and hours (Canadian spreadsheet)' },
    { id: 'clicksaver', r: 1, name: 'WME ClickSaver', start: true, ca: true, status: 'unchecked',
      what: 'Fewer clicks for parking-lot and private roads and common attributes' },
    { id: 'urmp', r: 1, name: 'WME UR-MP Tracking', status: 'active',
      what: 'Keeps track of the URs and map problems you have handled' },
    { id: 'jai', r: 1, name: 'WME Junction Angle Info', ca: true, status: 'unchecked',
      what: 'Shows likely turn instructions at a junction from its angles' },
    { id: 'sidebarwiki', r: 1, name: 'WME Sidebar Wazeopedia', status: 'active',
      what: 'Opens the regional Wazeopedia in the WME sidebar' },
    { id: 'svl', r: 1, name: 'Street Vector Layer (SVL)', status: 'unchecked',
      what: 'Clearer road display, easier to read road types' },
    { id: 'oom', r: 1, name: 'WME Open Other Maps', status: 'unchecked',
      what: 'Opens the same spot in other maps and Street View to check' },
    // R2
    { id: 'pie', r: 2, name: 'WME Place Interface Enhancements (PIE)', ca: true, status: 'unchecked',
      what: 'Faster place creation, especially RPPs' },
    { id: 'rppvis', r: 2, name: 'WME RPP Visualizer', status: 'active',
      what: "Shows each RPP's number, entry point and connection line" },
    { id: 'hn', r: 2, name: 'WME Quick HN / WME HN NavPoints', status: 'active',
      what: 'Adds house numbers quickly; shows where each house number routes to (Quick HN: not checked)' },
    { id: 'speedhelper', r: 2, name: 'WME Speedhelper', status: 'active',
      what: 'Speed limit entry' },
    { id: 'roadsel', r: 2, name: 'WME Road Selector', status: 'active', bulk: true,
      what: 'Selects many segments at once by a condition (name, type, city)' },
    { id: 'scissors', r: 2, name: 'WME Segment Scissors', status: 'active',
      what: 'Splits a segment in one step' },
    { id: 'gplc', r: 2, name: 'WME Google Places Link Checker', status: 'active',
      what: 'Checks Google links on places' },
    { id: 'gis', r: 2, name: 'WME Geometries / WME GIS Layers', status: 'active', bulk: true,
      what: 'Overlay KML/GPX/GeoJSON files or municipal GIS data as a reference (Canadian GIS coverage not checked)' },
    { id: 'mallmapper', r: 2, name: 'Mall Mapper', status: 'yours', bulk: true,
      what: 'Adds the stores of a mall as places from a pasted list, one map click each, with an entry point at the right mall entrance' },
    // R3
    { id: 'closures', r: 3, name: 'WME Closures Toolkit', status: 'active',
      what: 'Recurring and queued road closures' },
    { id: 'lanetools', r: 3, name: 'WME LaneTools', status: 'active',
      what: 'Highlights and tools for lane guidance' },
    { id: 'shields', r: 3, name: 'WME Road Shield Assistant', status: 'unchecked',
      what: 'Road shields and directions on highways' },
    { id: 'rautil', r: 3, name: 'WME RA Util', status: 'active',
      what: 'Adjusts a roundabout without deleting and redrawing it' },
    { id: 'slcheck', r: 3, name: 'WME Speed Limit Checker', status: 'active',
      what: 'Checks speed limit, city and direction for every segment in an area' },
    { id: 'polyval', r: 3, name: 'WME Polygon Validator', status: 'active',
      what: 'Warns about invalid polygons for places and school zones',
      url: 'https://greasyfork.org/en/scripts/565403-wme-polygon-validator' },
    { id: 'river', r: 3, name: 'WME Street to River Plus', status: 'active',
      what: 'Draws water features from a street segment' },
    { id: 'magic', r: 3, name: 'WME Magic', status: 'unchecked',
      what: 'Detects common problems and suggests fixes' },
    { id: 'wazedevmap', r: 3, name: 'map.wazedev.com', ca: true, status: 'tool',
      what: 'Draws an AM polygon to paste as WKT in the AM request form',
      url: 'https://map.wazedev.com' },
    { id: 'rpplock', r: 3, name: 'RPP Lock Harmonizer', status: 'yours', bulk: true,
      what: 'Uplocks RPPs to L3 (Canadian standard) and finds RPPs with no entry point, adding one on the address street (within 50 m by default). You cannot lock above your own rank, so R3 minimum' },
    { id: 'ra2std', r: 3, name: 'RA to Standard Road', status: 'yours',
      what: 'Converts a roundabout to standard roads; turn-restricted segments must be L3' },
    // R4
    { id: 'jbutils', r: 4, name: 'Junction Box Utils', status: 'active',
      what: 'Tools for building and checking junction boxes',
      url: 'https://www.waze.com/discuss/search?q=Junction%20Box%20Utils' },
    { id: 'jbgeo', r: 4, name: 'WME - JB Geometry', status: 'active',
      what: 'Builds junction box shapes you can edit' },
    { id: 'koi', r: 4, name: 'WME RAPID KOI ROADS', status: 'active',
      what: 'Works faster through Project Koifish road suggestions (Canada: ignore the "off-road/not maintained" reason)',
      url: 'https://www.waze.com/discuss/search?q=WME%20RAPID%20KOI%20ROADS' },
    { id: 'route', r: 4, name: 'WME Route Checker / WME Route Speeds (MapOMatic fork)', status: 'unchecked',
      what: 'Checks routing between two segments after an edit' },
    { id: 'callouts', r: 4, name: 'Route Callouts', status: 'yours',
      what: 'Checks turn instructions and announcement distances. Read-only' },
    { id: 'plruturn', r: 4, name: 'PLR U-turn Tester', status: 'yours',
      what: 'Estimates how much time a U-turn at the end of a parking lot road would save over the way around the lot, to decide whether it is worth mapping. Read-only' },
    { id: 'trafficwatch', r: 4, name: 'Traffic Watch', status: 'yours',
      what: 'Live traffic at a complex intersection, to judge whether a junction box is needed' },
    { id: 'lemonbox', r: 4, name: 'Lemon Box (all of yours)', status: 'yours',
      what: 'Every tool runs at any rank; each notes the rank it is suggested for here' },
    // R5
    { id: 'datastore', r: 5, name: 'WME Data Store', status: 'unchecked',
      what: 'Collects cities, places, segments or URs while you pan, for a raid or audit list' },
  ];

  const STATUS_LABEL = { active: 'Active 2026', unchecked: 'Not checked', tool: 'Web tool', yours: 'Yours' };
  const STATUS_COLOR = { active: '#1a7f37', unchecked: '#b36b00', tool: '#5f6368', yours: '#7b1fa2' };

  function init() {
    const sdk = window.getWmeSdk({ scriptId: SCRIPT_ID, scriptName: SCRIPT_NAME });

    let settings = { cumulative: true, have: {}, showYours: true };
    let chosen = 1;     // rank shown, 1-6
    let myRank = null;  // 1-6, or null if unreadable
    let ui = {};

    // ---------- helpers ----------
    function loadSettings() {
      try {
        const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
        if (typeof s.cumulative === 'boolean') settings.cumulative = s.cumulative;
        if (typeof s.showYours === 'boolean') settings.showYours = s.showYours;
        if (s.have && typeof s.have === 'object') settings.have = s.have;
      } catch (e) { /* defaults */ }
    }
    function saveSettings() {
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* */ }
    }

    // WME stores rank 0-based (0 = R1). Returns 1-6 or null.
    function readRank() {
      let r = null;
      try { const i = sdk.State.getUserInfo(); if (i && typeof i.rank === 'number') r = i.rank; } catch (e) { /* */ }
      if (r === null) { try { r = W.loginManager.user.getRank(); } catch (e) { /* */ } }
      if (r === null) { try { r = W.loginManager.user.attributes.rank; } catch (e) { /* */ } }
      return typeof r === 'number' && r >= 0 && r <= 5 ? r + 1 : null;
    }

    const urlOf = s => s.url || `https://greasyfork.org/en/scripts?q=${encodeURIComponent(s.name.split(' / ')[0].split(' (')[0])}`;

    function el(tag, attrs = {}, ...kids) {
      const n = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'style') n.style.cssText = v;
        else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
        else if (v !== false && v !== null && v !== undefined) n.setAttribute(k, v === true ? '' : v);
      }
      for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) n.append(kid);
      return n;
    }

    function badge(text, color) {
      return el('span', { style: `display:inline-block;font-size:10px;line-height:14px;padding:0 4px;margin-left:4px;border-radius:3px;border:1px solid ${color};color:${color};white-space:nowrap` }, text);
    }

    function scriptsFor(rank) {
      return SCRIPTS.filter(s => (settings.cumulative ? s.r <= rank : s.r === rank)
        && (settings.showYours || s.status !== 'yours'));
    }

    // ---------- render ----------
    function renderRank() {
      const info = RANKS[chosen - 1];
      const box = ui.body;
      box.innerHTML = '';

      // Who
      ui.who.textContent = myRank
        ? (chosen === myRank ? `You are R${myRank}.` : `You are R${myRank}. Showing R${chosen} ${chosen > myRank ? '(what is ahead)' : '(e.g. for a mentee)'}.`)
        : 'Could not read your rank — pick one.';

      // Snapshot
      box.append(el('div', { style: 'margin:6px 0;color:#444' },
        `R${info.r} · ${info.title} · ${info.edits} · radius ${info.radius} · focus: ${info.focus}${RANK_FOCUS[info.r] ? ` · mentoring focus: ${RANK_FOCUS[info.r]}` : ''}`));

      // What you can edit
      box.append(el('details', { open: true, style: 'margin-bottom:6px' },
        el('summary', { style: 'font-weight:bold;cursor:pointer' }, `New at R${info.r}: Canadian locks you can edit`),
        el('ul', { style: 'margin:4px 0 0 18px;padding:0' }, info.locks.map(t => el('li', {}, t))),
        info.r >= 3 ? el('div', { style: 'font-size:11px;color:#555;margin-top:2px' },
          'Ramps take the highest lock of a connected segment. Never lower a lock that is above the minimum.') : null));

      // Skills
      const skills = el('details', { open: true, style: 'margin-bottom:6px' },
        el('summary', { style: 'font-weight:bold;cursor:pointer' }, `Skills at R${info.r}`),
        el('ul', { style: 'margin:4px 0 0 18px;padding:0' }, info.skills.map(t => el('li', {}, t, badge('CA', '#c62828')))));
      if (info.ladder.length) {
        skills.append(el('div', { style: 'font-size:11px;margin-top:4px' },
          `To move up to R${info.r + 1} (global ladder; Canada has no published ladder):`),
        el('ul', { style: 'margin:2px 0 0 18px;padding:0' }, info.ladder.map(t => el('li', {}, t))));
      }
      box.append(skills);

      // Scripts
      const list = scriptsFor(chosen);
      const have = list.filter(s => settings.have[s.id]).length;
      const scriptsBox = el('details', { open: true },
        el('summary', { style: 'font-weight:bold;cursor:pointer' },
          `Scripts ${settings.cumulative ? `up to R${chosen}` : `new at R${chosen}`} (${have} of ${list.length} ticked)`));

      if (!list.length) {
        scriptsBox.append(el('div', { style: 'margin-top:4px' },
          chosen === 6
            ? 'No script is specific to R6. Champs use the full set to run country-wide projects.'
            : 'No scripts new at this rank. Tick "Everything up to this rank" to see the full set.'));
      }

      for (let r = 1; r <= 6; r++) {
        const group = list.filter(s => s.r === r);
        if (!group.length) continue;
        if (settings.cumulative) scriptsBox.append(el('div', { style: 'margin:8px 0 2px;font-weight:bold;color:#555;border-bottom:1px solid #ddd' }, `From R${r}`));
        for (const s of group) {
          const tick = el('input', { type: 'checkbox', title: 'I have it (remembered in this browser)' });
          tick.checked = !!settings.have[s.id];
          tick.addEventListener('change', () => {
            if (tick.checked) settings.have[s.id] = true; else delete settings.have[s.id];
            saveSettings();
            renderRank();
          });
          const name = s.status === 'yours'
            ? el('b', {}, s.name)
            : el('a', { href: urlOf(s), target: '_blank', rel: 'noopener noreferrer' }, s.name);
          const extra = s.url2 ? el('a', { href: s.url2, target: '_blank', rel: 'noopener noreferrer', style: 'font-size:11px;margin-left:4px' }, '[CA localization]') : null;
          scriptsBox.append(el('div', { style: 'display:flex;gap:6px;align-items:flex-start;margin:4px 0' },
            tick,
            el('div', {},
              name, extra,
              s.start && r === 1 ? badge('Start here', '#1a73e8') : null,
              s.ca ? badge('CA', '#c62828') : null,
              badge(STATUS_LABEL[s.status], STATUS_COLOR[s.status]),
              s.bulk ? badge('Bulk', '#c62828') : null,
              el('div', { style: 'font-size:11px;color:#444' }, s.what))));
        }
      }
      box.append(scriptsBox);

      box.append(el('div', { style: 'font-size:11px;color:#555;margin-top:8px' },
        'Bulk = changes many objects fast; introduce once single edits are clean. Check "Not checked" scripts in the ',
        el('a', { href: INVENTORY_URL, target: '_blank', rel: 'noopener noreferrer' }, 'Scripts Inventory'),
        ' before recommending them. Lock standard: ',
        el('a', { href: CANADA_MAIN_URL, target: '_blank', rel: 'noopener noreferrer' }, 'Canada Main Page'),
        `. Data as of ${DATA_AS_OF}.`));

      // Rank buttons
      [...ui.rankBtns.children].forEach(b => {
        const r = Number(b.dataset.rank);
        b.className = `waze-btn waze-btn-small ${r === chosen ? 'waze-btn-blue' : 'waze-btn-white'}`;
        b.textContent = r === myRank ? `R${r} (you)` : `R${r}`;
      });
    }

    // Plain-text list for Discord / PM.
    function plainList() {
      const info = RANKS[chosen - 1];
      const lines = [`WME scripts for R${chosen} (${info.title}), Canada — as of ${DATA_AS_OF}`, ''];
      lines.push(`New locks you can edit at R${chosen}: ${info.locks.join('; ')}`, '');
      const list = scriptsFor(chosen).filter(s => s.status !== 'yours');
      for (let r = 1; r <= 6; r++) {
        const group = list.filter(s => s.r === r);
        if (!group.length) continue;
        if (settings.cumulative) lines.push(`From R${r}:`);
        for (const s of group) {
          const tags = [s.start && r === 1 ? 'start here' : null, s.ca ? 'CA' : null, s.bulk ? 'bulk' : null].filter(Boolean);
          lines.push(`- ${s.name}${tags.length ? ` [${tags.join(', ')}]` : ''}: ${s.what} — ${urlOf(s)}`);
        }
        lines.push('');
      }
      lines.push(`Scripts Inventory: ${INVENTORY_URL}`);
      return lines.join('\n');
    }

    // ---------- UI ----------
    async function buildTab() {
      const { tabLabel, tabPane } = await sdk.Sidebar.registerScriptTab();
      tabLabel.textContent = 'Script Guide';
      tabLabel.title = SCRIPT_NAME;

      loadSettings();
      myRank = readRank();
      let viewAs = null;
      try { viewAs = Number(localStorage.getItem(LEMONBOX_VIEW_KEY)) || null; } catch (e) { /* */ }
      chosen = (viewAs >= 1 && viewAs <= 6 ? viewAs : myRank) || 1;

      const rankBtns = el('div', { style: 'display:flex;flex-wrap:wrap;gap:4px;margin:6px 0' },
        [1, 2, 3, 4, 5, 6].map(r => el('button', {
          'data-rank': r,
          class: 'waze-btn waze-btn-small waze-btn-white',
          onclick: () => { chosen = r; renderRank(); },
        }, `R${r}`)));

      const cumBox = el('input', { type: 'checkbox' });
      cumBox.checked = settings.cumulative;
      cumBox.addEventListener('change', () => { settings.cumulative = cumBox.checked; saveSettings(); renderRank(); });

      const yoursBox = el('input', { type: 'checkbox' });
      yoursBox.checked = settings.showYours;
      yoursBox.addEventListener('change', () => { settings.showYours = yoursBox.checked; saveSettings(); renderRank(); });

      const status = el('div', { style: 'font-style:italic;font-size:11px;min-height:14px;margin-top:4px' });
      const copyBtn = el('button', {
        class: 'waze-btn waze-btn-small waze-btn-white',
        title: 'Copy this rank\'s list as plain text (your own Lemon Box scripts are left out)',
        onclick: async () => {
          try { await navigator.clipboard.writeText(plainList()); status.textContent = `R${chosen} list copied. Paste it in Discord or a PM.`; }
          catch (e) { status.textContent = 'Could not copy (browser blocked clipboard access).'; }
        },
      }, 'Copy list');

      const who = el('div', { style: 'font-weight:bold' });
      const body = el('div');

      tabPane.innerHTML = '';
      tabPane.append(el('div', { style: 'padding:8px;font-size:13px' },
        el('h4', { style: 'margin:0 0 4px' }, SCRIPT_NAME, ' ', el('small', {}, `v${VERSION}`)),
        el('p', { style: 'margin:0 0 6px' }, 'Scripts matched to each editor rank, using the Canadian locking standard. Read-only.'),
        who, rankBtns,
        el('label', { style: 'display:block' }, cumBox, ' Everything up to this rank (untick: only new at this rank)'),
        el('label', { style: 'display:block' }, yoursBox, ' Show my Lemon Box scripts'),
        el('div', { style: 'margin-top:4px' }, copyBtn), status,
        body));

      ui = { who, rankBtns, body };
      renderRank();
    }

    const start = () => buildTab().catch(e => console.error(`${SCRIPT_NAME}: could not build tab`, e));
    if (sdk.State.isReady && sdk.State.isReady()) start();
    else sdk.Events.once({ eventName: 'wme-ready' }).then(start);
  }

  (function waitForSdk() {
    if (window.SDK_INITIALIZED) window.SDK_INITIALIZED.then(init);
    else setTimeout(waitForSdk, 250);
  })();
})();
});

// ═════════════════════════════════════════════════════════════════════════════════════════════
// TOOL: Mall Mapper v0.1.0 (suggested from R2) — verbatim from wme-mall-mapper.user.js (header removed)
// ═════════════════════════════════════════════════════════════════════════════════════════════
LEMONBOX.run("wme-mall-mapper", function (window, unsafeWindow) {

/* How it works (v0.1.0)
 * 1. Mall: select the mall's own place in WME and click "Use selected place". Its name and address
 *    are copied to every store. (No mall place yet? Type the name; stores then get no address.)
 * 2. Entrances: name each mall entrance and click it on the map, beside the lot road drivers use.
 * 3. Stores: paste a list, one store per line. Columns: Store, Category, Entrance, Unit, Phone,
 *    Website, Lat, Lon. Only Store is needed. Tabs (copied from a spreadsheet) or commas both work,
 *    and a header row may put the columns in any order.
 * 4. Place stores: click the map where each store is. Rows that have Lat and Lon need no click.
 *
 * Each store becomes a Point place (official WME SDK, addVenue) with:
 *   - name "Store - Mall" (Canadian Places page: specific name first, hyphen, then the area name),
 *   - one entry point, named after the entrance and placed at it. The entrance is the one in the
 *     list, or else the closest one to the store in a straight line (a guess: check it),
 *   - the mall's street and house number, the phone and website, and "Unit n" as the description.
 * Categories come from the list, or are guessed from the name. A store with no category is never
 * added until one is picked.
 *
 * Not added twice: a store is skipped when a loaded place with the same name (with or without
 * " - Mall") is within 300 m of the mall. "Add anyway" overrides that for one store. What is "on the
 * map" is always read from WME, never remembered, so undo and reload cannot make it wrong. That
 * needs the places to be loaded, so placing only starts with the mall on screen at zoom 17 or more.
 *
 * Each store is about 4 unsaved edits. Placing pauses at a cap (default 80 unsaved edits) so you can
 * check and save. Nothing is ever saved by the script. The list is kept in this browser.
 */

(function () {
  'use strict';

  const SCRIPT_ID = 'wme-mall-mapper';
  const SCRIPT_NAME = 'Mall Mapper';
  const VERSION = '0.1.0';
  const DATA_KEY = 'wme-mall-mapper-data';
  const LAYER = 'wme_mall_mapper';
  const MIN_ZOOM = 17;
  const NEAR_M = 300;
  const EDITS_PER_STORE = 4;
  const COLORS = ['#d93025', '#1a73e8', '#188038', '#9334e6', '#e8710a', '#00838f', '#c2185b', '#5d4037'];

  /* ENGINE START (no WME dependencies, so it can be tested on its own) */
  const Engine = (() => {
    const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/&/g, ' and ').replace(/['’`.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

    function dist(a, b) {
      const kx = 111320 * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
      return Math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * 110540);
    }
    // A point standing for a place: the point itself, or the middle of an area's bounding box.
    function centre(g) {
      if (!g) return null;
      if (g.type === 'Point') return g.coordinates;
      const ring = g.coordinates[0], xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
      return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    }

    const COLS = ['name', 'category', 'entrance', 'unit', 'phone', 'url', 'lat', 'lon'];
    const HEADERS = {
      store: 'name', name: 'name', 'store name': 'name', category: 'category', type: 'category',
      entrance: 'entrance', exit: 'entrance', door: 'entrance', unit: 'unit', suite: 'unit',
      phone: 'phone', telephone: 'phone', website: 'url', url: 'url', web: 'url',
      lat: 'lat', latitude: 'lat', lon: 'lon', lng: 'lon', long: 'lon', longitude: 'lon',
    };
    function splitLine(line, sep) {
      const out = [];
      let cur = '', q = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (q) {
          if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
          else if (c === '"') q = false;
          else cur += c;
        } else if (c === '"' && !cur.trim()) { q = true; cur = ''; }
        else if (c === sep) { out.push(cur.trim()); cur = ''; }
        else cur += c;
      }
      out.push(cur.trim());
      return out;
    }
    function parseList(text) {
      const lines = String(text || '').split(/\r?\n/).filter(l => l.trim());
      const sep = lines.some(l => l.includes('\t')) ? '\t' : ',';
      let cols = COLS;
      const problems = [], rows = [];
      lines.forEach((line, i) => {
        const cells = splitLine(line, sep);
        if (i === 0) {
          const h = cells.map(c => HEADERS[norm(c)] || null);
          if (h.includes('name') && (cells.length === 1 || h.filter(Boolean).length > 1)) { cols = h; return; }
        }
        const r = {};
        cols.forEach((k, j) => { if (k && cells[j]) r[k] = cells[j]; });
        if (!r.name) { problems.push(`Line ${i + 1} has no store name.`); return; }
        const s = { name: r.name, category: r.category || '', entrance: r.entrance || '', unit: r.unit || '', phone: r.phone || '', url: r.url || '', at: null };
        if (r.lat || r.lon) {
          const la = Number(r.lat), lo = Number(r.lon);
          if (r.lat && r.lon && Math.abs(la) <= 90 && Math.abs(lo) <= 180) s.at = [lo, la];
          else problems.push(`${r.name}: Lat / Lon not readable, so it needs a click.`);
        }
        rows.push(s);
      });
      return { rows, problems };
    }

    // Category guesses, first match wins. Tested against the normalized name.
    const GUESS = [
      [/\b(tim hortons|starbucks|second cup|cafe|coffee|tea|davidstea|bubble tea|chatime)\b/, 'CAFE'],
      [/\b(food court)\b/, 'FOOD_COURT'],
      [/\b(mcdonalds|subway|a and w|wendys|burger king|kfc|taco bell|popeyes|harveys|dairy queen|new york fries|thai express|manchu wok|freshii|mr sub|pizza pizza|jimmy the greek|mary browns)\b/, 'FAST_FOOD'],
      [/\b(ice cream|gelato|yogurt|baskin robbins)\b/, 'ICE_CREAM'],
      [/\b(bakery|bread|cinnabon|cobs|pretzels?)\b/, 'BAKERY'],
      [/\b(restaurant|sushi|grill|pizza|pizzeria|shawarma|noodles?|bistro|kitchen|diner|pho)\b/, 'RESTAURANT'],
      [/\b(pub|bar)\b/, 'BAR'],
      [/\b(shoppers drug mart|rexall|pharmasave|pharmacy|drug mart|guardian|ida)\b/, 'PHARMACY'],
      [/\b(td|rbc|cibc|scotiabank|bmo|bank|credit union|tangerine|national bank)\b/, 'BANK_FINANCIAL'],
      [/\b(metro|loblaws|sobeys|freshco|no frills|food basics|farm boy|longos|grocery|supermarket|foodland)\b/, 'SUPERMARKET_GROCERY'],
      [/\b(rogers|bell|telus|fido|koodo|virgin plus|freedom mobile|wow mobile|wireless|tbooth|cell|mobile)\b/, 'TELECOM'],
      [/\b(best buy|the source|electronics|apple|ebgames|eb games|gamestop)\b/, 'ELECTRONICS'],
      [/\b(walmart|hudsons bay|giant tiger|winners|dollarama|dollar tree)\b/, 'DEPARTMENT_STORE'],
      [/\b(canadian tire|home hardware|rona|hardware|home depot|lowes)\b/, 'HARDWARE_STORE'],
      [/\b(sport chek|sports experts|sports?|golf town)\b/, 'SPORTING_GOODS'],
      [/\b(indigo|chapters|coles|books?|bookstore)\b/, 'BOOKSTORE'],
      [/\b(peoples|michael hill|pandora|charm diamond|jewell?ers|jewell?e?ry|swarovski)\b/, 'JEWELRY'],
      [/\b(optical|lenscrafters|eyewear|vision|salon|hair|nails?|spa|barbers?|barbershop|sephora|bath and body works|the body shop|beauty|first choice haircutters)\b/, 'PERSONAL_CARE'],
      [/\b(dental|dentist|clinic|medical|physio|physiotherapy|doctors?|lifelabs|dynacare)\b/, 'DOCTOR_CLINIC'],
      [/\b(goodlife|fit4less|gym|fitness)\b/, 'GYM_FITNESS'],
      [/\b(petsmart|pet valu|pets?|veterinary)\b/, 'PET_STORE_VETERINARIAN_SERVICES'],
      [/\b(toys?|mastermind|build a bear)\b/, 'TOY_STORE'],
      [/\b(florist|flowers?)\b/, 'FLOWERS'],
      [/\b(hallmark|gifts?|carlton cards|cards)\b/, 'GIFTS'],
      [/\b(cineplex|cinemas?|landmark cinemas|movies?)\b/, 'MOVIE_THEATER'],
      [/\b(dry clean(ers?|ing)?|laundry|laundromat)\b/, 'LAUNDRY_DRY_CLEAN'],
      [/\b(travel|flight centre)\b/, 'TRAVEL_AGENCY'],
      [/\b(serviceontario|service canada|passport)\b/, 'GOVERNMENT'],
      [/\b(library)\b/, 'LIBRARY'],
      [/\b(canada post|post office)\b/, 'POST_OFFICE'],
      [/\b(michaels|fabricland|crafts?)\b/, 'ARTS_AND_CRAFTS'],
      [/\b(furniture|structube|leons|the brick|homesense|linen chest|sleep country|bouclair)\b/, 'FURNITURE_HOME_STORE'],
      [/\b(lcbo|beer store|convenience|international news)\b/, 'CONVENIENCE_STORE'],
      [/\b(ardene|h and m|old navy|gap|roots|aritzia|garage|dynamite|la vie en rose|la senza|lululemon|marks|foot locker|aldo|spring|softmoc|call it spring|bluenotes|urban planet|reitmans|rickis|moores|suzy shier|eclipse|the childrens place|carters|payless|sketchers|skechers|clothing|fashions?|shoes?|apparel|boutique|lids)\b/, 'FASHION_AND_CLOTHING'],
    ];
    function guessCategory(name) {
      const n = norm(name);
      for (const [re, id] of GUESS) if (re.test(n)) return id;
      return '';
    }
    // cats: [{ id, label }]. Accepts a WME id or the name WME shows.
    function findCategory(text, cats) {
      const n = norm(text);
      if (!n) return '';
      const c = cats.find(x => norm(x.id) === n || norm(x.label) === n);
      return c ? c.id : '';
    }

    const fullName = (store, mall, suffix) => {
      const m = String(mall || '').trim();
      return suffix && m && !norm(store).endsWith(norm(m)) ? `${store} - ${m}` : store;
    };
    // Do an existing place's name and a store in the list mean the same shop?
    function sameStore(placeName, store, mall) {
      const p = norm(placeName), s = norm(store), m = norm(mall);
      return !!p && !!s && (p === s || (!!m && p === `${s} ${m}`));
    }
    function nearest(p, entrances) {
      let best = null, bd = Infinity;
      for (const e of entrances) { const d = dist(p, e.at); if (d < bd) { bd = d; best = e; } }
      return best;
    }
    const findEntrance = (name, entrances) => entrances.find(e => norm(e.name) === norm(name)) || null;

    return { norm, dist, centre, parseList, guessCategory, findCategory, fullName, sameStore, nearest, findEntrance };
  })();
  /* ENGINE END */

  function init() {
    const sdk = window.getWmeSdk({ scriptId: SCRIPT_ID, scriptName: SCRIPT_NAME });
    const V = sdk.DataModel.Venues;
    let ui = {};
    let cats = [];
    let run = null;      // the current "click the map" job; replaced or cleared to cancel it
    let layerOk = false;

    // ---------- saved list ----------
    const EMPTY = () => ({ mall: { name: '', venueId: null, streetId: null, houseNumber: '', address: '', at: null }, entrances: [], stores: [], suffix: true, lock: '', cap: 80 });
    let data = EMPTY();
    try {
      const d = JSON.parse(localStorage.getItem(DATA_KEY) || 'null');
      if (d && d.mall && Array.isArray(d.entrances) && Array.isArray(d.stores)) data = Object.assign(EMPTY(), d);
    } catch (e) { /* start empty */ }
    const save = () => { try { localStorage.setItem(DATA_KEY, JSON.stringify(data)); } catch (e) { /* */ } };

    // ---------- small helpers ----------
    function el(tag, props, ...kids) {
      const n = document.createElement(tag);
      for (const [k, v] of Object.entries(props || {})) {
        if (k === 'style') n.style.cssText = v;
        else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
        else n[k] = v;
      }
      n.append(...kids.filter(k => k !== null && k !== undefined));
      return n;
    }
    const btn = (text, onclick, title) => el('button', { type: 'button', className: 'waze-btn waze-btn-small waze-btn-white', textContent: text, onclick, title: title || '' });
    const setStatus = (t, bad) => { ui.status.textContent = t; ui.status.style.color = bad ? '#a50e0e' : ''; };
    const log = t => ui.log.prepend(el('div', {}, t));
    const unsaved = () => { try { return sdk.Editing.getUnsavedChangesCount(); } catch (e) { return 0; } };
    const section = () => (ui.status ? ui.status.closest('details') : null);

    function userRank() {
      try { const i = sdk.State.getUserInfo(); if (i && typeof i.rank === 'number') return i.rank; } catch (e) { /* */ }
      return 0;
    }
    function loadCategories() {
      let subs = [];
      try { subs = V.getVenueSubCategories(); } catch (e) { console.warn(`${SCRIPT_NAME}: could not read categories`, e); }
      cats = subs.map(c => ({ id: c.subCategoryId, label: c.localizedName || c.subCategoryId }))
        .sort((a, b) => a.label.localeCompare(b.label));
      cats.unshift({ id: 'SHOPPING_AND_SERVICES', label: 'Shopping and services (general)' });
    }
    // Turn the category text from the list into an id WME knows, or guess one from the name.
    function resolveCategory(s) {
      if (s.category) return Engine.findCategory(s.category, cats);
      if (s.noGuess) return ''; // the list named a category WME does not have: ask, do not guess
      const g = Engine.guessCategory(s.name);
      return cats.some(c => c.id === g) ? g : '';
    }

    // ---------- what is on the map ----------
    const mallCentre = () => data.mall.at
      || (data.entrances.length ? Engine.centre({ type: 'Polygon', coordinates: [data.entrances.map(e => e.at)] }) : null);
    function nearbyPlaces() {
      const c = mallCentre();
      let all = [];
      try { all = V.getAll(); } catch (e) { /* */ }
      return all.filter(v => {
        if (!v.geometry || v.isResidential || String(v.id) === String(data.mall.venueId)) return false;
        return !c || Engine.dist(c, Engine.centre(v.geometry)) <= NEAR_M;
      });
    }
    const matchIn = (s, places) => places.find(v => [v.name, ...(v.aliases || [])].some(n => Engine.sameStore(n, s.name, data.mall.name))) || null;
    const entranceFor = (s, at) => (s.entrance ? Engine.findEntrance(s.entrance, data.entrances) : (at ? Engine.nearest(at, data.entrances) : null));

    // Can we trust "not on the map yet"? Only if the mall is on screen and zoomed in.
    function viewProblem() {
      try {
        if (sdk.Map.getZoomLevel() < MIN_ZOOM) return `Zoom in to level ${MIN_ZOOM} or closer first, so WME loads the places already there.`;
        const c = mallCentre(), x = sdk.Map.getMapExtent();
        if (c && (c[0] < x[0] || c[0] > x[2] || c[1] < x[1] || c[1] > x[3])) return 'Move the map to the mall first, so WME loads the places already there.';
      } catch (e) { return `Could not read the map view: ${e.message}`; }
      return '';
    }

    // ---------- create one store ----------
    function createStore(s, at) {
      const problems = [];
      const step = (what, fn) => { try { fn(); } catch (e) { problems.push(`${what}: ${e.message || e}`); } };
      let id;
      try { id = String(V.addVenue({ category: resolveCategory(s), geometry: { type: 'Point', coordinates: at } })); }
      catch (e) { log(`✗ ${s.name}: not added (${e.message || e})`); return false; }
      const upd = { venueId: id, name: Engine.fullName(s.name, data.mall.name, data.suffix) };
      if (s.phone) upd.phone = s.phone;
      if (s.url) upd.url = s.url;
      if (s.unit) upd.description = `Unit ${s.unit.replace(/^(unit|suite|#)\s*/i, '')}`;
      if (data.lock !== '') upd.lockRank = Math.min(Number(data.lock), userRank());
      step('details', () => V.updateVenue(upd));
      if (data.mall.streetId !== null) {
        const addressData = { streetId: data.mall.streetId };
        if (data.mall.houseNumber) addressData.houseNumber = data.mall.houseNumber;
        step('address', () => V.updateAddress({ venueId: id, addressData }));
      }
      const e = entranceFor(s, at);
      if (e) {
        step('entry point', () => V.replaceNavigationPoints({
          venueId: id,
          navigationPoints: [{ point: { type: 'Point', coordinates: e.at }, name: e.name, isEntry: true, isExit: true, isPrimary: true }],
        }));
      } else problems.push(s.entrance ? `no entrance called "${s.entrance}", so no entry point was set` : 'no entrances marked, so no entry point was set');
      s.addAnyway = false;
      log(`${problems.length ? '⚠' : '✓'} ${s.name}${e ? ` → ${e.name}` : ''}${problems.length ? ` (added, but ${problems.join('; ')})` : ''}`);
      return true;
    }

    // ---------- clicking the map ----------
    function stop(msg) {
      if (run) run = null;
      ui.stop.style.display = ui.skip.style.display = 'none';
      if (msg) setStatus(msg);
    }
    async function clickPoint(job) {
      try {
        const p = await sdk.Map.drawPoint();
        return run === job && p && p.coordinates ? p.coordinates.slice(0, 2) : null;
      } catch (e) {
        if (run === job) stop('Stopped: the map click was cancelled.');
        return null;
      }
    }

    async function addEntrance() {
      const name = ui.entName.value.trim();
      if (!name) return setStatus('Type a name for the entrance first, for example "North entrance".', true);
      const old = Engine.findEntrance(name, data.entrances);
      const job = run = {};
      ui.skip.style.display = 'none';
      ui.stop.style.display = '';
      setStatus(`Click the map at "${name}", beside the lot road drivers use.${old ? ' This moves the one already marked.' : ''}`);
      const at = await clickPoint(job);
      if (!at) return;
      if (old) old.at = at; else data.entrances.push({ name, at });
      ui.entName.value = '';
      save();
      stop(`"${name}" marked.`);
      render();
    }

    async function place(list) {
      if (!data.mall.name.trim()) return setStatus('Set the mall first (step 1).', true);
      const vp = viewProblem();
      if (vp) return setStatus(vp, true);
      const places = nearbyPlaces();
      const todo = list.filter(s => s.addAnyway || !matchIn(s, places));
      const noCat = todo.filter(s => !resolveCategory(s));
      // Rows with coordinates first: they need no click.
      const queue = todo.filter(s => resolveCategory(s)).sort((a, b) => (b.at ? 1 : 0) - (a.at ? 1 : 0));
      const left = noCat.length ? ` ${noCat.length} still need${noCat.length === 1 ? 's' : ''} a category.` : '';
      if (!queue.length) return setStatus(`Nothing to place.${left}`, !!noCat.length);
      const job = run = {};
      let i = 0, added = 0;
      const finish = () => { stop(`${added} added, not saved yet. Check them, then save in WME.${left}`); render(); };
      const ask = () => setStatus(`Click the map where "${queue[i].name}" is. (${i + 1} of ${queue.length})`);
      ui.stop.style.display = ui.skip.style.display = '';
      ui.skip.onclick = () => { if (run !== job) return; i++; if (i < queue.length) ask(); else finish(); };
      while (run === job && i < queue.length) {
        if (unsaved() + EDITS_PER_STORE > data.cap) {
          stop(`Paused at ${unsaved()} unsaved edits (cap ${data.cap}). Check and save in WME, then click Place stores to carry on.`);
          render();
          return;
        }
        let at = queue[i].at;
        if (!at) {
          ask();
          at = await clickPoint(job);
          if (!at || run !== job) return;
        }
        if (createStore(queue[i], at)) added++;
        i++;
        render();
      }
      if (run === job) finish();
    }

    // ---------- the mall's own place ----------
    function useSelected() {
      let sel = null;
      try { sel = sdk.Editing.getSelection(); } catch (e) { /* */ }
      if (!sel || sel.objectType !== 'venue' || !sel.ids || sel.ids.length !== 1) return setStatus('Select the mall\'s place on the map first (just that one).', true);
      const v = V.getById({ venueId: String(sel.ids[0]) });
      if (!v) return setStatus('WME has not loaded that place. Try again.', true);
      let a = null;
      try { a = V.getAddress({ venueId: String(v.id) }); } catch (e) { /* */ }
      const street = a && a.street;
      data.mall = {
        name: v.name || '', venueId: String(v.id), at: Engine.centre(v.geometry),
        streetId: street && street.id !== undefined ? street.id : null,
        houseNumber: (a && a.houseNumber) || '',
        address: street ? [[a.houseNumber, street.name].filter(Boolean).join(' '), a.city && a.city.name].filter(Boolean).join(', ') : '',
      };
      save();
      render();
      setStatus(street ? 'Mall set.' : 'Mall set, but it has no street, so stores will get no address. Fix the mall\'s address and click again.', !street);
    }
    // Put the named entrances on the mall's own place too. Its existing entry points are kept.
    function entrancesToMall() {
      const v = data.mall.venueId && V.getById({ venueId: data.mall.venueId });
      if (!v) return setStatus('Set the mall from its place first (step 1), with it on screen.', true);
      const cur = v.navigationPoints || [];
      const add = data.entrances.filter(e => !cur.some(n => n.point && (Engine.dist(n.point.coordinates, e.at) < 3 || Engine.norm(n.name) === Engine.norm(e.name))));
      if (!add.length) return setStatus('The mall already has an entry point for every entrance marked here.');
      const pts = [...cur, ...add.map((e, i) => ({
        point: { type: 'Point', coordinates: e.at }, name: e.name, isEntry: true, isExit: true,
        isPrimary: i === 0 && !cur.some(n => n.isPrimary),
      }))];
      try { V.replaceNavigationPoints({ venueId: data.mall.venueId, navigationPoints: pts }); setStatus(`${add.length} entry point${add.length === 1 ? '' : 's'} added to the mall, not saved yet.`); }
      catch (e) { setStatus(`Could not add them: ${e.message || e}`, true); }
    }

    // ---------- list ----------
    function loadList() {
      const { rows, problems } = Engine.parseList(ui.paste.value);
      let added = 0, updated = 0;
      for (const r of rows) {
        const cat = r.category && !Engine.findCategory(r.category, cats);
        if (cat) { problems.push(`${r.name}: WME has no category "${r.category}". Pick one.`); r.category = ''; r.noGuess = true; }
        // The same store twice in one mall is rare; the later line wins unless the unit differs.
        const old = data.stores.find(s => Engine.norm(s.name) === Engine.norm(r.name) && (!s.unit || !r.unit || s.unit === r.unit));
        if (old) { for (const k of Object.keys(r)) if (r[k]) old[k] = r[k]; updated++; } else { data.stores.push(r); added++; }
      }
      const unknown = [...new Set(rows.map(r => r.entrance).filter(n => n && !Engine.findEntrance(n, data.entrances)))];
      if (unknown.length) problems.push(`Entrances to mark in step 2: ${unknown.join(', ')}.`);
      save();
      if (rows.length) ui.paste.value = '';
      problems.reverse().forEach(p => log(`⚠ ${p}`));
      setStatus(rows.length ? `${added} added to the list${updated ? `, ${updated} updated` : ''}.` : 'Paste a list first.', !rows.length);
      render();
    }

    // Where each listed store is now: [{ s, venue, entrance }].
    function survey() {
      const places = nearbyPlaces();
      return data.stores.map(s => {
        const venue = matchIn(s, places);
        const at = venue ? Engine.centre(venue.geometry) : s.at;
        return { s, venue, at, entrance: entranceFor(s, at) };
      });
    }
    async function copy(text, what) {
      try { await navigator.clipboard.writeText(text); setStatus(`${what} copied.`); }
      catch (e) { ui.paste.value = text; setStatus('The browser blocked copying, so it is in the list box instead.', true); }
    }
    function directoryText() {
      const rows = survey(), out = [`${data.mall.name || 'Mall'}: which entrance for which store`];
      for (const e of data.entrances) out.push('', `${e.name}:`, ...rows.filter(r => r.entrance === e).map(r => `- ${r.s.name}${r.s.unit ? ` (${r.s.unit})` : ''}`));
      const rest = rows.filter(r => !r.entrance);
      if (rest.length) out.push('', 'No entrance yet:', ...rest.map(r => `- ${r.s.name}`));
      return out.join('\n');
    }
    function tableText() {
      const clean = x => String(x === null || x === undefined ? '' : x).replace(/[\t\r\n]+/g, ' ');
      return [['Store', 'Category', 'Entrance', 'Unit', 'Phone', 'Website', 'Lat', 'Lon'],
        ...survey().map(({ s, at, entrance }) => [s.name, resolveCategory(s), entrance ? entrance.name : s.entrance, s.unit, s.phone, s.url, at ? at[1].toFixed(6) : '', at ? at[0].toFixed(6) : ''])]
        .map(r => r.map(clean).join('\t')).join('\n');
    }

    // ---------- map drawing: entrances, and a line from each store to its entrance ----------
    function draw(rows) {
      if (layerOk) {
        try { sdk.Map.removeAllFeaturesFromLayer({ layerName: LAYER }); } catch (e) { /* */ }
      }
      const d = section();
      if ((d && !d.open) || !data.entrances.length) return;
      if (!layerOk) {
        const get = k => ({ feature }) => (feature && feature.properties && feature.properties[k]) || '';
        try {
          sdk.Map.addLayer({
            layerName: LAYER,
            styleContext: { getLabel: get('label'), getColor: get('color') },
            styleRules: [
              { predicate: p => p.kind === 'line', style: { strokeColor: '${getColor}', strokeWidth: 2, strokeOpacity: 0.8, strokeDashstyle: 'dash' } },
              { predicate: p => p.kind === 'door', style: { pointRadius: 7, fillColor: '${getColor}', fillOpacity: 1, strokeColor: '#fff', strokeWidth: 2, label: '${getLabel}', labelYOffset: 16, fontColor: '${getColor}', fontSize: '12px', fontWeight: 'bold', labelOutlineColor: '#fff', labelOutlineWidth: 3 } },
            ],
          });
          layerOk = true;
        } catch (e) { console.warn(`${SCRIPT_NAME}: map layer unavailable`, e); return; }
      }
      const color = e => COLORS[data.entrances.indexOf(e) % COLORS.length];
      const f = [];
      for (const r of rows) {
        if (r.venue && r.entrance) f.push({ id: `mm${f.length}`, type: 'Feature', geometry: { type: 'LineString', coordinates: [r.at, r.entrance.at] }, properties: { kind: 'line', color: color(r.entrance) } });
      }
      for (const e of data.entrances) f.push({ id: `mm${f.length}`, type: 'Feature', geometry: { type: 'Point', coordinates: e.at }, properties: { kind: 'door', label: e.name, color: color(e) } });
      try { sdk.Map.addFeaturesToLayer({ layerName: LAYER, features: f }); } catch (e) { console.warn(`${SCRIPT_NAME}: could not draw`, e); }
      // Let clicks through to WME's own places underneath.
      setTimeout(() => {
        try {
          const n = sdk.Map.getFeatureDomElement({ layerName: LAYER, featureId: f[0].id });
          const div = n && n.closest('.olLayerDiv');
          for (const x of [n, n && n.ownerSVGElement, div]) if (x && x.style) x.style.pointerEvents = 'none';
        } catch (e) { /* */ }
      }, 0);
    }

    // ---------- tab ----------
    function render() {
      const m = data.mall;
      if (document.activeElement !== ui.mallName) ui.mallName.value = m.name;
      ui.mallAddr.textContent = m.address ? `Address for every store: ${m.address}` : 'No address yet: stores will be added without one.';
      ui.ents.replaceChildren(...data.entrances.map((e, i) => el('div', { style: 'display:flex;gap:4px;align-items:center;margin:2px 0' },
        el('span', { style: `width:10px;height:10px;border-radius:50%;background:${COLORS[i % COLORS.length]}` }),
        el('span', { style: 'flex:1' }, e.name),
        btn('✕', () => { data.entrances.splice(i, 1); save(); render(); }, `Remove ${e.name} from this list`))));

      const rows = survey();
      const onMap = rows.filter(r => r.venue).length;
      ui.count.textContent = data.stores.length ? `${data.stores.length} stores: ${onMap} on the map, ${data.stores.length - onMap} to place.` : 'No stores yet.';
      ui.rows.replaceChildren(...rows.map(({ s, venue, entrance }) => {
        const cat = resolveCategory(s);
        const catSel = el('select', { style: `flex:1;min-width:0;font-size:11px${cat ? '' : ';border:1px solid #d93025'}`, title: 'Category', onchange: ev => { s.category = ev.target.value; save(); render(); } },
          el('option', { value: '' }, 'Pick a category…'), ...cats.map(c => el('option', { value: c.id }, c.label)));
        catSel.value = cat;
        const known = !s.entrance || Engine.findEntrance(s.entrance, data.entrances);
        const entSel = el('select', { style: 'flex:1;min-width:0;font-size:11px', title: 'Entrance', onchange: ev => { s.entrance = ev.target.value; save(); render(); } },
          el('option', { value: '' }, `Closest entrance${!s.entrance && entrance ? ` (${entrance.name})` : ''}`),
          ...data.entrances.map(e => el('option', { value: e.name }, e.name)),
          known ? null : el('option', { value: s.entrance }, `${s.entrance} (not marked yet)`));
        entSel.value = known && s.entrance ? known.name : s.entrance;
        const acts = venue
          ? el('label', { style: 'font-size:11px;white-space:nowrap', title: `On the map as "${venue.name}"` }, el('input', { type: 'checkbox', checked: !!s.addAnyway, onchange: ev => { s.addAnyway = ev.target.checked; save(); } }), ' Add anyway')
          : btn('Place', () => place([s]), `Place only ${s.name}`);
        return el('div', { className: 'mm-row', style: 'border-top:1px solid #ddd;padding:4px 0' },
          el('div', { style: 'display:flex;gap:4px;align-items:center' },
            el('b', { style: 'flex:1;min-width:0;overflow-wrap:anywhere' }, `${venue ? '✓ ' : ''}${s.name}`, s.unit ? el('small', { style: 'font-weight:normal;color:#666' }, ` ${s.unit}`) : null),
            acts, btn('✕', () => { data.stores.splice(data.stores.indexOf(s), 1); save(); render(); }, `Remove ${s.name} from this list (not from the map)`)),
          venue ? null : el('div', { style: 'display:flex;gap:4px;margin-top:2px' }, catSel, entSel));
      }));
      draw(rows);
    }

    async function buildTab() {
      const { tabLabel, tabPane } = await sdk.Sidebar.registerScriptTab();
      tabLabel.textContent = 'Mall';
      tabLabel.title = SCRIPT_NAME;
      loadCategories();
      const h = t => el('div', { style: 'font-weight:bold;margin:10px 0 4px' }, t);
      ui = {
        status: el('div', { style: 'margin:8px 0;font-style:italic' }), log: el('div', { style: 'font-size:11px;max-height:140px;overflow:auto' }),
        mallName: el('input', { type: 'text', placeholder: 'Mall name', style: 'width:100%', onchange: ev => { data.mall.name = ev.target.value.trim(); save(); render(); } }),
        mallAddr: el('div', { style: 'font-size:11px;color:#666' }),
        entName: el('input', { type: 'text', placeholder: 'e.g. North entrance', style: 'flex:1;min-width:0' }),
        ents: el('div', {}), count: el('div', { style: 'font-size:12px' }), rows: el('div', {}),
        paste: el('textarea', { rows: 4, style: 'width:100%;font-size:11px', placeholder: 'Store, Category, Entrance, Unit, Phone, Website, Lat, Lon\nOnly the store name is needed. One per line, or paste from a spreadsheet.' }),
        stop: btn('Stop', () => { stop('Stopped. If the map still waits for a click, press Esc.'); render(); }), skip: btn('Skip this one', () => {}),
      };
      ui.stop.style.display = ui.skip.style.display = 'none';
      const lock = el('select', { onchange: ev => { data.lock = ev.target.value; save(); } }, el('option', { value: '' }, 'WME default'),
        ...Array.from({ length: userRank() + 1 }, (_, i) => el('option', { value: String(i) }, `L${i + 1}`)));
      lock.value = data.lock;
      if (lock.selectedIndex < 0) { data.lock = ''; lock.value = ''; }
      const cap = el('input', { type: 'number', min: 10, max: 100, value: data.cap, style: 'width:55px', onchange: ev => { data.cap = Math.max(10, Math.min(100, Math.round(Number(ev.target.value)) || 80)); ev.target.value = data.cap; save(); } });
      const go = btn('Place stores', () => place(data.stores));
      go.className = 'waze-btn waze-btn-small waze-btn-blue';
      let sure = 0;
      const clear = btn('Clear everything', () => {
        if (Date.now() - sure > 4000) { sure = Date.now(); return setStatus('Click Clear everything again to empty this list. Places on the map stay.', true); }
        sure = 0; const keep = { suffix: data.suffix, lock: data.lock, cap: data.cap };
        stop(); data = Object.assign(EMPTY(), keep); save(); ui.log.textContent = ''; setStatus('List cleared.'); render();
      });
      tabPane.append(el('div', { style: 'padding:8px;font-size:13px' },
        el('h4', { style: 'margin:0 0 6px' }, `${SCRIPT_NAME} `, el('small', {}, `v${VERSION}`)),
        el('div', {}, 'Adds a mall\'s stores as places, each with an entry point at its entrance. You check and save.'),
        h('1. Mall'), ui.mallName, btn('Use selected place', useSelected, 'Copies the name and address of the place selected on the map'), ui.mallAddr,
        h('2. Entrances'), el('div', { style: 'display:flex;gap:4px' }, ui.entName, btn('Mark on map', addEntrance)), ui.ents,
        btn('Add entrances to the mall\'s place', entrancesToMall, 'Adds them as named entry points. Existing ones are kept'),
        h('3. Stores'), ui.paste, btn('Add to list', loadList), ui.count,
        h('4. Place'), go, ' ', ui.skip, ' ', ui.stop, ui.status, ui.log, ui.rows,
        el('div', { style: 'margin-top:8px' }, btn('Copy entrance list', () => copy(directoryText(), 'Entrance list'), 'Which entrance for which store, as text'), ' ', btn('Copy table', () => copy(tableText(), 'Table'), 'Everything, to paste into a spreadsheet')),
        el('details', { style: 'margin-top:8px' }, el('summary', {}, 'Settings'),
          el('label', { style: 'display:block' }, el('input', { type: 'checkbox', checked: data.suffix, onchange: ev => { data.suffix = ev.target.checked; save(); } }), ' Name stores "Store - Mall"'),
          el('label', { style: 'display:block' }, 'Lock new places at ', lock),
          el('label', { style: 'display:block' }, 'Pause at ', cap, ' unsaved edits'), clear)));
      const d = section();
      if (d) d.addEventListener('toggle', () => draw(survey()));
      // Keep "on the map" right after edits, undo, saves and panning.
      let t = null;
      const later = () => { clearTimeout(t); t = setTimeout(() => { if (!ui.rows.contains(document.activeElement)) render(); else draw(survey()); }, 400); };
      for (const eventName of ['wme-after-edit', 'wme-after-undo', 'wme-save-finished', 'wme-map-data-loaded']) {
        try { sdk.Events.on({ eventName, eventHandler: later }); } catch (e) { /* */ }
      }
      render();
    }

    const start = () => buildTab().catch(e => console.error(`${SCRIPT_NAME}: could not build tab`, e));
    if (sdk.State.isReady && sdk.State.isReady()) start();
    else sdk.Events.once({ eventName: 'wme-ready' }).then(start);
  }

  (function waitForSdk() {
    if (window.SDK_INITIALIZED) window.SDK_INITIALIZED.then(init);
    else setTimeout(waitForSdk, 250);
  })();
})();
});

// ═════════════════════════════════════════════════════════════════════════════════════════════
// TOOL: RPP Lock Harmonizer v0.11.0 (suggested from R3) — verbatim from wme-rpp-lock-harmonizer.user.js (header removed)
// ═════════════════════════════════════════════════════════════════════════════════════════════
LEMONBOX.run("wme-rpp-lock-harmonizer", function (window, unsafeWindow) {

/* How it works (v0.11.0)
 * v0.11.0: entry points. With "Check for RPPs with no entry point" on (default), every scan also
 *   lists RPPs that have no entry point (navigation point marked as an entry). For each one it
 *   looks for the nearest loaded drivable segment named like the RPP's address street (primary
 *   or alternate name) and proposes a point on it, at least 5 m in from either end of that
 *   segment so it does not sit on a junction. With "Add one on the address street" ticked, the
 *   Lock button (and Auto-apply) also adds that entry point (official SDK,
 *   replaceNavigationPoints; existing exit points are kept). Not proposed, listed to fix by hand:
 *   no street in the address, no segment with that name loaded nearby, or the nearest one is
 *   further than the distance limit (default 50 m). Unapproved, ad-locked and no-permission RPPs
 *   are never edited. Each RPP can take two edits (lock + entry point); the edit cap counts both.
 * Settings (remembered between sessions):
 *  - Lock to: the level to apply, default L3 (Canada RPP standard). Only levels up to your own
 *    rank are offered. "L3" below means whichever level you picked.
 *  - Auto-apply (was Auto-lock): skips the button. Screen mode fixes straight after the scan;
 *    area mode fixes each screen while it is there. The log is the same either way.
 * Two scan modes:
 *  - Current screen: checks the RPPs whose point is inside the visible map.
 *  - Area: pick an AM area from the list. WME only fetches managed areas while its Area
 *    Managers layer is on, so the script flicks that layer on for a moment, copies the areas
 *    into its own list, and switches the layer straight back off. If you already had the layer
 *    on, it is left on and untouched.
 *    "Find areas" (and picking Area mode with an empty list) also zooms the map out to the
 *    "AM search zoom" (default 12) so many more areas load at once, then puts the map back. If
 *    nothing new turns up that far out, it steps back in one zoom level at a time. After each
 *    pan, the areas in view are added too (no zoom change).
 *    The list is grouped by editor: one group per area manager, with every area of theirs
 *    under it and, when they have more than one, an "All N areas" choice that scans them all
 *    in one run. Type in the filter box to narrow the list to one editor.
 *    Picking an area zooms the map to show it (untick "Zoom the map to an area when I pick
 *    it" to stop that), or use the "Zoom to" button.
 *    The list keeps every area seen this session; ● marks areas in view, listed first.
 *    (The layer checkbox is not part of the official SDK; if a WME update renames it, turn the
 *    layer on by hand.)
 *    Or click "Draw area" and draw any polygon to scan instead (no layer needed).
 *    The list also offers your own editable area (from your sign-in, no layer needed):
 *    all of it, managed areas only, or driven areas only.
 *    Area scans always run at the "Scan zoom" setting (default 17, the lowest zoom where RPPs
 *    load), zooming in or out as needed, so they use the fewest screens. Change it in the tab if
 *    RPPs turn out to need a closer zoom.
 *    A progress bar shows screens done, % and time left. The time estimate improves as the scan
 *    runs and is remembered for the next scan's size warning.
 *    Runs over 200 screens ask for a second Scan click first, with a time estimate.
 *    The map moves screen by screen across the area, the way Validator scans. Only screens that
 *    touch the area are visited, and only RPPs inside the area outline are counted. The map goes
 *    back to where you started when the scan ends.
 * In both modes: RPPs below L3 are listed. Skipped and reported: unapproved RPPs (pending PUR),
 * ad-locked RPPs, and RPPs you have no edit permission on. RPPs at L3 or higher are never downlocked.
 * Lock: one click sets every listed RPP to L3 (official SDK, updateVenue lockRank). Each RPP is
 * re-checked first. In area mode, any RPP WME has dropped from memory is reloaded by revisiting
 * its screen. Stop cancels a scan, lock run or area search at any point.
 * Edit cap: WME struggles to save very large batches, so locking pauses once WME has the cap's
 * worth of unsaved edits (default and maximum 100, counted with the SDK's getUnsavedChangesCount, so your own
 * manual edits count too). Save (Ctrl+S) and it carries on by itself. Or tick "Save for me at the
 * cap" and the script saves and continues on its own. The cap can be lowered but not raised
 * above 100 per batch.
 * Unless that option is ticked, nothing is saved: review, then save yourself.
 *
 * Lock numbers: WME stores lock as a 0-based rank (0 = L1, 1 = L2, 2 = L3). The log shows L1-L6.
 */

(function () {
  'use strict';

  const SCRIPT_ID = 'wme-rpp-lock-harmonizer';
  const SCRIPT_NAME = 'RPP Lock Harmonizer';
  const VERSION = '0.11.0';
  const DEFAULT_TARGET = 2;       // 0-based: 2 = L3 (Canada RPP standard)
  const SETTINGS_KEY = 'wme-rpp-lock-harmonizer-settings';
  let target = DEFAULT_TARGET;    // 0-based lock to apply; changeable in the tab
  let autoLock = false;
  const DEFAULT_RPP_ZOOM = 17;    // lowest zoom where WME loads RPPs
  let rppZoom = DEFAULT_RPP_ZOOM;
  const DEFAULT_AM_ZOOM = 12;     // "Find areas" zooms out to here to load more managed areas
  let amZoom = DEFAULT_AM_ZOOM;
  let zoomOnPick = true;          // zoom the map to an area when it is picked from the list
  const MIN_ZOOM = 12, MAX_ZOOM = 22;
  let secPerScreen = null;        // measured on the last scan
  const MAX_EDIT_CAP = 100;       // hard ceiling per batch: WME struggles to save more than this
  const DEFAULT_EDIT_CAP = 100;   // pause locking at this many unsaved edits
  let editCap = DEFAULT_EDIT_CAP;
  let autoSave = false;           // save at the cap instead of waiting for the user
  let checkEntry = true;          // list RPPs with no entry point
  let addEntry = false;           // add the missing entry point on the address street
  const DEFAULT_SNAP_M = 50, MAX_SNAP_M = 200;
  let snapMax = DEFAULT_SNAP_M;   // the address street must be this close (m) for a proposal
  const END_MARGIN_M = 5;         // keep proposed entry points this far in from segment ends
  const NON_ROAD = new Set([5, 10, 15, 16, 18, 19]); // trail, boardwalk, ferry, stairway, railroad, runway
  const LOAD_TIMEOUT_MS = 8000;   // max wait for WME to load data after each move
  const AM_LOAD_TIMEOUT_MS = 4000; // shorter wait while searching for managed areas
  const SETTLE_MS = 300;          // short pause after data arrives
  const TILE_OVERLAP = 0.9;       // step 90% of a screen so screens overlap slightly

  function init() {
    const sdk = window.getWmeSdk({ scriptId: SCRIPT_ID, scriptName: SCRIPT_NAME });
    const V = sdk.DataModel.Venues;

    let ui = {};
    let candidates = [];      // venue IDs to fix (lock and/or entry point)
    let plans = {};           // venue ID -> { lock: bool, ep: proposal | null }
    let tileOf = {};          // area mode: venue ID -> tile index it was seen on
    let tiles = [];           // area mode: [{ lon, lat }] screen centres
    let scanZoom = null;      // area mode: zoom used for the scan
    let plainLog = [];
    let scanIsStale = false;
    let autoPanning = false;
    let abort = false;
    let drawnArea = null;     // polygon drawn with "Draw area"
    const DRAWN_ID = '__drawn__';
    const USER_PREFIX = '__user__:'; // list value for "all areas of one editor"
    const EA_IDS = { __ea_all__: null, __ea_managed__: 'managed', __ea_drive__: 'drive' };
    const BIG_RUN = 200;      // screens; bigger runs need a second Scan click
    let confirmKey = null;    // which big run the next Scan click confirms
    const AM_LAYER_CHECKBOX_ID = 'layer-switcher-item_area_managers';
    const areaCache = new Map(); // managed-area id -> { id, userName, geometry }, kept for the session
    let amFetching = false;      // a layer flick or area search is in progress
    let panTimer = null;

    // ---------- small helpers ----------
    const L = rank => `L${rank + 1}`;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const plural = n => (n === 1 ? '' : 's');
    const editorOf = a => a.userName || '(unknown)';

    function fmtDuration(sec) {
      sec = Math.max(0, Math.round(sec));
      if (sec < 60) return `${sec}s`;
      const m = Math.floor(sec / 60), h = Math.floor(m / 60);
      return h ? `${h}h ${m % 60}m` : `${m}m ${String(sec % 60).padStart(2, '0')}s`;
    }

    // Progress bar: done/total, %, elapsed, ETA from the average time per screen so far.
    function progressStart(label, total) {
      ui.progBox.style.display = '';
      ui.progBar.style.width = '0%';
      return { label, total, t0: Date.now(), paused: 0 };
    }
    function progressUpdate(p, done, extra) {
      const pct = p.total ? Math.floor((done / p.total) * 100) : 100;
      const elapsed = (Date.now() - p.t0 - p.paused) / 1000;
      const per = done ? elapsed / done : (secPerScreen || null);
      const eta = per ? per * (p.total - done) : null;
      ui.progBar.style.width = `${pct}%`;
      ui.progText.textContent = `${p.label}: ${done} / ${p.total} screens · ${pct}%`
        + ` · elapsed ${fmtDuration(elapsed)}`
        + (eta !== null && done < p.total ? ` · ~${fmtDuration(eta)} left` : '')
        + (done ? ` · ${per.toFixed(1)}s/screen` : '')
        + (extra ? ` · ${extra}` : '');
    }
    function progressEnd() { ui.progBox.style.display = 'none'; }

    function loadSettings() {
      try {
        const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
        if (Number.isInteger(s.target) && s.target >= 0 && s.target <= 5) target = s.target;
        autoLock = !!s.autoLock;
        if (Number.isInteger(s.rppZoom) && s.rppZoom >= MIN_ZOOM && s.rppZoom <= MAX_ZOOM) rppZoom = s.rppZoom;
        if (Number.isInteger(s.amZoom) && s.amZoom >= MIN_ZOOM && s.amZoom <= MAX_ZOOM) amZoom = s.amZoom;
        if (typeof s.zoomOnPick === 'boolean') zoomOnPick = s.zoomOnPick;
        if (Number.isInteger(s.editCap) && s.editCap >= 1) editCap = Math.min(s.editCap, MAX_EDIT_CAP);
        autoSave = !!s.autoSave;
        if (typeof s.checkEntry === 'boolean') checkEntry = s.checkEntry;
        addEntry = !!s.addEntry;
        if (Number.isFinite(s.snapMax) && s.snapMax >= 5 && s.snapMax <= MAX_SNAP_M) snapMax = s.snapMax;
        if (typeof s.secPerScreen === 'number' && s.secPerScreen > 0 && s.secPerScreen < 120) secPerScreen = s.secPerScreen;
      } catch (e) { /* defaults */ }
    }
    function saveSettings() {
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify({ target, autoLock, rppZoom, amZoom, zoomOnPick, secPerScreen, editCap, autoSave, checkEntry, addEntry, snapMax }));
      } catch (e) { /* */ }
    }

    // Can this snapshot be edited at all / uplocked / given an entry point right now?
    const editable = v => v.approved !== false && !v.isAdLocked && v.canEdit;
    const isLockable = v => v.lockRank < target && editable(v);
    const epFixable = v => checkEntry && addEntry && !v.hasEntry && !!(v.ep && v.ep.point) && editable(v);
    const planOf = v => ({ lock: isLockable(v), ep: epFixable(v) ? v.ep : null });
    const needsFix = v => isLockable(v) || epFixable(v);
    const editsFor = id => { const p = plans[id] || {}; return (p.lock ? 1 : 0) + (p.ep ? 1 : 0) || 1; };

    function userRank() {
      try { const i = sdk.State.getUserInfo(); if (i && typeof i.rank === 'number') return i.rank; } catch (e) { /* */ }
      try { return W.loginManager.user.getRank(); } catch (e) { /* */ }
      try { return W.loginManager.user.attributes.rank; } catch (e) { /* */ }
      return null;
    }

    function ownAreaIds() {
      try { return new Set((sdk.State.getUserInfo().managedAreas || []).map(a => String(a.id))); }
      catch (e) { return new Set(); }
    }

    function addressOf(id) {
      try {
        const a = V.getAddress({ venueId: id });
        if (!a) return '(no address)';
        const street = [a.houseNumber || '', (a.street && a.street.name) || ''].filter(Boolean).join(' ');
        const line = [street, (a.city && a.city.name) || ''].filter(Boolean).join(', ');
        return line || '(no address)';
      } catch (e) { return '(address unavailable)'; }
    }

    function pointOf(v) {
      const g = v.geometry;
      if (!g) return null;
      if (g.type === 'Point') return g.coordinates;
      if (g.type === 'Polygon' && g.coordinates && g.coordinates[0]) return g.coordinates[0][0];
      return null;
    }

    const inBox = (p, b) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];

    // Ray casting, [lon, lat].
    function inRing(p, ring) {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }
    const inPolygon = (p, poly) => inRing(p, poly.coordinates[0]) && !poly.coordinates.slice(1).some(h => inRing(p, h));

    function segsCross(a, b, c, d) {
      const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
      return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
    }

    // Does a screen-sized box touch the polygon?
    function boxTouchesPolygon(b, poly) {
      const corners = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
      if (inPolygon([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], poly)) return true;
      if (corners.some(c => inPolygon(c, poly))) return true;
      const ring = poly.coordinates[0];
      for (let i = 0; i < ring.length - 1; i++) {
        const a = ring[i], c = ring[i + 1];
        if (inBox(a, b) || inBox(c, b)) return true;
        for (let k = 0; k < 4; k++) if (segsCross(a, c, corners[k], corners[(k + 1) % 4])) return true;
      }
      return false;
    }

    function canEdit(id) { try { return V.hasPermissions({ venueId: id }); } catch (e) { return false; } }

    // ---------- entry points ----------
    const hasEntry = v => (v.navigationPoints || []).some(n => n && n.isEntry);
    const normName = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();

    function addressStreet(id) {
      try { const a = V.getAddress({ venueId: id }); return (a && a.street && a.street.name) || ''; }
      catch (e) { return ''; }
    }

    // Loaded drivable segments with their street names (primary + alternates), for snapping.
    // Built at most once per screen (see lazy()).
    function segmentIndex() {
      let segs = [];
      try { segs = sdk.DataModel.Segments.getAll(); } catch (e) { return []; }
      const names = new Map();
      const nameOf = sid => {
        if (!names.has(sid)) {
          let n = '';
          try { const st = sdk.DataModel.Streets.getById({ streetId: sid }); n = normName(st && st.name); } catch (e) { /* */ }
          names.set(sid, n);
        }
        return names.get(sid);
      };
      return segs
        .filter(s => s.geometry && s.geometry.coordinates && s.isDrivable !== false && !NON_ROAD.has(s.roadType))
        .map(s => ({
          id: s.id,
          coords: s.geometry.coordinates,
          names: new Set([s.primaryStreetId, ...(s.alternateStreetIds || [])]
            .filter(x => x !== null && x !== undefined).map(nameOf).filter(Boolean)),
        }));
    }
    const lazy = f => { let c = null; return () => c || (c = f()); };

    // Local metres around point p (fine over the few hundred metres used here).
    const kxAt = p => 111320 * Math.cos((p[1] * Math.PI) / 180);
    const toXY = (p, q) => [(q[0] - p[0]) * kxAt(p), (q[1] - p[1]) * 110540];
    const fromXY = (p, xy) => [p[0] + xy[0] / kxAt(p), p[1] + xy[1] / 110540];

    // Closest point of a line to p: distance, how far along the line it is, and the line in metres.
    function nearestOnLine(p, coords) {
      const pts = coords.map(c => toXY(p, c));
      let best = null, run = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy, len = Math.sqrt(len2);
        const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
        const d = Math.hypot(ax + t * dx, ay + t * dy);
        if (!best || d < best.dist) best = { dist: d, along: run + t * len };
        run += len;
      }
      return best ? { ...best, total: run, pts } : null;
    }
    function xyAlong(pts, s) {
      let run = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        if (run + len >= s && len > 0) {
          const t = (s - run) / len;
          return [pts[i][0] + t * (pts[i + 1][0] - pts[i][0]), pts[i][1] + t * (pts[i + 1][1] - pts[i][1])];
        }
        run += len;
      }
      return pts[pts.length - 1];
    }

    // Where the missing entry point would go: on the nearest loaded segment named like the
    // address street, kept END_MARGIN_M in from the segment's ends (so it does not land on a
    // junction, where the cross street is just as close). Returns { point, dist, street, segId }
    // or { issue } when it should be placed by hand.
    function proposeEntry(id, p, segIdx) {
      const street = addressStreet(id);
      if (!street) return { issue: 'no street in the address' };
      const want = normName(street);
      let best = null;
      for (const s of segIdx) {
        if (!s.names.has(want)) continue;
        const n = nearestOnLine(p, s.coords);
        if (n && (!best || n.dist < best.n.dist)) best = { s, n };
      }
      if (!best) return { issue: `no ${street} segment loaded nearby`, street };
      if (best.n.dist > snapMax) return { issue: `nearest ${street} segment is ${Math.round(best.n.dist)} m away (limit ${snapMax} m)`, street };
      const { total, pts } = best.n;
      const along = total > 2 * END_MARGIN_M
        ? Math.min(Math.max(best.n.along, END_MARGIN_M), total - END_MARGIN_M)
        : total / 2;
      return { point: fromXY(p, xyAlong(pts, along)), dist: best.n.dist, street, segId: best.s.id };
    }

    // Move the map and wait until WME has fetched the data for the new view (or time out).
    async function panTo(lon, lat, zoomLevel, timeoutMs = LOAD_TIMEOUT_MS) {
      const loaded = sdk.Events.once({ eventName: 'wme-map-data-loaded' }).then(() => 'loaded');
      sdk.Map.setMapCenter({ lonLat: { lon, lat }, zoomLevel });
      const result = await Promise.race([loaded, sleep(timeoutMs).then(() => 'timeout')]);
      await sleep(SETTLE_MS);
      return result;
    }

    // ---------- log ----------
    function clearLog() { ui.log.innerHTML = ''; plainLog = []; }
    function setStatus(t) { ui.status.textContent = t; }

    function logLine(text, opts = {}) {
      plainLog.push(text);
      const div = document.createElement('div');
      if (opts.bold) div.style.fontWeight = 'bold';
      if (opts.color) div.style.color = opts.color;
      div.textContent = text;
      ui.log.appendChild(div);
    }

    function logRpp(id, text, color) {
      plainLog.push(`  ${id}  ${text}`);
      const div = document.createElement('div');
      if (color) div.style.color = color;
      const a = document.createElement('a');
      a.href = '#';
      a.textContent = id;
      a.title = 'Select this RPP on the map';
      a.style.marginRight = '6px';
      a.addEventListener('click', e => {
        e.preventDefault();
        try { sdk.Editing.setSelection({ selection: { ids: [id], objectType: 'venue' } }); }
        catch (err) { setStatus(`Could not select ${id} — it may not be loaded. Pan to it first.`); }
      });
      div.append('  ', a, text);
      ui.log.appendChild(div);
    }

    // ---------- shared classification ----------
    // rpps: array of { id, lockRank, approved, isAdLocked }
    function classifyAndReport(rpps, headline) {
      const under = [], atOrAbove = [], unapproved = [], adLocked = [], noPerm = [];
      for (const v of rpps) {
        if (v.lockRank >= target) atOrAbove.push(v);
        else if (v.approved === false) unapproved.push(v);
        else if (v.isAdLocked) adLocked.push(v);
        else if (!v.canEdit) noPerm.push(v);
        else under.push(v);
      }

      // Entry points: missing ones split into "can be added here" and "fix by hand".
      const noEntry = checkEntry ? rpps.filter(v => !v.hasEntry) : [];
      const epAuto = noEntry.filter(v => v.ep && v.ep.point && editable(v));
      const epAutoIds = new Set(epAuto.map(v => v.id));
      const epManual = noEntry.filter(v => !epAutoIds.has(v.id));
      const epWhy = v => (!editable(v)
        ? (v.approved === false ? 'pending approval (PUR)' : v.isAdLocked ? 'ad-locked' : 'no edit permission')
        : (v.ep && v.ep.issue) || 'no position for the RPP');

      logLine(headline, { bold: true });
      logLine(`RPPs found: ${rpps.length}`);
      if (checkEntry) {
        logLine(`No entry point: ${noEntry.length}`
          + (noEntry.length ? ` (on the address street within ${snapMax} m: ${epAuto.length}, fix by hand: ${epManual.length})` : ''));
      }
      logLine(`Already ${L(target)} or higher (left alone): ${atOrAbove.length}`);
      logLine(`Under ${L(target)} and lockable: ${under.length}`);
      const byRank = {};
      under.forEach(v => { byRank[v.lockRank] = (byRank[v.lockRank] || 0) + 1; });
      Object.keys(byRank).sort().forEach(r => logLine(`  currently ${L(+r)}: ${byRank[r]}`));

      if (under.length) {
        logLine('');
        logLine(autoLock ? 'Below the lock level (auto-locked — see result below):' : 'To be uplocked:', { bold: true });
        under.forEach(v => logRpp(v.id, `${L(v.lockRank)}  ${v.address}`));
      }
      for (const [label, list] of [
        ['Skipped — pending approval (PUR), approve first', unapproved],
        ['Skipped — ad-locked', adLocked],
        ['Skipped — no edit permission (outside your editable area, or locked above you)', noPerm],
      ]) {
        if (!list.length) continue;
        logLine('');
        logLine(`${label}: ${list.length}`, { bold: true, color: '#b36b00' });
        list.forEach(v => logRpp(v.id, `${L(v.lockRank)}  ${v.address}`, '#b36b00'));
      }

      if (epAuto.length) {
        logLine('');
        logLine(addEntry
          ? (autoLock ? 'No entry point — added on the address street (see result below):' : 'No entry point — will be added on the address street:')
          : 'No entry point — could go on the address street (tick "Add one on the address street" to add):', { bold: true });
        epAuto.forEach(v => logRpp(v.id, `→ ${v.ep.street}, ${Math.round(v.ep.dist)} m  ${v.address}`));
      }
      if (epManual.length) {
        logLine('');
        logLine(`No entry point — fix by hand: ${epManual.length}`, { bold: true, color: '#b36b00' });
        epManual.forEach(v => logRpp(v.id, `${epWhy(v)}  ${v.address}`, '#b36b00'));
      }

      plans = {};
      for (const v of rpps) if (needsFix(v)) plans[v.id] = planOf(v);
      candidates = Object.keys(plans);
      if (autoLock) return;
      if (candidates.length) {
        ui.lock.disabled = false;
        ui.lock.textContent = fixLabel();
        setStatus('Review the list, then click the button below the settings.');
      } else {
        setStatus(!rpps.length ? 'No RPPs found.' : noEntry.length ? 'Nothing to change automatically; see the list to fix by hand.' : 'Nothing to change.');
      }
    }

    // Button text for what the next run will do.
    function fixLabel() {
      const nLock = candidates.filter(id => plans[id] && plans[id].lock).length;
      const nEp = candidates.filter(id => plans[id] && plans[id].ep).length;
      if (nLock && nEp) return `Fix ${candidates.length} RPP${plural(candidates.length)} (lock to ${L(target)}: ${nLock}, entry points: ${nEp})`;
      if (nEp) return `Add ${nEp} entry point${plural(nEp)}`;
      return `Lock ${nLock} RPP${plural(nLock)} to ${L(target)}`;
    }

    // segIdx: a function giving the segment index for the screen the RPP is on (built lazily).
    function snapshot(v, segIdx) {
      const s = {
        id: v.id, lockRank: v.lockRank, approved: v.approved, isAdLocked: v.isAdLocked,
        canEdit: canEdit(v.id), address: addressOf(v.id), hasEntry: hasEntry(v), ep: null,
      };
      if (checkEntry && !s.hasEntry) {
        const p = pointOf(v);
        s.ep = p ? proposeEntry(v.id, p, segIdx()) : { issue: 'no position for the RPP' };
      }
      return s;
    }

    function resetForScan() {
      clearLog();
      candidates = []; plans = {}; tileOf = {}; tiles = []; scanZoom = null;
      ui.lock.disabled = true;
      ui.lock.textContent = `Lock to ${L(target)}`;
      scanIsStale = false;
      abort = false;
    }

    function rankOk() {
      const rank = userRank();
      if (rank !== null && rank < target) {
        setStatus(`Your rank is ${L(rank)}. You need ${L(target)} or higher to lock RPPs to ${L(target)}.`);
        return false;
      }
      return true;
    }

    function busy(on) {
      autoPanning = on;
      ui.scan.disabled = on;
      ui.lock.disabled = on || !candidates.length;
      ui.stop.style.display = on ? '' : 'none';
      ui.modeScreen.disabled = on; ui.modeArea.disabled = on;
      ui.areaSel.disabled = on; ui.refresh.disabled = on; ui.draw.disabled = on; ui.show.disabled = on;
      ui.areaFilter.disabled = on; ui.zoomPick.disabled = on; ui.amZoom.disabled = on;
      ui.target.disabled = on; ui.auto.disabled = on; ui.zoom.disabled = on;
      ui.cap.disabled = on; ui.autoSaveBox.disabled = on;
      ui.epCheck.disabled = on; ui.epAdd.disabled = on || !checkEntry; ui.snap.disabled = on || !checkEntry;
    }

    // ---------- screen scan ----------
    async function scanScreen() {
      resetForScan();
      if (!rankOk()) return;
      const ext = sdk.Map.getMapExtent();
      const segIdx = lazy(segmentIndex);
      const rpps = V.getAll().filter(v => v.isResidential && (p => p && inBox(p, ext))(pointOf(v))).map(v => snapshot(v, segIdx));
      if (!rpps.length) {
        logLine('No RPPs on screen.');
        const z = sdk.Map.getZoomLevel();
        if (z < rppZoom) logLine(`You are at zoom ${z}; RPPs only load from zoom ${rppZoom}. Zoom in and scan again.`, { color: '#b36b00' });
        setStatus('No RPPs found. RPPs only load when you are zoomed in fairly close — zoom in and scan again.');
        return;
      }
      classifyAndReport(rpps, `Screen scan — ${new Date().toLocaleString()}`);
      const z = sdk.Map.getZoomLevel();
      if (z < rppZoom) logLine(`Note: you are at zoom ${z}; RPPs load from zoom ${rppZoom}, so some may be missing.`, { color: '#b36b00' });
      if (autoLock) await lockAll();
    }

    // ---------- area scan ----------
    function editableAreas(type) {
      try {
        return (sdk.State.getUserInfo().editableAreas || [])
          .filter(a => a.geometry && a.geometry.type === 'Polygon' && (!type || a.type === type));
      } catch (e) { return []; }
    }

    // Returns { label, polygons: [GeoJSON Polygon] } for the current choice, or null.
    function selectedArea() {
      const id = ui.areaSel.value;
      if (!id) return null;
      if (id === DRAWN_ID) return drawnArea && { label: 'Drawn area', polygons: [drawnArea.geometry] };
      if (id in EA_IDS) {
        const list = editableAreas(EA_IDS[id]);
        const what = { __ea_all__: 'all', __ea_managed__: 'managed only', __ea_drive__: 'driven only' }[id];
        return list.length ? { label: `My editable area (${what}, ${list.length} polygon${plural(list.length)})`, polygons: list.map(a => a.geometry) } : null;
      }
      if (id.startsWith(USER_PREFIX)) {
        const name = id.slice(USER_PREFIX.length);
        const list = [...areaCache.values()].filter(a => editorOf(a) === name);
        return list.length ? { label: `${name} — all ${list.length} area${plural(list.length)}`, polygons: list.map(a => a.geometry) } : null;
      }
      let a = areaCache.get(String(id));
      if (!a) { try { a = sdk.DataModel.ManagedAreas.getById({ managedAreaId: id }); } catch (e) { a = null; } }
      return a && { label: `${editorOf(a)} (area #${a.id})`, polygons: [a.geometry] };
    }

    const inArea = (p, area) => area.polygons.some(poly => inPolygon(p, poly));

    // Zoom the map so the whole area is on screen (as far as the furthest zoom allows).
    // Screen size per zoom is worked out from the current screen: each zoom step halves it.
    function zoomToArea(area) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const poly of area.polygons) {
        for (const [x, y] of poly.coordinates[0]) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
      }
      if (!Number.isFinite(x0)) return null;
      const ext = sdk.Map.getMapExtent(), z = sdk.Map.getZoomLevel();
      const fit = Math.min((ext[2] - ext[0]) / Math.max(x1 - x0, 1e-9), (ext[3] - ext[1]) / Math.max(y1 - y0, 1e-9)) * 0.9;
      const want = z + Math.floor(Math.log2(fit));
      const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, want));
      sdk.Map.setMapCenter({ lonLat: { lon: (x0 + x1) / 2, lat: (y0 + y1) / 2 }, zoomLevel: zoom });
      return { zoom, fits: want >= MIN_ZOOM };
    }

    function showSelected() {
      const a = selectedArea();
      if (!a) return setStatus('Pick an area first.');
      const r = zoomToArea(a);
      if (r) setStatus(`Showing ${a.label} at zoom ${r.zoom}${r.fits ? '' : ' (too big to fit on one screen)'}. Click Scan area when ready.`);
    }

    // Screens are laid on one fixed grid (cell = 90% of the current screen), so screens shared
    // by several polygons are visited once. Order: top row first, snaking left/right.
    // Screen size at the scan zoom is worked out from the current screen: each zoom step halves it.
    function planTiles(area, zoom) {
      const ext = sdk.Map.getMapExtent();
      const k = Math.pow(2, sdk.Map.getZoomLevel() - zoom);
      const sw = (ext[2] - ext[0]) * k, sh = (ext[3] - ext[1]) * k;
      const w = sw * TILE_OVERLAP, h = sh * TILE_OVERLAP;
      const halfW = sw / 2, halfH = sh / 2;
      const cells = new Map();
      for (const poly of area.polygons) {
        const ring = poly.coordinates[0];
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const [x, y] of ring) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
        for (let c = Math.floor(x0 / w); c <= Math.floor(x1 / w); c++) {
          for (let r = Math.floor(y0 / h); r <= Math.floor(y1 / h); r++) {
            const key = `${c},${r}`;
            if (cells.has(key)) continue;
            const lon = (c + 0.5) * w, lat = (r + 0.5) * h;
            if (boxTouchesPolygon([lon - halfW, lat - halfH, lon + halfW, lat + halfH], poly)) cells.set(key, { c, r, lon, lat });
          }
        }
      }
      return [...cells.values()]
        .sort((a, b) => (b.r - a.r) || ((b.r % 2 ? -1 : 1) * (a.c - b.c)))
        .map(({ lon, lat }) => ({ lon, lat }));
    }

    async function scanArea() {
      resetForScan();
      if (!rankOk()) return;
      const area = selectedArea();
      if (!area) return setStatus('Pick an area first (if the list is empty, click Find areas, or Draw area).');

      const startCenter = sdk.Map.getMapCenter();
      const startZoom = sdk.Map.getZoomLevel();
      const planned = planTiles(area, rppZoom);

      // Big runs: show the size first and wait for a second Scan click.
      const key = `${ui.areaSel.value}|${rppZoom}|${planned.length}`;
      if (planned.length > BIG_RUN && confirmKey !== key) {
        confirmKey = key;
        const est = secPerScreen
          ? `about ${fmtDuration(planned.length * secPerScreen)}, based on your last scan's ${secPerScreen.toFixed(1)}s per screen`
          : `roughly ${fmtDuration(planned.length * 1)}–${fmtDuration(planned.length * 3)}`;
        setStatus(`This scan visits ${planned.length} screens at zoom ${rppZoom} (${est}). Click Scan again to start, or pick a smaller area.`);
        return;
      }
      confirmKey = null;
      scanZoom = rppZoom;
      tiles = planned;

      logLine(`Area scan — ${area.label} — ${new Date().toLocaleString()}`, { bold: true });
      logLine(`Scan zoom: ${scanZoom}${startZoom !== scanZoom ? ` (you were at ${startZoom}; the map goes back afterwards)` : ''}. Screens to visit: ${tiles.length}.`);

      const found = new Map();
      const autoResults = newResults();
      let timeouts = 0, visitedCount = 0;
      const prog = progressStart('Scanning', tiles.length);
      const counts = () => `${found.size} RPPs found${autoLock ? `, ${autoResults.done.length} uplocked` : ''}`
        + (autoLock && addEntry ? `, ${autoResults.ep.length} entry points added` : '');
      busy(true);
      setStatus('Scanning… click Stop to cancel.');
      try {
        for (let i = 0; i < tiles.length; i++) {
          if (abort) { logLine(`Stopped by you after ${i} of ${tiles.length} screens. Results below are partial.`, { color: '#b36b00' }); break; }
          progressUpdate(prog, i, counts());
          const res = await panTo(tiles[i].lon, tiles[i].lat, scanZoom);
          visitedCount = i + 1;
          if (res === 'timeout') timeouts++;
          const segIdx = lazy(segmentIndex);
          for (const v of V.getAll()) {
            if (!v.isResidential || found.has(v.id)) continue;
            const p = pointOf(v);
            if (!p || !inArea(p, area)) continue;
            const snap = snapshot(v, segIdx);
            found.set(v.id, snap);
            tileOf[v.id] = i;
            if (autoLock && needsFix(snap)) {
              plans[v.id] = planOf(snap);
              if (!(await waitForRoom(prog, editsFor(v.id)))) break;
              fixOne(v.id, autoResults);
            }
          }
        }
        progressUpdate(prog, visitedCount, counts());
      } finally {
        const took = (Date.now() - prog.t0 - prog.paused) / 1000;
        if (visitedCount >= 5) { secPerScreen = took / visitedCount; saveSettings(); }
        await panTo(startCenter.lon, startCenter.lat, startZoom);
        progressEnd();
        busy(false);
        logLine(`Visited ${visitedCount} screen(s) in ${fmtDuration(took)}${visitedCount ? ` (${(took / visitedCount).toFixed(1)}s per screen)` : ''}.`);
      }

      if (timeouts) logLine(`Note: ${timeouts} screen(s) took longer than ${LOAD_TIMEOUT_MS / 1000}s to load; RPPs there may be missing. Scan again to double-check.`, { color: '#b36b00' });
      if (!found.size) {
        logLine('No RPPs found in this area.');
        setStatus('No RPPs found. If you expected some, zoom in further (RPPs need a close zoom) and scan again.');
        return;
      }
      logLine('');
      classifyAndReport([...found.values()], 'Results');
      if (autoLock) {
        candidates = [];
        logLine('');
        logLine('Auto-apply result', { bold: true });
        reportLockResults(autoResults);
      }
    }

    // ---------- edit cap ----------
    function unsavedCount() {
      try { return sdk.Editing.getUnsavedChangesCount(); } catch (e) { return 0; }
    }
    // Room for `need` more edits (an RPP can take two: lock + entry point)?
    const capRoom = (need = 1) => unsavedCount() + Math.min(need, editCap) <= editCap;

    // Before each RPP: if WME is at the cap, save (if allowed) or wait for the user to save.
    // Returns false if the user pressed Stop while waiting.
    async function waitForRoom(prog, need = 1) {
      const capRoom1 = () => capRoom(need);
      if (capRoom1()) return true;
      const t0 = Date.now();
      let firstNotice = true;
      if (autoSave) {
        setStatus(`Edit cap reached (${unsavedCount()} unsaved edits). Saving…`);
        try {
          await sdk.Editing.save();
          await sleep(1500); // let WME settle after the save
        } catch (e) {
          logLine(`Automatic save failed (${e.message || e}). Waiting for you to save.`, { color: '#c62828' });
        }
      }
      while (!capRoom1() && !abort) {
        if (firstNotice) {
          logLine(`Paused at the edit cap (${unsavedCount()} unsaved edits). Waiting for a save…`, { color: '#b36b00' });
          firstNotice = false;
        }
        setStatus(`Paused: ${unsavedCount()} unsaved edits (cap ${editCap}). Save now (Ctrl+S) — it carries on by itself. Or click Stop.`);
        await sleep(1000);
      }
      if (prog) prog.paused += Date.now() - t0;
      if (!abort) {
        if (!firstNotice || autoSave) logLine(`Saved — continuing (${unsavedCount()} unsaved edits).`, { color: '#1a7f37' });
        setStatus(prog ? `${prog.label}… click Stop to cancel.` : 'Working…');
      }
      return !abort;
    }

    // ---------- lock ----------
    // Apply this RPP's plan (uplock and/or add the entry point). Returns false if not loaded.
    function fixOne(id, results) {
      const v = V.getById({ venueId: id });
      if (!v) return false; // not loaded
      const plan = plans[id] || { lock: true, ep: null };
      if (plan.lock) {
        if (v.lockRank >= target) results.changed.push([id, `already ${L(v.lockRank)}`]);
        else {
          const from = v.lockRank;
          try {
            V.updateVenue({ venueId: id, lockRank: target });
            const after = V.getById({ venueId: id });
            if (after && after.lockRank === target) results.done.push([id, from]);
            else results.failed.push([id, `lock reads ${after ? L(after.lockRank) : '?'} after update`]);
          } catch (e) {
            results.failed.push([id, `lock: ${e.message || String(e)}`]);
          }
        }
      }
      if (plan.ep) {
        const cur = V.getById({ venueId: id }) || v;
        if (hasEntry(cur)) results.changed.push([id, 'has an entry point now']);
        else {
          const existing = cur.navigationPoints || [];
          try {
            V.replaceNavigationPoints({
              venueId: id,
              navigationPoints: [...existing, {
                point: { type: 'Point', coordinates: plan.ep.point },
                isEntry: true, isExit: true, isPrimary: !existing.some(n => n && n.isPrimary),
              }],
            });
            const after = V.getById({ venueId: id });
            if (after && hasEntry(after)) results.ep.push([id, plan.ep]);
            else results.failed.push([id, 'entry point missing after update']);
          } catch (e) {
            results.failed.push([id, `entry point: ${e.message || String(e)}`]);
          }
        }
      }
      return true;
    }

    const newResults = () => ({ done: [], ep: [], changed: [], failed: [], missing: [] });

    async function lockAll() {
      if (!candidates.length) return;
      abort = false;
      const results = newResults();
      logLine('');
      logLine(`Run — ${new Date().toLocaleString()}`, { bold: true });
      if (scanIsStale) logLine('Note: the map moved after the scan. Only the scanned RPPs are being changed.', { color: '#b36b00' });

      const todo = candidates.slice();
      candidates = []; // so busy() keeps the Lock button disabled during the run
      busy(true);
      setStatus('Working… click Stop to cancel.');
      try {
        // 1. Fix everything WME still has loaded (pausing at the edit cap).
        const pending = [];
        for (let i = 0; i < todo.length; i++) {
          if (abort || !(await waitForRoom(null, editsFor(todo[i])))) { results.missing.push(...todo.slice(i)); break; }
          if (!fixOne(todo[i], results)) pending.push(todo[i]);
        }

        // 2. Area mode: revisit the screens of any RPPs WME has dropped (e.g. after a save).
        if (pending.length && tiles.length && !abort) {
          const byTile = {};
          pending.forEach(id => { (byTile[tileOf[id]] = byTile[tileOf[id]] || []).push(id); });
          const tileIdx = Object.keys(byTile).map(Number).sort((a, b) => a - b);
          const startCenter = sdk.Map.getMapCenter(), startZoom = sdk.Map.getZoomLevel();
          const prog = progressStart('Working (reloading screens)', tileIdx.length);
          setStatus('Reloading the screens of RPPs WME has dropped, to fix them…');
          try {
            outer:
            for (let k = 0; k < tileIdx.length; k++) {
              if (abort) { tileIdx.slice(k).forEach(t => results.missing.push(...byTile[t])); break; }
              progressUpdate(prog, k, `${results.done.length} uplocked, ${results.ep.length} entry points`);
              const t = tiles[tileIdx[k]];
              await panTo(t.lon, t.lat, scanZoom);
              const ids = byTile[tileIdx[k]];
              for (let j = 0; j < ids.length; j++) {
                if (!(await waitForRoom(prog, editsFor(ids[j])))) {
                  results.missing.push(...ids.slice(j));
                  tileIdx.slice(k + 1).forEach(t2 => results.missing.push(...byTile[t2]));
                  break outer;
                }
                if (!fixOne(ids[j], results)) results.missing.push(ids[j]);
              }
            }
          } finally {
            await panTo(startCenter.lon, startCenter.lat, startZoom);
            progressEnd();
          }
        } else {
          results.missing.push(...pending);
        }
      } finally {
        busy(false);
      }

      reportLockResults(results);
    }

    function reportLockResults(results) {
      if (results.done.length) {
        logLine(`Uplocked to ${L(target)}: ${results.done.length}`, { bold: true, color: '#1a7f37' });
        results.done.forEach(([id, from]) => logRpp(id, `${L(from)} -> ${L(target)}  ${addressOf(id)}`, '#1a7f37'));
      }
      if (results.ep.length) {
        logLine(`Entry points added: ${results.ep.length}`, { bold: true, color: '#1a7f37' });
        results.ep.forEach(([id, ep]) => logRpp(id, `on ${ep.street}, ${Math.round(ep.dist)} m from the pin  ${addressOf(id)}`, '#1a7f37'));
      }
      if (results.changed.length) {
        logLine(`Not changed (changed since the scan): ${results.changed.length}`, { bold: true, color: '#b36b00' });
        results.changed.forEach(([id, why]) => logRpp(id, why, '#b36b00'));
      }
      if (results.missing.length) {
        logLine(`${abort ? 'Not changed — stopped before reaching them' : 'Not changed — could not be loaded'}: ${results.missing.length}`, { bold: true, color: '#b36b00' });
        results.missing.forEach(id => logRpp(id, abort ? 'not reached' : 'not loaded', '#b36b00'));
      }
      if (results.failed.length) {
        logLine(`Failed: ${results.failed.length}`, { bold: true, color: '#c62828' });
        results.failed.forEach(([id, why]) => logRpp(id, why, '#c62828'));
      }
      logLine('');
      logLine('Nothing is saved yet. Review, then save.');
      const left = unsavedCount();
      setStatus(`${results.done.length} uplocked, ${results.ep.length} entry point${plural(results.ep.length)} added, ${results.failed.length} failed, ${results.missing.length} ${abort ? 'not reached (stopped)' : 'not loaded'}.`
        + (left ? ` ${left} edit${plural(left)} not saved yet — review and save.` : ' Everything is saved.'));

      candidates = []; plans = {};
      ui.lock.disabled = true;
      ui.lock.textContent = `Lock to ${L(target)}`;
    }

    // ---------- managed area list ----------
    // Copy whatever managed areas WME currently has into the session list.
    function harvestAreas() {
      let got = [];
      try { got = sdk.DataModel.ManagedAreas.getAll(); } catch (e) { /* */ }
      for (const a of got) {
        if (a && a.geometry && a.geometry.type === 'Polygon') areaCache.set(String(a.id), { id: a.id, userName: a.userName, geometry: a.geometry });
      }
      return got.length;
    }

    // After a pan: flick the Area Managers layer on, wait for WME to fetch, copy the areas,
    // switch it back off. No zoom change. If the layer was already on, just copy what is loaded.
    async function fetchAreas() {
      if (amFetching || autoPanning) return;
      const box = document.getElementById(AM_LAYER_CHECKBOX_ID);
      if (!box) { ui.areaHint.dataset.auto = ''; harvestAreas(); refreshAreas(); return; }
      ui.areaHint.dataset.auto = '1';
      if (box.checked) { harvestAreas(); refreshAreas(); return; }
      amFetching = true;
      ui.areaCount.textContent = 'Checking for managed areas in view…';
      try {
        const loaded = sdk.Events.once({ eventName: 'wme-map-data-loaded' });
        box.click();
        await Promise.race([loaded, sleep(LOAD_TIMEOUT_MS)]);
        await sleep(SETTLE_MS);
        harvestAreas();
      } finally {
        if (box.checked) box.click();
        amFetching = false;
        refreshAreas();
      }
    }

    // "Find areas": as fetchAreas, but also zooms out to the AM search zoom so a much wider
    // view loads at once, then puts the map back. If nothing new turns up that far out (WME may
    // not send managed areas at every zoom), it steps back in one level at a time.
    async function findAreas() {
      if (amFetching || autoPanning) return;
      const box = document.getElementById(AM_LAYER_CHECKBOX_ID);
      if (!box) { ui.areaHint.dataset.auto = ''; harvestAreas(); refreshAreas(); return; }
      ui.areaHint.dataset.auto = '1';
      const center = sdk.Map.getMapCenter(), z0 = sdk.Map.getZoomLevel();
      const before = areaCache.size;
      const wasOn = box.checked;
      let foundAt = null;
      amFetching = true;
      abort = false;
      busy(true);
      try {
        if (!wasOn) {
          setStatus('Turning on the Area Managers layer for a moment…');
          const loaded = sdk.Events.once({ eventName: 'wme-map-data-loaded' });
          box.click();
          await Promise.race([loaded, sleep(AM_LOAD_TIMEOUT_MS)]);
          await sleep(SETTLE_MS);
        }
        harvestAreas();
        for (let z = amZoom; z < z0 && !abort; z++) {
          setStatus(`Looking for managed areas at zoom ${z}… (Stop to cancel)`);
          const n = areaCache.size;
          await panTo(center.lon, center.lat, z, AM_LOAD_TIMEOUT_MS);
          harvestAreas();
          if (areaCache.size > n) { foundAt = z; break; }
        }
      } finally {
        if (!wasOn && box.checked) box.click();
        if (sdk.Map.getZoomLevel() !== z0) await panTo(center.lon, center.lat, z0, AM_LOAD_TIMEOUT_MS);
        busy(false);
        amFetching = false;
        refreshAreas();
      }
      const added = areaCache.size - before;
      if (abort) setStatus(`Stopped. ${added} new managed area${plural(added)} added.`);
      else if (added) setStatus(`Found ${added} new managed area${plural(added)}${foundAt !== null ? ` (zoomed out to ${foundAt})` : ''}. Pick one from the list.`);
      else setStatus(`No new managed areas around here${z0 > amZoom ? ` (looked out to zoom ${amZoom})` : ''}. Pan elsewhere and click Find areas again, or click Draw area.`);
    }

    // The list: your editable area, a drawn area, then one group per editor (area manager).
    function refreshAreas() {
      const keep = ui.areaSel.value;
      harvestAreas();
      const areas = [...areaCache.values()];
      const mine = ownAreaIds();
      let ext = null;
      try { ext = sdk.Map.getMapExtent(); } catch (e) { /* */ }
      const inView = new Set(ext ? areas.filter(a => boxTouchesPolygon(ext, a.geometry)).map(a => String(a.id)) : []);
      const filter = (ui.areaFilter.value || '').trim().toLowerCase();

      const byEditor = new Map();
      for (const a of areas) {
        const name = editorOf(a);
        if (!byEditor.has(name)) byEditor.set(name, []);
        byEditor.get(name).push(a);
      }
      const editors = [...byEditor.entries()]
        .filter(([name]) => !filter || name.toLowerCase().includes(filter))
        .map(([name, list]) => ({ name, list, nView: list.filter(a => inView.has(String(a.id))).length }))
        .sort((a, b) => ((b.nView > 0) - (a.nView > 0)) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

      ui.areaSel.innerHTML = '';
      const ph = document.createElement('option');
      ph.value = '';
      ph.textContent = '— pick an area —';
      ui.areaSel.appendChild(ph);
      const ea = editableAreas(null);
      if (ea.length) {
        const nM = ea.filter(a => a.type === 'managed').length, nD = ea.filter(a => a.type === 'drive').length;
        const group = document.createElement('optgroup');
        group.label = 'My editable area';
        for (const [val, text, n] of [['__ea_all__', 'All of it', ea.length], ['__ea_managed__', 'Managed areas only', nM], ['__ea_drive__', 'Driven areas only', nD]]) {
          if (!n) continue;
          const o = document.createElement('option');
          o.value = val;
          o.textContent = `${text} (${n} polygon${plural(n)})`;
          group.appendChild(o);
        }
        ui.areaSel.appendChild(group);
      }
      if (drawnArea) {
        const o = document.createElement('option');
        o.value = DRAWN_ID;
        o.textContent = 'Drawn area (yours, drawn just now)';
        ui.areaSel.appendChild(o);
      }
      for (const ed of editors) {
        ed.list.sort((a, b) => (inView.has(String(b.id)) - inView.has(String(a.id)))
          || String(a.id).localeCompare(String(b.id), undefined, { numeric: true }));
        const group = document.createElement('optgroup');
        group.label = `${ed.nView ? '● ' : ''}${ed.name} — ${ed.list.length} area${plural(ed.list.length)}`;
        if (ed.list.length > 1) {
          const o = document.createElement('option');
          o.value = USER_PREFIX + ed.name;
          o.textContent = `All ${ed.list.length} areas of ${ed.name}`;
          group.appendChild(o);
        }
        for (const a of ed.list) {
          const o = document.createElement('option');
          o.value = a.id;
          o.textContent = `${inView.has(String(a.id)) ? '● ' : ''}${ed.name} — area #${a.id}${mine.has(String(a.id)) ? ' (yours)' : ''}`;
          group.appendChild(o);
        }
        ui.areaSel.appendChild(group);
      }
      if (keep && [...ui.areaSel.options].some(o => o.value === keep)) ui.areaSel.value = keep;
      ui.areaHint.style.display = areas.length ? 'none' : '';
      ui.areaHint.innerHTML = ui.areaHint.dataset.auto
        ? 'No managed areas found yet. Click <b>Find areas</b> (it zooms out to look, then comes back), or pan so the area is on screen. Or click <b>Draw area</b>.'
        : 'Could not switch on the Area Managers layer automatically (WME may have changed). Turn it on in the Layers menu, or click <b>Draw area</b>.';
      ui.areaCount.textContent = areas.length
        ? `${areas.length} managed area${plural(areas.length)} from ${byEditor.size} editor${plural(byEditor.size)}`
          + (filter ? ` · ${editors.length} match "${filter}"` : '') + ' (● = in view)'
        : '';
    }

    function updateMode() {
      const area = ui.modeArea.checked;
      ui.areaBox.style.display = area ? '' : 'none';
      ui.scan.textContent = area ? 'Scan area' : 'Scan screen';
      if (area) {
        refreshAreas();
        if (areaCache.size) fetchAreas(); else findAreas();
      }
    }

    // ---------- UI ----------
    async function buildTab() {
      const { tabLabel, tabPane } = await sdk.Sidebar.registerScriptTab();
      tabLabel.textContent = 'RPP Lock';
      tabLabel.title = SCRIPT_NAME;
      tabPane.innerHTML = `
        <div style="padding:8px;font-size:13px">
          <h4 style="margin:0 0 6px">${SCRIPT_NAME} <small>v${VERSION}</small></h4>
          <p style="margin:0 0 8px">Finds RPPs below the lock level and uplocks them, and RPPs with no entry point.
          Never downlocks. Nothing is saved: check the log, then save yourself.</p>
          <div style="margin-bottom:6px">
            <label>Lock to <select id="rpplh-target"></select></label>
            <small style="margin-left:4px">(Canada standard: L3)</small>
          </div>
          <div style="margin-bottom:6px">
            <label style="display:block"><input type="checkbox" id="rpplh-epcheck"> Check for RPPs with no entry point</label>
            <label style="display:block;margin-left:18px"><input type="checkbox" id="rpplh-epadd"> Add one on the address street, if within
              <input type="number" id="rpplh-snap" min="5" max="${MAX_SNAP_M}" step="5" style="width:50px"> m of the pin</label>
          </div>
          <label style="display:block;margin-bottom:6px">
            <input type="checkbox" id="rpplh-auto"> Auto-apply (no button click needed)
          </label>
          <div style="margin-bottom:6px">
            <label>Pause at <input type="number" id="rpplh-cap" min="1" max="${MAX_EDIT_CAP}" step="10" style="width:60px"> unsaved edits</label>
            <small>(max ${MAX_EDIT_CAP} per batch)</small>
            <label style="display:block;margin-top:2px">
              <input type="checkbox" id="rpplh-autosave"> Save for me at the cap and continue
            </label>
          </div>
          <div style="margin-bottom:6px">
            <label style="margin-right:12px"><input type="radio" name="rpplh-mode" id="rpplh-mode-screen" checked> Current screen</label>
            <label><input type="radio" name="rpplh-mode" id="rpplh-mode-area"> Area</label>
          </div>
          <div id="rpplh-areabox" style="display:none;margin-bottom:8px">
            <input type="search" id="rpplh-areafilter" placeholder="Filter by editor name" style="width:100%;box-sizing:border-box;margin-bottom:4px">
            <select id="rpplh-area" style="width:100%;margin-bottom:4px"></select>
            <button id="rpplh-refresh" class="waze-btn waze-btn-small waze-btn-white" title="Zooms out to load more managed areas, then puts the map back">Find areas</button>
            <button id="rpplh-show" class="waze-btn waze-btn-small waze-btn-white" title="Zoom the map to the picked area">Zoom to</button>
            <button id="rpplh-draw" class="waze-btn waze-btn-small waze-btn-white">Draw area</button>
            <div id="rpplh-areacount" style="font-size:11px;margin-top:4px"></div>
            <div id="rpplh-areahint" style="font-size:11px;margin-top:4px">
              No managed areas loaded yet. Click <b>Find areas</b>, or pan so part of the area is on screen.
              Or click <b>Draw area</b> and draw the area to scan (double-click to finish).</div>
            <label style="display:block;font-size:11px;margin-top:4px">
              <input type="checkbox" id="rpplh-zoompick"> Zoom the map to an area when I pick it
            </label>
            <div style="font-size:11px;margin-top:4px">
              <label>AM search zoom <input type="number" id="rpplh-amzoom" min="${MIN_ZOOM}" max="${MAX_ZOOM}" step="1" style="width:50px"></label>
              — Find areas zooms out to here to load more areas (default ${DEFAULT_AM_ZOOM}).</div>
            <div style="font-size:11px;margin-top:4px">
              <label>Scan zoom <input type="number" id="rpplh-zoom" min="${MIN_ZOOM}" max="${MAX_ZOOM}" step="1" style="width:50px"></label>
              — the lowest zoom where RPPs load (default ${DEFAULT_RPP_ZOOM}). The scan zooms there by itself.</div>
          </div>
          <button id="rpplh-scan" class="waze-btn waze-btn-small waze-btn-white">Scan screen</button>
          <button id="rpplh-lock" class="waze-btn waze-btn-small waze-btn-blue" disabled>Lock</button>
          <button id="rpplh-stop" class="waze-btn waze-btn-small waze-btn-red" style="display:none">Stop</button>
          <button id="rpplh-copy" class="waze-btn waze-btn-small waze-btn-white">Copy log</button>
          <div id="rpplh-prog" style="display:none;margin-top:8px">
            <div style="height:10px;background:#e0e0e0;border-radius:5px;overflow:hidden">
              <div id="rpplh-progbar" style="height:100%;width:0%;background:#1a73e8;transition:width .3s"></div>
            </div>
            <div id="rpplh-progtext" style="font-size:11px;margin-top:3px"></div>
          </div>
          <div id="rpplh-status" style="margin-top:8px;font-style:italic"></div>
          <div id="rpplh-log" style="margin-top:8px;font-family:monospace;font-size:11px;white-space:pre-wrap;max-height:450px;overflow:auto"></div>
        </div>`;
      const q = s => tabPane.querySelector(s);
      ui = {
        modeScreen: q('#rpplh-mode-screen'), modeArea: q('#rpplh-mode-area'),
        areaBox: q('#rpplh-areabox'), areaSel: q('#rpplh-area'), refresh: q('#rpplh-refresh'), areaHint: q('#rpplh-areahint'),
        areaFilter: q('#rpplh-areafilter'), show: q('#rpplh-show'), zoomPick: q('#rpplh-zoompick'), amZoom: q('#rpplh-amzoom'),
        scan: q('#rpplh-scan'), lock: q('#rpplh-lock'), stop: q('#rpplh-stop'), copy: q('#rpplh-copy'),
        status: q('#rpplh-status'), log: q('#rpplh-log'),
        target: q('#rpplh-target'), auto: q('#rpplh-auto'),
        draw: q('#rpplh-draw'), areaCount: q('#rpplh-areacount'),
        cap: q('#rpplh-cap'), autoSaveBox: q('#rpplh-autosave'),
        epCheck: q('#rpplh-epcheck'), epAdd: q('#rpplh-epadd'), snap: q('#rpplh-snap'),
        zoom: q('#rpplh-zoom'), progBox: q('#rpplh-prog'), progBar: q('#rpplh-progbar'), progText: q('#rpplh-progtext'),
      };

      // Lock level choices: L2 up to your own rank (all of L2-L6 if your rank can't be read).
      loadSettings();
      const rank = userRank();
      const maxRank = rank === null ? 5 : rank;
      for (let r = 1; r <= Math.max(1, maxRank); r++) {
        const o = document.createElement('option');
        o.value = r;
        o.textContent = `${L(r)}${r === DEFAULT_TARGET ? ' (default)' : ''}`;
        ui.target.appendChild(o);
      }
      if (target > maxRank) target = Math.min(DEFAULT_TARGET, maxRank);
      ui.target.value = String(target);
      ui.auto.checked = autoLock;
      ui.zoom.value = String(rppZoom);
      ui.amZoom.value = String(amZoom);
      ui.zoomPick.checked = zoomOnPick;
      ui.cap.value = String(editCap);
      ui.autoSaveBox.checked = autoSave;
      ui.epCheck.checked = checkEntry;
      ui.epAdd.checked = addEntry;
      ui.snap.value = String(snapMax);
      const epUi = () => { ui.epAdd.disabled = !checkEntry; ui.snap.disabled = !checkEntry; };
      epUi();
      const epChanged = msg => {
        saveSettings();
        candidates = []; plans = {};
        ui.lock.disabled = true;
        ui.lock.textContent = `Lock to ${L(target)}`;
        setStatus(`${msg} Scan again.`);
      };
      ui.epCheck.addEventListener('change', () => {
        checkEntry = ui.epCheck.checked;
        epUi();
        epChanged(checkEntry ? 'Scans will list RPPs with no entry point.' : 'Entry points will not be checked.');
      });
      ui.epAdd.addEventListener('change', () => {
        addEntry = ui.epAdd.checked;
        epChanged(addEntry ? `Missing entry points will be added on the address street (within ${snapMax} m).` : 'Missing entry points will only be listed.');
      });
      ui.snap.addEventListener('change', () => {
        const m = parseInt(ui.snap.value, 10);
        if (!Number.isInteger(m) || m < 5 || m > MAX_SNAP_M) { ui.snap.value = String(snapMax); return; }
        snapMax = m;
        epChanged(`Entry points will be proposed when the address street is within ${snapMax} m.`);
      });
      ui.cap.addEventListener('change', () => {
        const c = parseInt(ui.cap.value, 10);
        if (!Number.isInteger(c) || c < 1) { ui.cap.value = String(editCap); return; }
        editCap = Math.min(c, MAX_EDIT_CAP);
        ui.cap.value = String(editCap);
        saveSettings();
        setStatus(`Locking will pause at ${editCap} unsaved edits${c > MAX_EDIT_CAP ? ` (${MAX_EDIT_CAP} is the most per batch)` : ''}.`);
      });
      ui.autoSaveBox.addEventListener('change', () => {
        autoSave = ui.autoSaveBox.checked;
        saveSettings();
        setStatus(autoSave ? 'At the cap, the script will save and carry on.' : 'At the cap, locking pauses until you save.');
      });
      ui.zoom.addEventListener('change', () => {
        const z = parseInt(ui.zoom.value, 10);
        if (!Number.isInteger(z) || z < MIN_ZOOM || z > MAX_ZOOM) { ui.zoom.value = String(rppZoom); return; }
        rppZoom = z;
        saveSettings();
        setStatus(`Area scans will run at zoom ${rppZoom}.`);
      });
      ui.amZoom.addEventListener('change', () => {
        const z = parseInt(ui.amZoom.value, 10);
        if (!Number.isInteger(z) || z < MIN_ZOOM || z > MAX_ZOOM) { ui.amZoom.value = String(amZoom); return; }
        amZoom = z;
        saveSettings();
        setStatus(`Find areas will zoom out to ${amZoom}.`);
      });
      ui.zoomPick.addEventListener('change', () => {
        zoomOnPick = ui.zoomPick.checked;
        saveSettings();
      });
      ui.lock.textContent = `Lock to ${L(target)}`;

      ui.target.addEventListener('change', () => {
        target = Number(ui.target.value);
        saveSettings();
        candidates = []; plans = {};
        ui.lock.disabled = true;
        ui.lock.textContent = `Lock to ${L(target)}`;
        setStatus(`Lock level set to ${L(target)}. Scan again.`);
      });
      ui.auto.addEventListener('change', () => {
        autoLock = ui.auto.checked;
        saveSettings();
        setStatus(autoLock ? 'Auto-apply on: the next scan locks (and adds entry points, if ticked) as it goes.' : 'Auto-apply off: review, then click the button.');
      });

      ui.modeScreen.addEventListener('change', updateMode);
      ui.modeArea.addEventListener('change', updateMode);
      ui.refresh.addEventListener('click', () => findAreas().catch(e => { console.error(e); setStatus(`Find areas failed: ${e.message}`); }));
      ui.show.addEventListener('click', showSelected);
      ui.areaFilter.addEventListener('input', () => refreshAreas());
      ui.areaSel.addEventListener('change', () => {
        confirmKey = null;
        if (zoomOnPick && ui.areaSel.value) showSelected();
      });
      ui.draw.addEventListener('click', async () => {
        setStatus('Draw the area on the map: click each corner, double-click to finish.');
        ui.draw.disabled = true;
        try {
          const poly = await sdk.Map.drawPolygon();
          if (!poly) { setStatus('That polygon was not valid. Try drawing again.'); return; }
          drawnArea = { id: 'drawn', userName: 'Drawn area', geometry: poly };
          refreshAreas();
          ui.areaSel.value = DRAWN_ID;
          setStatus('Area drawn. Click Scan area.');
        } catch (e) {
          setStatus('Drawing cancelled.');
        } finally {
          ui.draw.disabled = false;
        }
      });

      // Keep the managed-area list up to date: after each pan (not during scans), wait for the map
      // to settle, then flick the layer to fetch the areas now in view.
      try {
        sdk.Events.on({
          eventName: 'wme-map-move-end',
          eventHandler: () => {
            if (autoPanning || amFetching || !ui.modeArea.checked) return;
            clearTimeout(panTimer);
            panTimer = setTimeout(() => fetchAreas(), 1200);
          },
        });
      } catch (e) { /* the Find areas button still works */ }

      ui.scan.addEventListener('click', async () => {
        try { if (ui.modeArea.checked) await scanArea(); else await scanScreen(); }
        catch (e) { setStatus(`Scan failed: ${e.message}`); console.error(e); busy(false); }
      });
      ui.lock.addEventListener('click', async () => {
        ui.lock.disabled = true;
        try { await lockAll(); }
        catch (e) { setStatus(`Lock failed: ${e.message}`); console.error(e); busy(false); }
      });
      ui.stop.addEventListener('click', () => { abort = true; setStatus('Stopping…'); });
      ui.copy.addEventListener('click', async () => {
        const text = plainLog.join('\n');
        if (!text) return setStatus('Log is empty.');
        try { await navigator.clipboard.writeText(text); setStatus('Log copied to clipboard.'); }
        catch (e) { setStatus('Could not copy (browser blocked clipboard access).'); }
      });

      // Screen mode only: flag the scan as stale if you move the map before locking.
      try {
        sdk.Events.on({
          eventName: 'wme-map-move-end',
          eventHandler: () => {
            if (autoPanning || tiles.length || !candidates.length || scanIsStale) return;
            scanIsStale = true;
            setStatus('Map moved since the scan. Click Lock to lock the scanned RPPs anyway, or Scan again for this screen.');
          },
        });
      } catch (e) { /* optional */ }
    }

    const start = () => buildTab().catch(e => console.error(`${SCRIPT_NAME}: could not build tab`, e));
    if (sdk.State.isReady && sdk.State.isReady()) start();
    else sdk.Events.once({ eventName: 'wme-ready' }).then(start);
  }

  (function waitForSdk() {
    if (window.SDK_INITIALIZED) window.SDK_INITIALIZED.then(init);
    else setTimeout(waitForSdk, 250);
  })();
})();
});

// ═════════════════════════════════════════════════════════════════════════════════════════════
// TOOL: RA to Standard Road v0.2.0 (suggested from R3) — verbatim from wme-ra-to-standard-road.user.js (header removed)
// ═════════════════════════════════════════════════════════════════════════════════════════════
LEMONBOX.run("wme-ra-to-standard-road", function (window, unsafeWindow) {

/* How it works (v0.2.0)
 * 1. Records every segment of the selected roundabout (geometry, road type, direction, lock,
 *    elevation, speed limits, flags, end nodes).
 * 2. Deletes the roundabout (official SDK).
 * 3. Redraws each piece with identical geometry (official SDK) and restores its attributes.
 * 4. Reconnects every end to the original node using WME's internal ConnectSegment /
 *    DisconnectSegment actions, taken from WME's own edit history (not part of the SDK, so
 *    this step may break on a future WME update).
 * 5. Selects the new segments. Nothing is saved: review, then save yourself.
 * Address (street, city, alternate names) is copied when the roundabout had one.
 * Not carried over: speed history (new segment IDs), restrictions, lanes, closures.
 */

(function () {
  'use strict';

  const SCRIPT_ID = 'wme-ra-to-standard-road';
  const SCRIPT_NAME = 'RA to Standard Road';

  function init() {
    const sdk = window.getWmeSdk({ scriptId: SCRIPT_ID, scriptName: SCRIPT_NAME });
    const S = sdk.DataModel.Segments;
    const N = sdk.DataModel.Nodes;
    let logEl, btn, keepDirBox, verboseBox;

    // ---------- UI ----------
    async function buildTab() {
      const { tabLabel, tabPane } = await sdk.Sidebar.registerScriptTab();
      tabLabel.textContent = 'RA→SR';
      tabLabel.title = SCRIPT_NAME;
      tabPane.innerHTML = `
        <div style="padding:8px;font-size:13px">
          <h4 style="margin:0 0 6px">${SCRIPT_NAME} <small>v0.2.0</small></h4>
          <p style="margin:0 0 8px">Select one segment of a roundabout, then click Convert.
          Nothing is saved: check the result, then save yourself.</p>
          <label style="display:block;margin-bottom:4px">
            <input type="checkbox" id="ra2sr-keepdir" checked> Keep original one-way direction
          </label>
          <label style="display:block;margin-bottom:8px">
            <input type="checkbox" id="ra2sr-verbose"> Detailed report (before/after attributes)
          </label>
          <button id="ra2sr-go" class="waze-btn waze-btn-small waze-btn-blue">Convert selected roundabout</button>
          <pre id="ra2sr-log" style="margin-top:8px;white-space:pre-wrap;font-size:11px;max-height:400px;overflow:auto"></pre>
        </div>`;
      logEl = tabPane.querySelector('#ra2sr-log');
      btn = tabPane.querySelector('#ra2sr-go');
      keepDirBox = tabPane.querySelector('#ra2sr-keepdir');
      verboseBox = tabPane.querySelector('#ra2sr-verbose');
      btn.addEventListener('click', () => {
        btn.disabled = true;
        logEl.textContent = '';
        try { convert(); } catch (e) { log(`FAILED: ${e.message}`); console.error(e); }
        btn.disabled = false;
      });
    }

    const log = msg => { logEl.textContent += msg + '\n'; };
    const dirOf = s => (s.isTwoWay ? 'TWO_WAY' : s.isAtoB ? 'A_TO_B' : s.isBtoA ? 'B_TO_A' : null);

    // Approximate metres between two [lon, lat] points (fine at roundabout scale).
    const dist = (p, q) => {
      const kx = 111320 * Math.cos(((p[1] + q[1]) / 2) * Math.PI / 180);
      return Math.hypot((q[0] - p[0]) * kx, (q[1] - p[1]) * 110540);
    };
    const lineLength = c => c.slice(1).reduce((sum, q, i) => sum + dist(c[i], q), 0);

    // Split a coordinate list at half its length; both halves share the split point.
    function splitLineAtMiddle(c) {
      const target = lineLength(c) / 2;
      let run = 0;
      for (let i = 0; i < c.length - 1; i++) {
        const d = dist(c[i], c[i + 1]);
        if (run + d >= target) {
          const t = d ? (target - run) / d : 0;
          if (t < 1e-6 && i > 0) return [c.slice(0, i + 1), c.slice(i)];              // lands on vertex i
          if (t > 1 - 1e-6 && i + 1 < c.length - 1) return [c.slice(0, i + 2), c.slice(i + 1)]; // lands on vertex i+1
          const m = [c[i][0] + (c[i + 1][0] - c[i][0]) * t, c[i][1] + (c[i + 1][1] - c[i][1]) * t];
          return [[...c.slice(0, i + 1), m], [m, ...c.slice(i + 1)]];
        }
        run += d;
      }
      throw new Error('could not split geometry');
    }

    // Find WME's internal action classes in its own edit history.
    function harvestActions() {
      const found = {};
      const walk = a => {
        if (!a) return;
        if (a.actionName && !found[a.actionName]) found[a.actionName] = a.constructor;
        (a.subActions || []).forEach(walk);
      };
      W.model.actionManager.getActions().forEach(walk);
      return found;
    }

    // ---------- Conversion ----------
    function convert() {
      const sel = sdk.Editing.getSelection();
      if (!sel || sel.objectType !== 'segment' || !sel.ids.length) return log('Select one roundabout segment first.');
      const first = S.getById({ segmentId: sel.ids[0] });
      if (!first || !first.junctionId) return log('The selected segment is not part of a roundabout.');

      const ra = S.getAll().filter(s => s.junctionId === first.junctionId);
      const noPerm = ra.filter(s => !S.hasPermissions({ segmentId: s.id }));
      if (noPerm.length) return log(`No edit permission on: ${noPerm.map(s => s.id).join(', ')}. Nothing changed.`);

      // 1. Record.
      const before = ra.map(s => ({
        id: s.id, geometry: s.geometry, roadType: s.roadType, dir: dirOf(s),
        lockRank: s.lockRank, elevationLevel: s.elevationLevel,
        fwdSpeedLimit: s.fwdSpeedLimit, revSpeedLimit: s.revSpeedLimit,
        flags: s.flagAttributes || {}, a: s.fromNodeId, b: s.toNodeId,
        primaryStreetId: s.primaryStreetId, alternateStreetIds: s.alternateStreetIds || [],
      }));
      log(`Roundabout ${first.junctionId}: ${ra.length} segments`);

      // Guard: the loaded pieces must form a complete ring (every node used by exactly two piece-ends).
      const endCount = {};
      for (const b of before) for (const n of [b.a, b.b]) endCount[n] = (endCount[n] || 0) + 1;
      if (before.some(b => b.a === null || b.b === null) || Object.values(endCount).some(c => c !== 2)) {
        return log('This roundabout is not fully loaded (its pieces do not form a closed ring).\nZoom out so the whole roundabout is on screen, then try again. Nothing changed.');
      }

      // Rule: the converted loop needs at least 3 segments / 3 nodes. Split the longest piece until it does.
      const pieces = before.map(b => ({ ...b, part: '' }));
      let splitNo = 0;
      while (pieces.length < 3) {
        const i = pieces.reduce((best, p, k) => (lineLength(p.geometry.coordinates) > lineLength(pieces[best].geometry.coordinates) ? k : best), 0);
        const p = pieces[i];
        const [c1, c2] = splitLineAtMiddle(p.geometry.coordinates);
        const key = `split-${++splitNo}`;
        pieces.splice(i, 1,
          { ...p, geometry: { type: 'LineString', coordinates: c1 }, b: key, part: `${p.part}a` },
          { ...p, geometry: { type: 'LineString', coordinates: c2 }, a: key, part: `${p.part}b` });
      }
      if (splitNo) log(`Only ${before.length} segment(s): splitting into ${pieces.length} so the loop has at least 3 nodes.`);

      const warnings = [];
      if (ra.some(s => s.primaryStreetId === null)) {
        warnings.push('some roundabout segments had no address set (normal for a newly drawn roundabout): set the address on the new segments before saving');
      }
      if (ra.some(s => s.hasRestrictions)) warnings.push('time-based restrictions were not carried over');
      if (ra.some(s => s.hasClosures)) warnings.push('closures were not carried over');
      if (ra.some(s => s.fromLanesInfo || s.toLanesInfo)) warnings.push('lane info was not carried over');

      // 2. Delete.
      for (const s of ra) {
        if (!S.getById({ segmentId: s.id })) continue; // removed together with the rest of the RA
        S.deleteSegment({ segmentId: s.id });
      }
      const origNodes = [...new Set(before.flatMap(b => [b.a, b.b]))];
      const survivors = new Set(origNodes.filter(n => N.getById({ nodeId: n })));

      // 3. Redraw + restore attributes.
      const after = [];
      for (const b of pieces) {
        const newId = S.addSegment({ geometry: b.geometry, roadType: b.roadType });
        const cur = S.getById({ segmentId: newId });
        const upd = (label, args) => {
          try { S.updateSegment({ segmentId: newId, ...args }); }
          catch (e) { warnings.push(`${newId}: could not set ${label} (${e.message})`); }
        };
        const wantDir = keepDirBox.checked ? b.dir : 'TWO_WAY';
        if (wantDir && wantDir !== dirOf(cur)) upd('direction', { direction: wantDir });
        if (b.lockRank !== cur.lockRank) upd('lock', { lockRank: b.lockRank });
        if (b.elevationLevel !== null && b.elevationLevel !== cur.elevationLevel) upd('elevation', { elevationLevel: b.elevationLevel });
        if (b.fwdSpeedLimit !== cur.fwdSpeedLimit || b.revSpeedLimit !== cur.revSpeedLimit) {
          upd('speed limits', { fwdSpeedLimit: b.fwdSpeedLimit, revSpeedLimit: b.revSpeedLimit });
        }
        const flagArgs = {};
        for (const k of ['unpaved', 'tunnel', 'headlights', 'nearbyHOV']) if (b.flags[k]) flagArgs[k] = true;
        if (Object.keys(flagArgs).length) upd('flags', { flagAttributes: flagArgs });
        if (b.primaryStreetId !== null || b.alternateStreetIds.length) {
          const addressData = { alternateStreetIds: b.alternateStreetIds };
          if (b.primaryStreetId !== null) addressData.primaryStreetId = b.primaryStreetId;
          try { S.updateAddress({ segmentId: newId, addressData }); }
          catch (e) { warnings.push(`${newId}: could not set address (${e.message})`); }
        }
        const ns = S.getById({ segmentId: newId });
        after.push({ ...b, newId, tmpA: ns.fromNodeId, tmpB: ns.toNodeId });
      }

      // 4. Reconnect.
      const acts = harvestActions();
      const Connect = acts.CONNECT_SEGMENT, Disconnect = acts.DISCONNECT_SEGMENT;
      if (!Connect || !Disconnect) {
        log('Could not find WME\'s connect/disconnect actions (WME may have changed).');
        log('The roundabout is deleted and redrawn but NOT connected. Reload and discard, or connect by hand.');
        return;
      }
      const am = W.model.actionManager;
      const shared = {}; // original nodes that vanished: first temp node at that spot becomes the meeting point
      for (const a of after) {
        for (const [origId, tmpId] of [[a.a, a.tmpA], [a.b, a.tmpB]]) {
          let targetId = origId;
          if (!survivors.has(origId)) {
            if (shared[origId] === undefined) { shared[origId] = tmpId; continue; }
            targetId = shared[origId];
          }
          const seg = W.model.segments.getObjectById(a.newId);
          am.add(new Disconnect(seg, W.model.nodes.getObjectById(tmpId), { deleteNode: true }));
          am.add(new Connect(W.model.nodes.getObjectById(targetId), seg));
        }
      }

      // 5. Verify.
      let problems = 0;
      for (const a of after) {
        const s = S.getById({ segmentId: a.newId });
        const okA = survivors.has(a.a) ? s.fromNodeId === a.a : s.fromNodeId !== null;
        const okB = survivors.has(a.b) ? s.toNodeId === a.b : s.toNodeId !== null;
        const label = `${a.id}${a.part ? ` (part ${a.part})` : ''}`;
        if (!okA || !okB || s.junctionId !== null) {
          problems++;
          log(`  PROBLEM ${label} -> ${a.newId}: from ${okA ? 'ok' : 'NOT connected'}, to ${okB ? 'ok' : 'NOT connected'}`);
        } else {
          log(`  ${label} -> ${a.newId}: connected`);
        }
        if (verboseBox.checked) {
          const flagStr = f => ['unpaved', 'tunnel', 'headlights', 'nearbyHOV'].filter(k => f && f[k]).join('+') || 'none';
          const nodeStr = (got, want) => (survivors.has(want) ? `${got}${got === want ? ' ✓' : ` ✗ want ${want}`}`
            : typeof want === 'string' ? `${got} (new node from split)` : `${got} (shared; original node gone)`);
          log(`     nodes: from ${nodeStr(s.fromNodeId, a.a)}, to ${nodeStr(s.toNodeId, a.b)}`);
          log(`     dir:   ${a.dir} -> ${dirOf(s)}`);
          log(`     lock:  ${a.lockRank} -> ${s.lockRank}`);
          log(`     elev:  ${a.elevationLevel} -> ${s.elevationLevel}`);
          log(`     speed: ${a.fwdSpeedLimit}/${a.revSpeedLimit} -> ${s.fwdSpeedLimit}/${s.revSpeedLimit}`);
          log(`     flags: ${flagStr(a.flags)} -> ${flagStr(s.flagAttributes)}`);
          log(`     street id: ${a.primaryStreetId} -> ${s.primaryStreetId}   alt: [${a.alternateStreetIds}] -> [${s.alternateStreetIds || []}]`);
          log(`     road type: ${a.roadType} -> ${s.roadType}   junction: ${s.junctionId}`);
        }
      }

      // Final loop check: a closed ring with at least 3 distinct nodes, no segment looping onto itself.
      const finals = after.map(a => S.getById({ segmentId: a.newId })).filter(Boolean);
      const ringCount = {};
      for (const s of finals) for (const n of [s.fromNodeId, s.toNodeId]) ringCount[n] = (ringCount[n] || 0) + 1;
      const ringNodes = Object.keys(ringCount).length;
      const ringOk = finals.length === after.length && ringNodes >= 3
        && Object.values(ringCount).every(c => c === 2) && finals.every(s => s.fromNodeId !== s.toNodeId);
      if (!ringOk) problems++;
      log(`Loop check: ${finals.length} segments, ${ringNodes} nodes — ${ringOk ? 'ok' : 'PROBLEM (needs a closed ring with 3+ nodes)'}`);

      try { sdk.Editing.setSelection({ selection: { ids: after.map(a => a.newId), objectType: 'segment' } }); } catch (e) { /* selection is a convenience */ }

      log('');
      log(problems ? `${problems} segment(s) need attention.` : 'All segments reconnected.');
      warnings.forEach(w => log(`Note: ${w}`));
      log('Check turn arrows at every entry/exit, add names if needed, then save.');
    }

    const start = () => buildTab().catch(e => console.error(`${SCRIPT_NAME}: could not build tab`, e));
    if (sdk.State.isReady && sdk.State.isReady()) start();
    else sdk.Events.once({ eventName: 'wme-ready' }).then(start);
  }

  // Wait for WME to expose the SDK.
  (function waitForSdk() {
    if (window.SDK_INITIALIZED) window.SDK_INITIALIZED.then(init);
    else setTimeout(waitForSdk, 250);
  })();
})();
});

// ═════════════════════════════════════════════════════════════════════════════════════════════
// TOOL: Route Callouts v0.3.1 (suggested from R4) — verbatim from wme-route-callouts.user.js (header removed)
// ═════════════════════════════════════════════════════════════════════════════════════════════
LEMONBOX.run("wme-route-callouts", function (window, unsafeWindow) {

/* How it works (v0.3.1)
 * v0.3.1: the map layer no longer blocks clicks on segments (it lets the mouse through), and it is
 *         removed from the map when cleared, turned off, or the Lemon Box section is folded.
 * Select two segments (Ctrl+click). A = midpoint of the first, B = midpoint of the second, the
 * same as WME Route Speeds. The script asks Waze's live-map routing server for routes
 * (Tampermonkey request; the server blocks ordinary page requests).
 * Routes: with "Ask for alternative routes" on, every route the server returns is listed in the
 * server's own order, with HOV variants (dashed on the map) under the route they belong to.
 * The server decides how many it sends: asking for 3, 10 or 40 gave the same set in testing;
 * only asking for 1 limits it. The app usually shows only a few of them. Click a route to see
 * its callouts. Route options (avoid tolls / freeways / ferries / difficult turns, U-turns,
 * unpaved, vehicle type, fastest with or without history, departure time) are sent explicitly.
 * For the chosen route it lists every movement the server attaches an instruction to: turn,
 * keep, exit, U-turn, roundabout, continue (VPO).
 *
 * The turn instruction itself comes from the server (confirmed: the opcode sits on the last
 * segment before the junction, e.g. TURN_LEFT, KEEP_RIGHT, ROUNDABOUT_ENTER with the exit
 * number). The CALLOUTS are not in the server reply - the app times them. They are simulated
 * from the USA Wazeopedia "Audible instructions" page (TTS voices, i.e. with street names):
 *   A  Initial:   a few seconds after the previous movement (or after leaving the ramp it put
 *                 you on). Over 7 km away it becomes "Continue straight for N minutes".
 *                 Skipped when there is not enough time before the movement.
 *   B  Attention: when the movement is 5 minutes away, only if A was 15+ minutes earlier.
 *   C  Approach:  at a fixed distance that depends on your speed at that point:
 *                 0-70 km/h, 70-90, 90-150, 150+. Imperial distances are from the wiki
 *                 (1000 ft, 0.5 mi, 1 mi, 2 mi). Metric distances are NOT documented; the
 *                 defaults (300 m, 1 km, 1.5 km, 3 km) come from driver reports and can be
 *                 changed in Settings. Skipped if A was already that close or too recent.
 *   D  Final:     just before the junction, always.
 *   "then":       if the next movement follows within about 30 s, C and D get ", then ...".
 * Traffic lights (official "Traffic Lights - How to Guide"): "at the light" when the light is on
 *   the segment the turn is made from, "after the light" when it is up to 100 m before the turn.
 *   With lanes mapped, lanes win in the early calls and the light is only said in D. The server
 *   attaches a light to the instructions it decorates; a light it did not attach is shown as a
 *   note, not spoken. (Its detachedFromActualTurn flag was true for every light sampled, so it is
 *   not used.) Wording: "the light" (US English voice) or "the traffic light", in Settings.
 * Segment speeds, as WME Route Speeds: speed = segment length / crossing time (typical, live or
 *   free-flow), in km/h or mph per the Units setting. The chosen route is coloured by speed,
 *   labelled from zoom 16, traffic lights are marked, and a per-segment table is listed.
 * Speed "at that point" is the route's own speed on that segment (typical, live, free-flow) or
 * the segment's speed limit, your choice. Timing constants the wiki leaves vague (A delay, gaps)
 * are in Settings > Timing, marked as estimates.
 * Nothing is edited or saved. The route and callout points are drawn on a map layer.
 */

(function () {
  'use strict';

  const PAGE = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const SCRIPT_ID = 'wme-route-callouts';
  const SCRIPT_NAME = 'Route Callouts';
  const VERSION = '0.3.1';
  const SETTINGS_KEY = 'wme-route-callouts-settings';
  const LAYER = 'wme_route_callouts';

  /* ENGINE START (no WME dependencies, so it can be tested on its own) */
  const Engine = (() => {
    const FT = 0.3048, MI = 1609.344;
    const TIER_BOUNDS = [70, 90, 150, Infinity]; // km/h upper bounds of the C tiers
    const IMPERIAL_TIERS = [1000 * FT, 0.5 * MI, 1 * MI, 2 * MI]; // wiki, USA
    const DEFAULT_METRIC_TIERS = [300, 1000, 1500, 3000];         // estimates, see header
    const DEFAULT_TIMING = {
      aDelay: 5,       // s after the previous movement before A (forum: "about five seconds")
      minAtoD: 10,     // s needed between A and the movement, else only D (estimate)
      minAtoC: 10,     // s needed between A and C (estimate)
      thenWindow: 30,  // s: next movement this close gets ", then ..." (wiki: about 30 s)
      bBefore: 300,    // s: B is given 5 min before the movement (wiki)
      bAfterA: 900,    // s: only if A was at least 15 min earlier (wiki: 15-20 min)
      cNameAfter: 120, // s since A before C repeats the street name (wiki: "a couple minutes")
      longA: 7000,     // m: A becomes "Continue straight for N minutes" beyond this (wiki)
    };

    const toRad = d => (d * Math.PI) / 180;
    function hav(a, b) {
      const R = 6371008.8;
      const dLat = toRad(b[1] - a[1]), dLon = toRad(b[0] - a[0]);
      const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
      return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
    }

    // Point halfway along a GeoJSON LineString's coordinates.
    function lineMidpoint(coords) {
      let total = 0;
      for (let i = 1; i < coords.length; i++) total += hav(coords[i - 1], coords[i]);
      let half = total / 2;
      for (let i = 1; i < coords.length; i++) {
        const d = hav(coords[i - 1], coords[i]);
        if (half <= d && d > 0) {
          const f = half / d;
          return [coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * f, coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * f];
        }
        half -= d;
      }
      return coords[0];
    }

    const ORD = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
    const ordinal = n => ORD[n] || `${n}th`;
    const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);

    // What the voice says for an opcode. `initial`: instruction A, where English TTS voices drop
    // the exit direction ("In 2.1 miles, exit to ...").
    function verbOf(op, arg, initial) {
      switch (op) {
        case 'TURN_LEFT': return 'turn left';
        case 'TURN_RIGHT': return 'turn right';
        case 'KEEP_LEFT': return 'keep left';
        case 'KEEP_RIGHT': return 'keep right';
        case 'EXIT_LEFT': return initial ? 'exit' : 'exit left';
        case 'EXIT_RIGHT': return initial ? 'exit' : 'exit right';
        case 'UTURN': return 'make a U-turn';
        case 'CONTINUE': return 'continue straight';
        case 'ROUNDABOUT_ENTER': return arg > 0 ? `at the roundabout, take the ${ordinal(arg)} exit` : 'enter the roundabout';
        case 'ROUNDABOUT_LEFT': return 'at the roundabout, turn left';
        case 'ROUNDABOUT_RIGHT': return 'at the roundabout, turn right';
        case 'ROUNDABOUT_STRAIGHT': return 'at the roundabout, continue straight';
        case 'ROUNDABOUT_U': return 'at the roundabout, make a U-turn';
        case 'APPROACHING_DESTINATION': return 'arrive at your destination';
        default:
          if (/^ROUNDABOUT_EXIT/.test(op)) return 'exit the roundabout';
          return String(op).toLowerCase().replace(/_/g, ' ');
      }
    }

    function phraseDist(m, units) {
      if (units === 'imperial') {
        const ft = m / FT;
        if (ft < 1100) return `${Math.max(100, Math.round(ft / 100) * 100)} feet`;
        const mi = m / MI;
        if (Math.abs(mi - 0.25) < 0.03) return 'a quarter of a mile';
        if (Math.abs(mi - 0.5) < 0.03) return 'half a mile';
        const r = Math.round(mi * 10) / 10;
        return r === 1 ? '1 mile' : `${r} miles`;
      }
      if (m < 1000) return `${Math.max(100, Math.round(m / 100) * 100)} meters`;
      const km = Math.round(m / 100) / 10;
      return km === 1 ? '1 kilometer' : `${km} kilometers`;
    }

    function fmtMinutes(sec) {
      const min = Math.max(1, Math.round(sec / 60));
      const h = Math.floor(min / 60), m = min % 60;
      return h ? `${h} hour${h > 1 ? 's' : ''} and ${m} minute${m === 1 ? '' : 's'}` : `${m} minute${m === 1 ? '' : 's'}`;
    }

    // resp: routing server `response`; coords: [{x,y}] route geometry.
    // opts: { units, speedSource, limitKmh(i, result) -> km/h|null, tiers (m), timing,
    //         lights: 'server' | 'off', lightWord: 'the light' | 'the traffic light' }
    function analyze(resp, coordsXY, opts) {
      const units = opts.units || 'metric';
      const timing = Object.assign({}, DEFAULT_TIMING, opts.timing || {});
      const tiers = units === 'imperial' ? IMPERIAL_TIERS : (opts.tiers || DEFAULT_METRIC_TIERS);
      const res = resp.results || [];
      const names = resp.streetNames || [];
      const coords = coordsXY.map(c => [c.x, c.y]);
      const n = res.length;
      const notes = [];
      if (!n || coords.length < 2) throw new Error('The routing server returned an empty route.');

      // Distance along the drawn route.
      const cum = [0];
      for (let k = 1; k < coords.length; k++) cum[k] = cum[k - 1] + hav(coords[k - 1], coords[k]);
      const total = cum[cum.length - 1];

      // Where each segment starts in the geometry (path.x/y = the node the segment is entered at).
      const idx = [0];
      let worst = 0;
      for (let i = 1; i < n; i++) {
        const p = [res[i].path.x, res[i].path.y];
        let best = idx[i - 1], bd = Infinity;
        for (let k = idx[i - 1]; k < coords.length; k++) {
          const d = hav(coords[k], p);
          if (d < bd) { bd = d; best = k; }
          if (d < 0.5) break;
        }
        idx[i] = best;
        worst = Math.max(worst, bd);
      }
      const segStart = [], segEnd = [];
      if (worst <= 5) {
        for (let i = 0; i < n; i++) { segStart[i] = cum[idx[i]]; segEnd[i] = i + 1 < n ? cum[idx[i + 1]] : total; }
      } else {
        // Fallback: server lengths, half of the first and last segment (A and B are midpoints).
        notes.push('Could not line the segments up with the route geometry; distances use segment lengths (first and last halved).');
        let acc = 0;
        for (let i = 0; i < n; i++) {
          const len = res[i].length * (i === 0 || i === n - 1 ? 0.5 : 1);
          segStart[i] = acc; acc += len; segEnd[i] = acc;
        }
      }

      // Speed per segment (m/s) from the chosen source.
      const timeOf = r => {
        if (opts.speedSource === 'live') return r.crossTime;
        if (opts.speedSource === 'freeflow') return r.crossTimeFreeFlow ?? r.crossTimeWithoutRealTime ?? r.crossTime;
        return r.crossTimeWithoutRealTime ?? r.crossTime;
      };
      const v = [], vSrc = [];
      for (let i = 0; i < n; i++) {
        const r = res[i];
        let ms = r.length > 0 && timeOf(r) > 0 ? r.length / timeOf(r) : null;
        let src = 'route';
        if (opts.speedSource === 'limit') {
          const lim = opts.limitKmh ? opts.limitKmh(i, r) : null;
          if (lim > 0) { ms = lim / 3.6; src = 'limit'; } else src = 'route (no limit set)';
        }
        v[i] = ms; vSrc[i] = src;
      }
      // Fill segments with no usable speed from their neighbours.
      for (let i = 0; i < n; i++) if (!v[i]) v[i] = v[i - 1] || v.find(x => x) || 13.9;

      const tStart = [], tEnd = [];
      let tAcc = 0;
      for (let i = 0; i < n; i++) { tStart[i] = tAcc; tAcc += Math.max(0, segEnd[i] - segStart[i]) / v[i]; tEnd[i] = tAcc; }
      const totalTime = tAcc;

      const segAt = pos => { for (let i = 0; i < n; i++) if (pos <= segEnd[i]) return i; return n - 1; };
      const timeAt = pos => { const i = segAt(pos); return tStart[i] + Math.max(0, pos - segStart[i]) / v[i]; };
      const posAtTime = t => {
        for (let i = 0; i < n; i++) if (t <= tEnd[i]) return segStart[i] + (t - tStart[i]) * v[i];
        return segEnd[n - 1];
      };
      const speedAt = pos => { const i = segAt(pos); return { kmh: v[i] * 3.6, src: vSrc[i], seg: res[i].path.segmentId }; };
      function pointAt(pos) {
        if (pos <= 0) return coords[0];
        if (pos >= total) return coords[coords.length - 1];
        let lo = 0, hi = cum.length - 1;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= pos) lo = mid; else hi = mid; }
        const d = cum[hi] - cum[lo], f = d > 0 ? (pos - cum[lo]) / d : 0;
        return [coords[lo][0] + (coords[hi][0] - coords[lo][0]) * f, coords[lo][1] + (coords[hi][1] - coords[lo][1]) * f];
      }

      // Traffic lights on the route: the server puts a light on the segment that ends at it
      // (the light sits at a segment end, on the approach). The detachedFromActualTurn flag was
      // true for all 84 lights sampled in testing, so it is not used.
      const lightAt = res.map(r => {
        const lm = r.instruction && r.instruction.landmark;
        return lm && lm.trafficLight ? { id: String(lm.trafficLight.id), voiced: lm.includeInVoiceInstructions !== false } : null;
      });

      // ---- movements ----
      const moves = [];
      for (let i = 0; i < n; i++) {
        const ins = res[i].instruction;
        if (!ins || !ins.opcode || ins.opcode === 'NONE') continue;
        const op = ins.opcode;
        const kind = op === 'APPROACHING_DESTINATION' ? 'arrive' : /^ROUNDABOUT_EXIT/.test(op) ? 'rbexit' : 'announce';
        // Street you end up on: after a roundabout, the one past its exit.
        let out = i + 1;
        if (/^ROUNDABOUT_(?!EXIT)/.test(op)) {
          for (let j = i + 1; j < n; j++) {
            const o = res[j].instruction && res[j].instruction.opcode;
            if (o && /^ROUNDABOUT_EXIT/.test(o)) { out = j + 1; break; }
          }
        }
        const outRes = res[Math.min(out, n - 1)];
        const nm = kind === 'arrive' ? null : names[outRes.street];
        const tl = ins.landmark && ins.landmark.trafficLight;
        moves.push({
          i, op, arg: ins.arg || 0, kind,
          pos: kind === 'arrive' ? total : segEnd[i],
          segId: res[i].path.segmentId,
          name: nm || null,
          outRoadType: outRes.roadType,
          lanes: ins.laneGuidance && ins.laneGuidance.lanesRange
            ? `lanes ${ins.laneGuidance.lanesRange.fromLaneIndex + 1}-${ins.laneGuidance.lanesRange.toLaneIndex + 1} (from the left)` : null,
          light: tl ? { id: String(tl.id), voiced: ins.landmark.includeInVoiceInstructions !== false } : null,
          raw: ins,
        });
      }

      const NO_NAME = new Set(['ROUNDABOUT_STRAIGHT', 'ROUNDABOUT_U']);
      function namePart(m) {
        if (!m.name || NO_NAME.has(m.op)) return '';
        const prep = /^(KEEP|EXIT)_/.test(m.op) ? 'to' : m.outRoadType === 4 ? 'to' : 'on';
        return ` ${prep} ${m.name.replace(/^to\s+/i, '')}`;
      }
      // Official guide (Traffic Lights How-to): "at the traffic light" when the light is on the
      // segment the instruction is for; "after the traffic light" when it is up to 100 m before
      // the turn. Lanes take precedence in the early prompts, so with lanes mapped the light is
      // only added to the final call (D).
      const lightWord = opts.lightWord || 'the light';
      const lightsOn = opts.lights !== 'off';
      function lightFor(m) {
        if (m.kind !== 'announce' || /^ROUNDABOUT/.test(m.op)) return null;
        if (m.light) {
          // Same light also on an earlier route segment within 100 m: the turn comes after it.
          for (let j = m.i - 1; j >= 0 && m.pos - segEnd[j] <= 100; j--) {
            if (lightAt[j] && lightAt[j].id === m.light.id) return { how: 'after', dist: m.pos - segEnd[j], voiced: m.light.voiced, attached: true };
          }
          return { how: 'at', dist: 0, voiced: m.light.voiced, attached: true };
        }
        // No light attached by the server, but one is on the route up to 100 m before the turn.
        for (let j = m.i - 1; j >= 0 && m.pos - segEnd[j] <= 100; j--) {
          if (lightAt[j]) return { how: 'after', dist: m.pos - segEnd[j], voiced: false, attached: false };
        }
        return null;
      }
      function verb(m, initial, withLight) {
        const base = verbOf(m.op, m.arg, initial);
        const L = withLight && lightsOn && m.tl && m.tl.voiced ? m.tl : null;
        return L ? `${L.how} ${lightWord}, ${base}` : base;
      }
      const tierOf = kmh => TIER_BOUNDS.findIndex(b => kmh < b);

      const announce = moves.filter(m => m.kind === 'announce');
      announce.forEach((m, k) => {
        m.no = k + 1;
        m.tl = lightFor(m);
        const early = !m.lanes; // light in A/B/C only when no lanes are mapped
        const at = moves.indexOf(m);
        const prev = at > 0 ? moves[at - 1] : null;
        const call = { A: null, B: null, C: null, D: null, skipped: [] };
        m.call = call;
        const tM = timeAt(m.pos);
        m.tFromStart = tM;

        // Leg start: previous movement, or the end of the ramp(s) it put you on.
        let legStart = prev ? prev.pos : 0;
        let rampNote = null;
        if (prev && res[prev.i + 1] && res[prev.i + 1].roadType === 4) {
          let j = prev.i + 1, end = legStart;
          while (j < n && res[j].roadType === 4 && j < m.i + 1) { end = segEnd[j]; j++; }
          if (end < m.pos) { legStart = end; rampNote = 'A waits until you are off the ramp.'; }
        }
        const delay = prev ? timing.aDelay : 0;
        const posA = Math.min(m.pos, posAtTime(timeAt(legStart) + delay));
        const tA = timeAt(posA);

        // A
        if (tM - tA >= timing.minAtoD) {
          const dist = m.pos - posA;
          const text = dist > timing.longA
            ? `Continue straight for ${fmtMinutes(tM - tA)}${m.name ? ` to ${m.name.replace(/^to\s+/i, '')}` : ''}`
            : `In ${phraseDist(dist, units)}, ${verb(m, true, early)}${namePart(m)}`;
          call.A = { dist, pos: posA, t: tA, text: cap(text), note: rampNote || (prev ? null : 'Route start.') };
        } else {
          call.skipped.push(`A: only ${Math.round(tM - tA)} s between the previous movement and this one (needs ${timing.minAtoD} s), so only D is given.`);
        }

        // B
        if (call.A) {
          if (tM - tA - timing.bBefore >= timing.bAfterA) {
            const posB = posAtTime(tM - timing.bBefore);
            const dist = m.pos - posB;
            call.B = { dist, pos: posB, text: cap(`In ${phraseDist(dist, units)}, ${verb(m, false, early)}${namePart(m)}`) };
          } else if (tM - tA > timing.bBefore) {
            call.skipped.push(`B: A is ${fmtMinutes(tM - tA)} before this movement; B needs at least ${fmtMinutes(timing.bAfterA + timing.bBefore)} (given 5 min out, 15+ min after A).`);
          }
        }

        // "then": next movement within the window.
        const nextM = announce[k + 1];
        let thenC = '', thenD = '', sameName = false;
        if (nextM && timeAt(nextM.pos) - tM <= timing.thenWindow) {
          sameName = !!m.name && m.name === nextM.name;
          thenC = `, then ${verb(nextM)}`;
          thenD = `, then ${verb(nextM)}${namePart(nextM)}`;
          m.thenTo = nextM.no;
        }

        // C
        let chosen = null;
        for (let t = tiers.length - 1; t >= 0; t--) {
          const pos = m.pos - tiers[t];
          if (pos <= legStart) continue;
          const s = speedAt(pos);
          const lo = t ? TIER_BOUNDS[t - 1] : 0;
          if (s.kmh >= lo && s.kmh < TIER_BOUNDS[t]) { chosen = { t, d: tiers[t], pos, s }; break; }
        }
        if (!chosen) {
          const probe = Math.max(legStart, m.pos - tiers[0]);
          const s = speedAt(probe);
          const t = tierOf(s.kmh);
          chosen = { t, d: tiers[t], pos: m.pos - tiers[t], s, fallback: true };
        }
        const tierTxt = `${Math.round(chosen.s.kmh)} km/h there (${chosen.s.src}) → ${chosen.t ? TIER_BOUNDS[chosen.t - 1] : 0}${chosen.t === 3 ? '+' : `-${TIER_BOUNDS[chosen.t]}`} km/h band`;
        if (!call.A) {
          call.skipped.push(`C: needs A first. (Would be ${phraseDist(chosen.d, units)} out; ${tierTxt}.)`);
        } else if (chosen.pos <= posA) {
          call.skipped.push(`C: A was already given within ${phraseDist(chosen.d, units)} (${tierTxt}).`);
        } else if (timeAt(chosen.pos) - tA < timing.minAtoC) {
          call.skipped.push(`C: only ${Math.round(timeAt(chosen.pos) - tA)} s after A (needs ${timing.minAtoC} s; ${tierTxt}).`);
        } else {
          const tC = timeAt(chosen.pos);
          const withName = thenC ? sameName : tC - tA >= timing.cNameAfter;
          call.C = {
            dist: chosen.d, pos: chosen.pos,
            text: cap(`In ${phraseDist(chosen.d, units)}, ${verb(m, false, early)}${withName ? namePart(m) : ''}${thenC}`),
            note: tierTxt + (chosen.fallback ? ' (speed did not match any band at its own distance; used the speed nearest the junction)' : '')
              + (withName || thenC ? '' : '. Street name left out: A was under 2 minutes ago.'),
          };
        }

        // D
        const dName = thenD && sameName ? '' : namePart(m);
        call.D = { dist: 0, pos: m.pos, text: cap(`${verb(m, false, true)}${dName}${thenD}`) };
        if (m.tl) {
          const where = m.tl.how === 'at' ? 'at this junction' : `${Math.round(m.tl.dist)} m before the turn`;
          m.tlNote = !lightsOn ? `Traffic light ${where} (light wording off in Settings).`
            : !m.tl.attached ? `Traffic light ${where}, but the server did not attach it to this instruction, so it is probably not spoken.`
            : !m.tl.voiced ? `Traffic light ${where}; the server marked it not to be spoken (light guidance "None").`
            : `“${m.tl.how} ${lightWord}”: light ${where}${m.lanes ? '; lanes are mapped, so only the final call (D) mentions it' : ''}.`;
        }
      });

      // Route geometry between two distances along the route.
      function slice(p0, p1) {
        const out = [pointAt(p0)];
        for (let k = 0; k < cum.length; k++) if (cum[k] > p0 && cum[k] < p1) out.push(coords[k]);
        out.push(pointAt(p1));
        return out;
      }
      // Per segment, as WME Route Speeds shows it: speed = server length / crossing time.
      const segs = res.map((r, i) => ({
        i, id: r.path.segmentId, street: names[r.street] || null, roadType: r.roadType, len: r.length,
        start: segStart[i], end: segEnd[i],
        t: { live: r.crossTime, typical: r.crossTimeWithoutRealTime ?? r.crossTime, freeflow: r.crossTimeFreeFlow ?? null },
        light: !!lightAt[i],
      }));

      return {
        moves, announce, total, totalTime, notes, units, segs, slice,
        routeName: resp.routeName || '', serverTime: resp.totalRouteTimeWithoutRealtime ?? resp.totalRouteTime,
        pointAt, coords,
      };
    }

    return { analyze, lineMidpoint, phraseDist, verbOf, hav, DEFAULT_METRIC_TIERS, IMPERIAL_TIERS, DEFAULT_TIMING, TIER_BOUNDS };
  })();
  /* ENGINE END */

  // ---------------- WME part ----------------
  function init() {
    const sdk = PAGE.getWmeSdk({ scriptId: SCRIPT_ID, scriptName: SCRIPT_NAME });
    let ui = {};
    let plain = [];
    let routes = [];      // [{ resp, coords, r (analysis) | null, err, uid, hov, parent, color }]
    let sel = 0;          // index into routes of the route whose callouts are shown
    let ends = null;      // { a, b, from, to }
    let busyRun = false;
    let layerOk = false;

    const COLORS = ['#1a73e8', '#d93025', '#188038', '#f29900', '#9334e6', '#00838f', '#c2185b', '#5d4037', '#3949ab', '#7cb342'];
    const DEF = {
      units: 'auto', speedSource: 'typical', departIn: 0, autoRun: true, showMap: true,
      alternatives: true, showHov: true, timeType: 'HISTORIC_TIME', vehicle: 'PRIVATE',
      avoidTolls: false, avoidFreeways: false, avoidFerries: false, avoidDifficult: false, allowUturns: true,
      unpaved: 'avoidLong',
      lights: 'server', lightWord: 'the light',
      segSpeed: 'typical', segLabels: 'speed', colorBySpeed: true, showLights: true,
    };
    const settings = Object.assign({}, DEF, { tiers: Engine.DEFAULT_METRIC_TIERS.slice(), timing: Object.assign({}, Engine.DEFAULT_TIMING) });
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      if (['auto', 'metric', 'imperial'].includes(s.units)) settings.units = s.units;
      if (['typical', 'live', 'freeflow', 'limit'].includes(s.speedSource)) settings.speedSource = s.speedSource;
      if (['HISTORIC_TIME', 'TIME'].includes(s.timeType)) settings.timeType = s.timeType;
      if (['PRIVATE', 'EV', 'TAXI', 'MOTORCYCLE'].includes(s.vehicle)) settings.vehicle = s.vehicle;
      if (['allow', 'avoidLong', 'avoid'].includes(s.unpaved)) settings.unpaved = s.unpaved;
      if (['server', 'off'].includes(s.lights)) settings.lights = s.lights;
      if (['the light', 'the traffic light'].includes(s.lightWord)) settings.lightWord = s.lightWord;
      if (['typical', 'live', 'freeflow'].includes(s.segSpeed)) settings.segSpeed = s.segSpeed;
      if (['speed', 'speedtime', 'off'].includes(s.segLabels)) settings.segLabels = s.segLabels;
      if (Number.isFinite(s.departIn)) settings.departIn = s.departIn;
      for (const k of ['autoRun', 'showMap', 'alternatives', 'showHov', 'avoidTolls', 'avoidFreeways', 'avoidFerries', 'avoidDifficult', 'allowUturns', 'colorBySpeed', 'showLights']) {
        if (typeof s[k] === 'boolean') settings[k] = s[k];
      }
      if (Array.isArray(s.tiers) && s.tiers.length === 4 && s.tiers.every(x => x > 0)) settings.tiers = s.tiers;
      if (s.timing) for (const k of Object.keys(settings.timing)) if (Number.isFinite(s.timing[k])) settings.timing[k] = s.timing[k];
    } catch (e) { /* defaults */ }
    const save = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* */ } };

    function units() {
      if (settings.units !== 'auto') return settings.units;
      // The SDK has no units setting (checked: getLocale/getRegionCode/getUserSettings only);
      // WME's own preference is read from the legacy object if it is there.
      try {
        const p = PAGE.W && PAGE.W.prefs;
        const imp = p && (typeof p.get === 'function' ? p.get('isImperial') : p.attributes && p.attributes.isImperial);
        if (typeof imp === 'boolean') return imp ? 'imperial' : 'metric';
      } catch (e) { /* */ }
      return 'metric';
    }
    function fmtDist(m) {
      if (units() === 'imperial') { const ft = m / 0.3048; return ft < 1000 ? `${Math.round(ft)} ft` : `${(m / 1609.344).toFixed(2)} mi`; }
      return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2)} km`;
    }
    // Segment speed, as WME Route Speeds: 3.6 x length / time (km/h), or mph.
    const segTime = sg => (settings.segSpeed === 'live' ? sg.t.live : settings.segSpeed === 'freeflow' ? (sg.t.freeflow ?? sg.t.typical) : sg.t.typical);
    const segKmh = sg => { const t = segTime(sg); return t > 0 ? (3.6 * sg.len) / t : null; };
    const fmtSpeed = kmh => (kmh === null ? '–' : units() === 'imperial' ? `${Math.round(kmh / 1.609344)} mph` : `${Math.round(kmh)} km/h`);
    const SPEED_BANDS = [[10, '#7f0000'], [20, '#c62828'], [30, '#ef5350'], [40, '#ff7043'], [50, '#ffa726'], [60, '#ffca28'],
      [70, '#d4e157'], [80, '#9ccc65'], [90, '#43a047'], [100, '#26a69a'], [110, '#29b6f6'], [120, '#1e88e5'], [Infinity, '#5e35b1']];
    const speedColor = kmh => (kmh === null ? '#9e9e9e' : SPEED_BANDS.find(b => kmh < b[0])[1]);
    const fmtTime = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h} h ${String(m).padStart(2, '0')} min` : m ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`; };
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    function routingUrl() {
      let rc = '';
      try { rc = String(sdk.Settings.getRegionCode() || '').toLowerCase(); } catch (e) { /* */ }
      const AM = 'https://routing-livemap-am.waze.com/RoutingManager/routingRequest';
      const ROW = 'https://routing-livemap-row.waze.com/RoutingManager/routingRequest';
      if (rc === 'il') return 'https://routing-livemap-il.waze.com/RoutingManager/routingRequest';
      if (rc === 'usa' || rc === 'us' || rc === 'na') return AM;
      if (rc === 'row') return ROW;
      // Unknown code: the Americas use the "am" server.
      try { return sdk.Map.getMapCenter().lon < -30 ? AM : ROW; } catch (e) { return AM; }
    }

    // Route options, sent explicitly so results don't depend on server defaults.
    function optionsString() {
      const tf = b => (b ? 't' : 'f');
      const o = [
        `AVOID_TOLL_ROADS:${tf(settings.avoidTolls)}`,
        `AVOID_PRIMARIES:${tf(settings.avoidFreeways)}`,
        `AVOID_FERRIES:${tf(settings.avoidFerries)}`,
        `AVOID_DANGEROUS_TURNS:${tf(settings.avoidDifficult)}`,
        `ALLOW_UTURNS:${tf(settings.allowUturns)}`,
      ];
      if (settings.unpaved === 'avoid') o.push('AVOID_TRAILS:t');
      else o.push(`AVOID_LONG_TRAILS:${settings.unpaved === 'avoidLong' ? 't' : 'f'}`);
      return o.join(',');
    }

    function requestRoute(a, b) {
      const params = {
        from: `x:${a[0]} y:${a[1]}`, to: `x:${b[0]} y:${b[1]}`,
        at: Math.max(0, Math.round(settings.departIn || 0)),
        returnJSON: 'true', returnGeometries: 'true', returnInstructions: 'true',
        timeout: 60000, nPaths: settings.alternatives ? 10 : 1, clientVersion: '4.0.0',
        type: settings.timeType, vehicleType: settings.vehicle, options: optionsString(),
      };
      const url = `${routingUrl()}?${Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
      return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
          method: 'GET', url, timeout: 60000,
          onload: r => {
            if (r.status !== 200) return reject(new Error(`Routing server answered HTTP ${r.status}.`));
            try { resolve(JSON.parse(r.responseText)); } catch (e) { reject(new Error('Routing server reply was not JSON.')); }
          },
          onerror: () => reject(new Error('Could not reach the routing server.')),
          ontimeout: () => reject(new Error('Routing server timed out.')),
        });
      });
    }

    // Speed limit of a route segment in its travel direction (null if not loaded or not set).
    function limitKmh(i, r) {
      if (r.speedLimit > 0) return r.speedLimit;
      try {
        const s = sdk.DataModel.Segments.getById({ segmentId: r.path.segmentId });
        if (!s || !s.geometry) return null;
        const g = s.geometry.coordinates, p = [r.path.x, r.path.y];
        const forward = Engine.hav(g[0], p) <= Engine.hav(g[g.length - 1], p); // entered at its A end
        const lim = forward ? s.fwdSpeedLimit : s.revSpeedLimit;
        return lim > 0 ? lim : null;
      } catch (e) { return null; }
    }

    // ---------- section state (Lemon Box: this tool lives in a collapsible <details>) ----------
    const section = () => (ui.out ? ui.out.closest('details') : null);
    const sectionOpen = () => { const d = section(); return !d || d.open; };

    // ---------- map ----------
    function ensureLayer() {
      if (layerOk) return true;
      const ctx = {
        getLabel: ({ feature }) => (feature && feature.properties && feature.properties.label) || '',
        getColor: ({ feature }) => (feature && feature.properties && feature.properties.color) || '#1a73e8',
        getWidth: ({ feature }) => (feature && feature.properties && feature.properties.width) || 5,
        getOpacity: ({ feature }) => (feature && feature.properties && feature.properties.opacity) || 0.6,
        getDash: ({ feature }) => (feature && feature.properties && feature.properties.dash) || 'solid',
      };
      const rules = [
        { predicate: p => p.kind === 'route', style: { strokeColor: '${getColor}', strokeWidth: '${getWidth}', strokeOpacity: '${getOpacity}', strokeDashstyle: '${getDash}' } },
        { predicate: p => p.kind === 'move', style: { pointRadius: 8, fillColor: '#f57c00', fillOpacity: 0.9, strokeColor: '#fff', strokeWidth: 2, label: '${getLabel}', fontColor: '#fff', fontSize: '11px', fontWeight: 'bold' } },
        { predicate: p => p.kind === 'call', style: { pointRadius: 6, fillColor: '#fff', fillOpacity: 1, strokeColor: '#1a73e8', strokeWidth: 3, label: '${getLabel}', fontColor: '#0b3d91', fontSize: '11px', fontWeight: 'bold', labelYOffset: 14, labelOutlineColor: '#fff', labelOutlineWidth: 3 } },
        { predicate: (p, z) => p.kind === 'seglabel' && z >= 16, style: { pointRadius: 0, fillOpacity: 0, strokeOpacity: 0, label: '${getLabel}', fontColor: '#111', fontSize: '10px', fontWeight: 'bold', labelOutlineColor: '#fff', labelOutlineWidth: 3 } },
        { predicate: (p, z) => p.kind === 'seglabel' && z < 16, style: { pointRadius: 0, fillOpacity: 0, strokeOpacity: 0 } },
        { predicate: p => p.kind === 'light', style: { pointRadius: 5, fillColor: '#d32f2f', fillOpacity: 1, strokeColor: '#212121', strokeWidth: 2 } },
        { predicate: p => p.kind === 'end', style: { pointRadius: 9, fillColor: '#2e7d32', fillOpacity: 1, strokeColor: '#fff', strokeWidth: 2, label: '${getLabel}', fontColor: '#fff', fontSize: '12px', fontWeight: 'bold' } },
      ];
      try {
        sdk.Map.addLayer({ layerName: LAYER, styleContext: ctx, styleRules: rules });
        layerOk = true;
      } catch (e) {
        try {
          sdk.Map.addLayer({ layerName: LAYER, styleRules: rules.map(r => ({ predicate: r.predicate, style: Object.fromEntries(Object.entries(r.style).filter(([, v]) => !String(v).includes('${'))) })) });
          layerOk = true;
        } catch (e2) { console.warn(`${SCRIPT_NAME}: map layer unavailable`, e2); }
      }
      return layerOk;
    }
    function clearMap() { if (layerOk) try { sdk.Map.removeAllFeaturesFromLayer({ layerName: LAYER }); } catch (e) { /* */ } }
    function setLayerVisible(v) { if (layerOk) try { sdk.Map.setLayerVisibility({ layerName: LAYER, visibility: v }); } catch (e) { /* */ } }
    // Take the layer off the map altogether when nothing is drawn.
    function dropLayer() {
      if (!layerOk) return;
      try { sdk.Map.removeLayer({ layerName: LAYER }); } catch (e) { clearMap(); return; }
      layerOk = false;
    }
    // Let clicks through our drawing to WME's own layers. OpenLayers gives each vector layer its own
    // full-map <div>/<svg>; a script layer stacked above the roads layer would otherwise catch the
    // clicks meant for segments. Our features are display-only, so none of them needs the mouse.
    function passThrough(layerName, featureId) {
      const apply = () => {
        let el = null;
        try { el = sdk.Map.getFeatureDomElement({ layerName, featureId }); } catch (e) { /* */ }
        if (!el || !el.style) return false;
        el.style.pointerEvents = 'none';
        const svg = el.ownerSVGElement;
        if (svg) svg.style.pointerEvents = 'none';
        const div = (el.closest && el.closest('.olLayerDiv')) || (svg && svg.parentElement) || null;
        if (div && div.style) div.style.pointerEvents = 'none';
        return true;
      };
      if (!apply()) setTimeout(apply, 0);
    }

    function drawMap() {
      if (!settings.showMap || !ends || !routes.length || !sectionOpen()) { dropLayer(); return; }
      clearMap();
      if (!ensureLayer()) return;
      const f = [];
      let id = 0;
      const pt = (c, props) => f.push({ id: `rc${id++}`, type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: props });
      // Other routes first (thin), the chosen one last (thick, on top).
      const order = routes.map((x, i) => i).filter(i => visible(routes[i]) && i !== sel).concat(sel);
      for (const i of order) {
        const rt = routes[i];
        if (!rt.r) continue;
        if (i === sel && settings.colorBySpeed) continue; // drawn segment by segment below
        f.push({ id: `rc${id++}`, type: 'Feature', geometry: { type: 'LineString', coordinates: rt.r.coords },
          properties: { kind: 'route', color: rt.color, width: i === sel ? 8 : 4, opacity: i === sel ? 0.85 : 0.45, dash: rt.hov ? 'dash' : 'solid' } });
      }
      const r = routes[sel] && routes[sel].r;
      if (r) {
        for (const sg of r.segs) {
          if (sg.end - sg.start < 0.5) continue;
          const mid = r.pointAt((sg.start + sg.end) / 2);
          if (settings.colorBySpeed) {
            f.push({ id: `rc${id++}`, type: 'Feature', geometry: { type: 'LineString', coordinates: r.slice(sg.start, sg.end) },
              properties: { kind: 'route', color: speedColor(segKmh(sg)), width: 8, opacity: 0.9, dash: routes[sel].hov ? 'dash' : 'solid' } });
          }
          if (settings.segLabels !== 'off') {
            const kmh = segKmh(sg);
            const label = kmh === null ? '' : `${units() === 'imperial' ? Math.round(kmh / 1.609344) : Math.round(kmh)}${settings.segLabels === 'speedtime' ? ` · ${segTime(sg)}s` : ''}`;
            pt(mid, { kind: 'seglabel', label });
          }
          if (settings.showLights && sg.light) pt(r.pointAt(sg.end), { kind: 'light' });
        }
        for (const m of r.announce) {
          for (const L of ['A', 'B', 'C']) if (m.call[L]) pt(r.pointAt(m.call[L].pos), { kind: 'call', label: `${m.no}${L}` });
          pt(r.pointAt(m.pos), { kind: 'move', label: String(m.no) });
        }
      }
      pt(ends.a, { kind: 'end', label: 'A' });
      pt(ends.b, { kind: 'end', label: 'B' });
      try { sdk.Map.addFeaturesToLayer({ layerName: LAYER, features: f }); }
      catch (e) { for (const x of f) try { sdk.Map.addFeatureToLayer({ layerName: LAYER, feature: x }); } catch (e2) { /* */ } }
      if (f.length) passThrough(LAYER, f[0].id);
    }

    // ---------- run ----------
    function setStatus(t) { ui.status.textContent = t; }
    const visible = rt => !rt.hov || settings.showHov;

    function selectedTwo() {
      let s = null;
      try { s = sdk.Editing.getSelection(); } catch (e) { /* */ }
      if (!s || s.objectType !== 'segment' || !s.ids || s.ids.length !== 2) return null;
      const segs = [s.ids[0], s.ids[s.ids.length - 1]].map(id => sdk.DataModel.Segments.getById({ segmentId: id }));
      if (segs.some(x => !x || !x.geometry)) return null;
      return segs;
    }

    function analyzeAll() {
      for (const rt of routes) {
        try {
          rt.r = Engine.analyze(rt.resp, rt.coords, { units: units(), speedSource: settings.speedSource, limitKmh, tiers: settings.tiers, timing: settings.timing, lights: settings.lights, lightWord: settings.lightWord });
          rt.err = null;
        } catch (e) { rt.r = null; rt.err = e.message; }
      }
    }

    async function run(reuse) {
      if (busyRun) return;
      if (!reuse) {
        const segs = selectedTwo();
        if (!segs) return setStatus('Select exactly two segments (Ctrl+click the second), then click Route.');
        ends = { a: Engine.lineMidpoint(segs[0].geometry.coordinates), b: Engine.lineMidpoint(segs[1].geometry.coordinates), from: segs[0].id, to: segs[1].id };
      }
      if (!ends) return setStatus('Select two segments first.');
      busyRun = true;
      ui.run.disabled = true;
      setStatus(`Asking the routing server for ${ends.from} → ${ends.to}…`);
      try {
        const j = await requestRoute(ends.a, ends.b);
        if (j.error) throw new Error(String(j.error).replace('|', ' — '));
        const list = j.alternatives ? j.alternatives.map(x => ({ resp: x.response, coords: x.coords }))
          : j.response ? [{ resp: j.response, coords: j.coords }] : [];
        if (!list.length) throw new Error('Unexpected reply from the routing server.');
        // Server order is kept. HOV variants (hovIndex = uid of their parent) are listed under their parent.
        const main = list.filter(x => x.resp.hovIndex === undefined || x.resp.hovIndex === -1);
        const hov = list.filter(x => !(x.resp.hovIndex === undefined || x.resp.hovIndex === -1));
        routes = [];
        main.forEach((x, k) => {
          routes.push({ ...x, uid: x.resp.uid, hov: false, no: k + 1, color: COLORS[k % COLORS.length] });
          hov.filter(h => h.resp.hovIndex === x.resp.uid).forEach(h => routes.push({ ...h, uid: h.resp.uid, hov: true, no: k + 1, color: COLORS[k % COLORS.length] }));
        });
        hov.filter(h => !main.some(x => x.resp.uid === h.resp.hovIndex)).forEach(h => routes.push({ ...h, uid: h.resp.uid, hov: true, no: '?', color: '#777' }));
        sel = 0;
        analyzeAll();
        renderAll();
        drawMap();
        const nMain = routes.filter(x => !x.hov).length, nHov = routes.length - nMain;
        setStatus(`${nMain} route${nMain === 1 ? '' : 's'}${nHov ? ` + ${nHov} HOV variant${nHov === 1 ? '' : 's'}` : ''} from the server. Click a route to see its callouts.`);
      } catch (e) {
        console.error(e);
        setStatus(`Failed: ${e.message}`);
      } finally {
        busyRun = false;
        ui.run.disabled = false;
      }
    }

    // Re-run the analysis only (no new request) after a display setting changes.
    function reanalyze() { if (!routes.length) return; analyzeAll(); renderAll(); drawMap(); }

    const SPEED_LABEL = { typical: 'typical (historic) route speed', live: 'live route speed', freeflow: 'free-flow route speed', limit: 'speed limit (route speed where none is set)' };

    function routeTags(rt) {
      const p = rt.resp, t = [];
      for (const x of p.routeType || []) t.push(x);
      for (const x of p.routeAttr || []) {
        if (x === 'Toll') t.push(p.tollPrice ? `Toll ${Number(p.tollPrice).toFixed(2)}` : 'Toll');
        else if (x === 'HOV') t.push(`HOV${p.minPassengers ? ` ${p.minPassengers}+` : ''}`);
        else t.push(x);
      }
      if ((p.requiredPermits || []).length) t.push(`Permit: ${p.requiredPermits.join(', ')}`);
      return t;
    }

    function renderAll() {
      plain = [];
      const out = [];
      const line = (html, text) => { out.push(html); plain.push(text); };
      line(`<div style="font-size:11px;color:#555">Segment ${ends.from} → ${ends.to} · options: ${esc(describeOptions())}</div>`,
        `Segment ${ends.from} -> ${ends.to} · ${describeOptions()}`);
      // Route list
      line('<div style="margin:6px 0 2px;font-weight:bold">Routes offered by the server (server order)</div>', '\nRoutes offered by the server (server order):');
      routes.forEach((rt, i) => {
        if (!visible(rt)) return;
        const p = rt.resp;
        const tTyp = p.totalRouteTimeWithoutRealtime ?? p.totalRouteTime, tLive = p.totalRouteTime;
        const dist = rt.r ? rt.r.total : (p.results || []).reduce((s, x) => s + x.length, 0);
        const nIns = rt.r ? rt.r.announce.length : '?';
        const tags = routeTags(rt);
        const label = rt.hov ? `${rt.no} HOV` : String(rt.no);
        line(`<div class="rc-route" data-i="${i}" style="margin:3px 0 0 ${rt.hov ? 14 : 0}px;padding:4px 6px;border:2px solid ${i === sel ? rt.color : '#ddd'};border-radius:5px;cursor:pointer;background:${i === sel ? '#f4f8ff' : '#fff'}">
          <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${rt.color};margin-right:5px${rt.hov ? ';opacity:.6' : ''}"></span>
          <b>${esc(label)}.</b> ${esc(p.routeName || '(no name)')}
          <div style="font-size:11px;color:#555">${fmtTime(tTyp)} typical${Math.abs(tLive - tTyp) >= 30 ? ` · ${fmtTime(tLive)} now` : ''} · ${fmtDist(dist)} · ${nIns} instruction${nIns === 1 ? '' : 's'}${tags.length ? ` · ${esc(tags.join(' · '))}` : ''}${rt.err ? ` · <span style="color:#c62828">${esc(rt.err)}</span>` : ''}</div></div>`,
        `${i === sel ? '>' : ' '} ${label}. ${p.routeName || ''} — ${fmtTime(tTyp)} typical${Math.abs(tLive - tTyp) >= 30 ? `, ${fmtTime(tLive)} now` : ''}, ${fmtDist(dist)}, ${nIns} instructions${tags.length ? `, ${tags.join(', ')}` : ''}`);
      });
      const hiddenHov = routes.filter(x => x.hov).length;
      if (hiddenHov && !settings.showHov) line(`<div style="font-size:11px;color:#777;margin-top:2px">${hiddenHov} HOV variant(s) hidden (Settings).</div>`, '');

      const rt = routes[sel];
      if (rt && rt.r) renderCallouts(rt, line, out);
      line(`<div style="margin-top:10px;font-size:11px;color:#777">Routes and instructions: Waze routing server (the app usually shows only a few of these). Callout distances: simulated from the Wazeopedia TTS rules${units() === 'metric' ? '; metric C distances are estimates (Settings)' : ''}. Real callouts depend on the driver's actual speed and position.</div>`,
        '\nRoutes and instructions from the Waze routing server. Callout positions simulated from Wazeopedia "Audible instructions" (TTS).');

      ui.out.innerHTML = out.join('');
      ui.out.querySelectorAll('.rc-route').forEach(el => el.addEventListener('click', () => {
        sel = Number(el.dataset.i);
        renderAll();
        drawMap();
      }));
      ui.out.querySelectorAll('.rc-seg').forEach(el => el.addEventListener('click', () => {
        const r = routes[sel] && routes[sel].r;
        const sg = r && r.segs[Number(el.dataset.k)];
        if (!sg) return;
        const [lon, lat] = r.pointAt((sg.start + sg.end) / 2);
        sdk.Map.setMapCenter({ lonLat: { lon, lat }, zoomLevel: Math.max(sdk.Map.getZoomLevel(), 17) });
      }));
      ui.out.querySelectorAll('.rc-move').forEach(el => el.addEventListener('click', () => {
        const r = routes[sel] && routes[sel].r;
        const m = r && r.announce.find(x => x.no === Number(el.dataset.no));
        if (!m) return;
        const [lon, lat] = r.pointAt(m.pos);
        sdk.Map.setMapCenter({ lonLat: { lon, lat }, zoomLevel: Math.max(sdk.Map.getZoomLevel(), 17) });
      }));
    }

    function renderCallouts(rt, line, out) {
      const r = rt.r;
      const name = `${rt.hov ? `${rt.no} HOV` : rt.no}. ${rt.resp.routeName || ''}`;
      line(`<div style="margin-top:10px;padding-top:6px;border-top:2px solid ${rt.color};font-weight:bold">Callouts — route ${esc(name)}</div>`, `\nCallouts — route ${name}`);
      line(`<div style="font-size:11px;color:#555">${fmtDist(r.total)} · ${fmtTime(r.totalTime)} at ${SPEED_LABEL[settings.speedSource]}</div>`,
        `${fmtDist(r.total)} · ${fmtTime(r.totalTime)} (${SPEED_LABEL[settings.speedSource]})`);
      for (const n of r.notes) line(`<div style="color:#b36b00">${esc(n)}</div>`, `Note: ${n}`);
      if (!r.announce.length) line('<div style="margin-top:6px">No instructions: the route goes straight through every junction (no turn, keep or exit is announced).</div>', 'No instructions on this route.');

      for (const m of r.moves) {
        if (m.kind === 'rbexit') {
          line(`<div style="margin:4px 0 0 14px;color:#666">↳ ${esc(Engine.verbOf(m.op, m.arg))} (${esc(m.op)}) · ${fmtDist(m.pos)} from A</div>`,
            `   -> ${Engine.verbOf(m.op, m.arg)} (${m.op}) at ${fmtDist(m.pos)}`);
          continue;
        }
        if (m.kind === 'arrive') {
          line(`<div style="margin-top:8px;color:#2e7d32;font-weight:bold">■ Destination (B) · ${fmtDist(m.pos)}</div>`, `Destination at ${fmtDist(m.pos)}`);
          continue;
        }
        const c = m.call;
        const extras = [m.op + (m.arg ? ` ${m.arg}` : ''), m.lanes, m.tl ? (m.tl.how === 'at' ? 'light at this junction' : `light ${Math.round(m.tl.dist)} m before`) : null, `segment ${m.segId}`].filter(Boolean).join(' · ');
        line(`<div class="rc-move" data-no="${m.no}" style="margin-top:10px;padding:5px;border-left:4px solid #f57c00;background:#fff8f0;cursor:pointer" title="Centre the map on this junction">
          <div style="font-weight:bold">${m.no}. ${esc(c.D.text.split(', then')[0])}</div>
          <div style="font-size:11px;color:#555">${fmtDist(m.pos)} from A · ${fmtTime(m.tFromStart)} · ${esc(extras)}</div></div>`,
        `\n${m.no}. ${c.D.text.split(', then')[0]}  [${fmtDist(m.pos)} from A, ${extras}]`);
        const row = (L, dist, text, note, color) => {
          line(`<div style="margin:3px 0 0 8px"><span style="display:inline-block;min-width:16px;font-weight:bold;color:${color}">${L}</span>
            <span style="display:inline-block;min-width:66px">${dist}</span> “${esc(text)}”${note ? `<div style="margin-left:86px;font-size:11px;color:#777">${esc(note)}</div>` : ''}</div>`,
          `   ${L}  ${dist.padEnd(10)} "${text}"${note ? `  (${note})` : ''}`);
        };
        if (c.A) row('A', `${fmtDist(c.A.dist)} out`, c.A.text, c.A.note, '#1a73e8');
        if (c.B) row('B', `${fmtDist(c.B.dist)} out`, c.B.text, null, '#1a73e8');
        if (c.C) row('C', `${fmtDist(c.C.dist)} out`, c.C.text, c.C.note, '#1a73e8');
        row('D', 'at junction', c.D.text, null, '#f57c00');
        for (const s of c.skipped) line(`<div style="margin:2px 0 0 8px;font-size:11px;color:#999">✕ ${esc(s)}</div>`, `   x ${s}`);
        if (m.tlNote) line(`<div style="margin:2px 0 0 8px;font-size:11px;color:#b71c1c">🚦 ${esc(m.tlNote)}</div>`, `   light: ${m.tlNote}`);
      }

      // Segment speeds, as WME Route Speeds shows them.
      const SRC = { typical: 'typical', live: 'live', freeflow: 'free-flow' }[settings.segSpeed];
      plain.push(`\nSegment speeds (${SRC} times): #, segment, street, length, time, speed`);
      const rows = r.segs.map((sg, k) => {
        const kmh = segKmh(sg), t = segTime(sg);
        plain.push(`   ${String(k + 1).padStart(3)}  ${String(sg.id).padEnd(10)} ${(sg.street || '(no name)').slice(0, 28).padEnd(28)} ${String(sg.len).padStart(5)} m ${String(t).padStart(4)} s  ${fmtSpeed(kmh)}${sg.light ? '  light' : ''}`);
        return `<tr class="rc-seg" data-k="${k}" style="cursor:pointer"><td>${k + 1}</td><td>${esc(sg.street || '(no name)')}${sg.light ? ' 🚦' : ''}</td>
          <td style="text-align:right">${fmtDist(sg.len)}</td><td style="text-align:right">${t ?? '–'} s</td>
          <td style="text-align:right;font-weight:bold;color:#fff;background:${speedColor(kmh)};padding:0 4px">${fmtSpeed(kmh)}</td></tr>`;
      });
      out.push(`<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:bold">Segment speeds (${r.segs.length} segments, ${SRC} times)</summary>
        <table style="width:100%;font-size:11px;border-collapse:collapse;margin-top:4px"><tr style="color:#555"><th>#</th><th style="text-align:left">Street</th><th>Length</th><th>Time</th><th>Speed</th></tr>${rows.join('')}</table></details>`);
    }

    function describeOptions() {
      const o = [settings.timeType === 'TIME' ? 'fastest, no history' : 'fastest', { PRIVATE: 'private car', EV: 'electric', TAXI: 'taxi', MOTORCYCLE: 'motorcycle' }[settings.vehicle]];
      if (settings.avoidTolls) o.push('avoid tolls');
      if (settings.avoidFreeways) o.push('avoid freeways');
      if (settings.avoidFerries) o.push('avoid ferries');
      if (settings.avoidDifficult) o.push('avoid difficult turns');
      if (!settings.allowUturns) o.push('no U-turns');
      o.push({ allow: 'unpaved allowed', avoidLong: 'avoid long unpaved', avoid: 'avoid unpaved' }[settings.unpaved]);
      if (settings.departIn) o.push(`depart in ${settings.departIn} min`);
      if (!settings.alternatives) o.push('one route only');
      return o.join(', ');
    }

    // ---------- UI ----------
    async function buildTab() {
      const { tabLabel, tabPane } = await sdk.Sidebar.registerScriptTab();
      tabLabel.textContent = 'Callouts';
      tabLabel.title = SCRIPT_NAME;
      const tierInputs = [0, 1, 2, 3].map(t => `<label style="display:block">${t ? Engine.TIER_BOUNDS[t - 1] : 0}${t === 3 ? '+' : `–${Engine.TIER_BOUNDS[t]}`} km/h:
        <input type="number" class="rc-tier" data-t="${t}" min="50" step="50" style="width:70px"> m</label>`).join('');
      const timingFields = [
        ['aDelay', 'A: seconds after the previous movement'], ['minAtoD', 'A: minimum seconds before the movement'],
        ['minAtoC', 'C: minimum seconds after A'], ['thenWindow', '"then": next movement within (s)'],
      ].map(([k, t]) => `<label style="display:block">${t} <input type="number" class="rc-timing" data-k="${k}" min="0" step="1" style="width:55px"></label>`).join('');
      const chk = (id, text, cls = 'rc-opt') => `<label style="display:block"><input type="checkbox" class="${cls}" data-k="${id}"> ${text}</label>`;
      tabPane.innerHTML = `
        <div style="padding:8px;font-size:13px">
          <h4 style="margin:0 0 6px">${SCRIPT_NAME} <small>v${VERSION}</small></h4>
          <p style="margin:0 0 8px">Select two segments (Ctrl+click). Lists every route the routing server offers, each turn instruction on it, and where the app announces it. Nothing is edited.</p>
          <button id="rc-run" class="waze-btn waze-btn-small waze-btn-blue">Route selected segments</button>
          <button id="rc-clear" class="waze-btn waze-btn-small waze-btn-white">Clear</button>
          <button id="rc-copy" class="waze-btn waze-btn-small waze-btn-white">Copy</button>
          <label style="display:block;margin-top:6px"><input type="checkbox" id="rc-auto"> Route automatically when two segments are selected</label>
          <label style="display:block"><input type="checkbox" id="rc-map"> Draw routes and callout points on the map</label>
          <details style="margin-top:6px"><summary>Route options</summary>
            <div style="margin:4px 0">
              ${chk('alternatives', 'Ask for alternative routes')}
              ${chk('showHov', 'Show HOV variants')}
              <label style="display:block">Route type <select id="rc-timetype"><option value="HISTORIC_TIME">Fastest</option><option value="TIME">Fastest (no history)</option></select></label>
              <label style="display:block">Vehicle <select id="rc-vehicle"><option value="PRIVATE">Private</option><option value="EV">Electric</option><option value="TAXI">Taxi</option><option value="MOTORCYCLE">Motorcycle</option></select></label>
              ${chk('avoidTolls', 'Avoid toll roads')}
              ${chk('avoidFreeways', 'Avoid freeways')}
              ${chk('avoidFerries', 'Avoid ferries')}
              ${chk('avoidDifficult', 'Avoid difficult turns')}
              ${chk('allowUturns', 'Allow U-turns')}
              <label style="display:block">Unpaved roads <select id="rc-unpaved"><option value="allow">Allow</option><option value="avoidLong">Avoid long ones</option><option value="avoid">Avoid</option></select></label>
              <label style="display:block">Depart in <input type="number" id="rc-depart" min="0" max="10080" step="15" style="width:65px"> min</label>
            </div>
          </details>
          <details style="margin-top:4px"><summary>Segment speeds (like Route Speeds)</summary>
            <div style="margin:4px 0">
              <label style="display:block">Times <select id="rc-segspeed"><option value="typical">Typical (historic)</option><option value="live">Live (with traffic)</option><option value="freeflow">Free-flow</option></select></label>
              <label style="display:block">Map labels <select id="rc-seglabels"><option value="speed">Speed</option><option value="speedtime">Speed · time</option><option value="off">Off</option></select></label>
              <div style="font-size:11px;color:#666">Labels show from zoom 16; km/h or mph follows the Units setting.</div>
              ${chk('colorBySpeed', 'Colour the chosen route by speed', 'rc-disp')}
              ${chk('showLights', 'Mark traffic lights on the route', 'rc-disp')}
            </div>
          </details>
          <details style="margin-top:4px"><summary>Callout settings</summary>
            <div style="margin:4px 0">
              <label style="display:block">Units <select id="rc-units"><option value="auto">Same as WME</option><option value="metric">Metric</option><option value="imperial">Imperial</option></select></label>
              <label style="display:block">Speed for C <select id="rc-speed">
                <option value="typical">Typical route speed (historic)</option><option value="live">Live route speed</option>
                <option value="freeflow">Free-flow route speed</option><option value="limit">Speed limit</option></select></label>
              <label style="display:block">Traffic lights <select id="rc-lights"><option value="server">Say "at / after the light"</option><option value="off">Leave out</option></select></label>
              <label style="display:block">Light wording <select id="rc-lightword"><option value="the light">"the light" (US English)</option><option value="the traffic light">"the traffic light"</option></select></label>
            </div>
            <div style="margin:6px 0 2px;font-weight:bold">Metric C distances (estimates)</div>
            <div style="font-size:11px;color:#666;margin-bottom:2px">Wazeopedia only documents imperial (1000 ft, ½ mi, 1 mi, 2 mi). Adjust to what you hear when driving.</div>
            ${tierInputs}
            <div style="margin:6px 0 2px;font-weight:bold">Timing (estimates)</div>
            ${timingFields}
          </details>
          <button id="rc-reset" class="waze-btn waze-btn-small waze-btn-white" style="margin-top:4px">Reset all settings</button>
          <div id="rc-status" style="margin-top:8px;font-style:italic"></div>
          <div id="rc-out" style="margin-top:6px;max-height:650px;overflow:auto"></div>
        </div>`;
      const q = s => tabPane.querySelector(s);
      ui = { run: q('#rc-run'), clear: q('#rc-clear'), copy: q('#rc-copy'), auto: q('#rc-auto'), map: q('#rc-map'),
        units: q('#rc-units'), speed: q('#rc-speed'), depart: q('#rc-depart'), reset: q('#rc-reset'),
        timeType: q('#rc-timetype'), vehicle: q('#rc-vehicle'), unpaved: q('#rc-unpaved'),
        segSpeed: q('#rc-segspeed'), segLabels: q('#rc-seglabels'), lights: q('#rc-lights'), lightWord: q('#rc-lightword'),
        status: q('#rc-status'), out: q('#rc-out') };

      const fill = () => {
        ui.auto.checked = settings.autoRun; ui.map.checked = settings.showMap;
        ui.units.value = settings.units; ui.speed.value = settings.speedSource; ui.depart.value = settings.departIn;
        ui.timeType.value = settings.timeType; ui.vehicle.value = settings.vehicle; ui.unpaved.value = settings.unpaved;
        tabPane.querySelectorAll('.rc-opt, .rc-disp').forEach(el => { el.checked = !!settings[el.dataset.k]; });
        ui.segSpeed.value = settings.segSpeed; ui.segLabels.value = settings.segLabels;
        ui.lights.value = settings.lights; ui.lightWord.value = settings.lightWord;
        tabPane.querySelectorAll('.rc-tier').forEach(el => { el.value = settings.tiers[+el.dataset.t]; });
        tabPane.querySelectorAll('.rc-timing').forEach(el => { el.value = settings.timing[el.dataset.k]; });
      };
      fill();
      // Route options need a new request; callout settings only a re-analysis.
      const routeChanged = () => { save(); if (ends) run(true); };
      const calloutChanged = () => { save(); reanalyze(); };
      ui.auto.addEventListener('change', () => { settings.autoRun = ui.auto.checked; save(); });
      ui.map.addEventListener('change', () => { settings.showMap = ui.map.checked; save(); drawMap(); });
      tabPane.querySelectorAll('.rc-opt').forEach(el => el.addEventListener('change', () => {
        settings[el.dataset.k] = el.checked;
        if (el.dataset.k === 'showHov') {
          if (!settings.showHov && routes[sel] && routes[sel].hov) sel = routes.findIndex(x => !x.hov);
          save(); if (routes.length) { renderAll(); drawMap(); }
        } else routeChanged();
      }));
      ui.timeType.addEventListener('change', () => { settings.timeType = ui.timeType.value; routeChanged(); });
      ui.vehicle.addEventListener('change', () => { settings.vehicle = ui.vehicle.value; routeChanged(); });
      ui.unpaved.addEventListener('change', () => { settings.unpaved = ui.unpaved.value; routeChanged(); });
      ui.depart.addEventListener('change', () => { const v = parseInt(ui.depart.value, 10); settings.departIn = Number.isFinite(v) && v >= 0 ? Math.min(v, 10080) : 0; ui.depart.value = settings.departIn; routeChanged(); });
      ui.units.addEventListener('change', () => { settings.units = ui.units.value; calloutChanged(); });
      // Display-only settings: redraw without re-analysing.
      const displayChanged = () => { save(); if (routes.length) { renderAll(); drawMap(); } };
      tabPane.querySelectorAll('.rc-disp').forEach(el => el.addEventListener('change', () => { settings[el.dataset.k] = el.checked; displayChanged(); }));
      ui.segSpeed.addEventListener('change', () => { settings.segSpeed = ui.segSpeed.value; displayChanged(); });
      ui.segLabels.addEventListener('change', () => { settings.segLabels = ui.segLabels.value; displayChanged(); });
      ui.lights.addEventListener('change', () => { settings.lights = ui.lights.value; calloutChanged(); });
      ui.lightWord.addEventListener('change', () => { settings.lightWord = ui.lightWord.value; calloutChanged(); });
      ui.speed.addEventListener('change', () => { settings.speedSource = ui.speed.value; calloutChanged(); });
      tabPane.querySelectorAll('.rc-tier').forEach(el => el.addEventListener('change', () => {
        const v = parseFloat(el.value);
        if (v > 0) settings.tiers[+el.dataset.t] = v; else el.value = settings.tiers[+el.dataset.t];
        calloutChanged();
      }));
      tabPane.querySelectorAll('.rc-timing').forEach(el => el.addEventListener('change', () => {
        const v = parseFloat(el.value);
        if (v >= 0) settings.timing[el.dataset.k] = v; else el.value = settings.timing[el.dataset.k];
        calloutChanged();
      }));
      ui.reset.addEventListener('click', () => {
        Object.assign(settings, DEF, { tiers: Engine.DEFAULT_METRIC_TIERS.slice(), timing: Object.assign({}, Engine.DEFAULT_TIMING) });
        fill(); routeChanged();
      });
      ui.run.addEventListener('click', () => run(false));
      ui.clear.addEventListener('click', () => { dropLayer(); routes = []; ends = null; plain = []; ui.out.innerHTML = ''; setStatus(''); });
      ui.copy.addEventListener('click', async () => {
        if (!plain.length) return setStatus('Nothing to copy yet.');
        try { await navigator.clipboard.writeText(plain.join('\n')); setStatus('Copied.'); }
        catch (e) { setStatus('Could not copy (browser blocked clipboard access).'); }
      });

      // In Lemon Box: take the drawn routes off the map while this section is folded away.
      const d = section();
      if (d) d.addEventListener('toggle', () => drawMap());

      let selTimer = null;
      sdk.Events.on({
        eventName: 'wme-selection-changed',
        eventHandler: () => {
          if (!settings.autoRun || !sectionOpen()) return;
          clearTimeout(selTimer);
          selTimer = setTimeout(() => { if (selectedTwo()) run(false); }, 300);
        },
      });
      setStatus('Select two segments to start.');
    }

    const start = () => buildTab().catch(e => console.error(`${SCRIPT_NAME}: could not build tab`, e));
    if (sdk.State.isReady && sdk.State.isReady()) start();
    else sdk.Events.once({ eventName: 'wme-ready' }).then(start);
  }

  (function waitForSdk() {
    if (PAGE.SDK_INITIALIZED) PAGE.SDK_INITIALIZED.then(init);
    else setTimeout(waitForSdk, 250);
  })();
})();
});

// ═════════════════════════════════════════════════════════════════════════════════════════════
// TOOL: PLR U-turn Tester v0.1.0 (suggested from R4) — verbatim from wme-plr-uturn-tester.user.js (header removed)
// ═════════════════════════════════════════════════════════════════════════════════════════════
LEMONBOX.run("wme-plr-uturn-tester", function (window, unsafeWindow) {

/* How it works (v0.1.0)
 * The question: a driver is on parking lot road segment S, heading toward node N, and wants to
 * get to the exit (segment D). Would a U-turn at N save a meaningful amount of time compared
 * with driving on around the lot? In Canada U-turns are generally not mapped on PLRs, except
 * where they really help (street-corner gas stations, for example). This gives a number for it.
 *
 * Select S first, then Ctrl+click D. N is the end of S farther from D (or pick the A or B end).
 * Times are measured from P, the midpoint of S, with the driver facing N.
 *
 * WITH the U-turn (estimate):  P -> N, U-turn, N -> back along S, then the server's route on to D.
 *   1. The routing server is asked for P -> D. It may start either way along S, so the reply
 *      shows which end it leaves by. If it leaves by M (the other end), that route is what a
 *      driver gets after turning around: time = 2 x (half of S) + U-turn cost + route time.
 *   2. If it leaves by N, the fastest way to D already goes through N, so a U-turn would not be
 *      used: the verdict is "Not needed".
 *   The U-turn cost is a setting (default 20 s, an ESTIMATE: Waze does not publish its U-turn
 *   penalty). The server cannot route a U-turn that is not on the live map, which is why this
 *   side is estimated locally.
 *
 * WITHOUT the U-turn (routing server): the driver must carry on through N.
 *   For each segment E that S may turn into at N (turn arrow allowed, direction allowed), the
 *   server is asked for midpoint(E) -> D. Again the server may set off either way along E. If it
 *   sets off away from N, that is a real route: time = half of S + half of E + route time. If it
 *   sets off back toward N (a U-turn the driver cannot make), the search moves one segment on:
 *   the segments E may turn into at its far end are tried the same way (up to 3 segments deep,
 *   at most "max requests" requests). A dead end on the way counts as a dead-end U-turn (Waze
 *   allows those) at the same U-turn cost. The fastest of these is the way around.
 *   Turn delays at the junctions inside the lot are not included on either side.
 *
 * VERDICT: saving = without - with. "Worth mapping" when the saving is at least the seconds AND
 * the percent thresholds (defaults 30 s and 25 %); "Borderline" when only one is met; otherwise
 * "Not worth it". Thresholds are settings.
 *
 * Turn arrows and directions are read from WME (so unsaved edits count); routes come from the
 * live map, which only changes after edits are saved and the map updates. To confirm after
 * mapping a U-turn, save, wait for the map update, then route through it with Route Callouts.
 * Nothing on the map is edited or saved. The routes compared are drawn on a map layer.
 */

(function () {
  'use strict';

  const PAGE = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const SCRIPT_ID = 'wme-plr-uturn-tester';
  const SCRIPT_NAME = 'PLR U-turn Tester';
  const VERSION = '0.1.0';
  const SETTINGS_KEY = 'wme-plr-uturn-tester-settings';
  const LAYER = 'wme_plr_uturn_tester';
  const PLR = 20; // road type: parking lot road

  /* ENGINE START (no WME dependencies, so it can be tested on its own) */
  const Engine = (() => {
    const toRad = d => (d * Math.PI) / 180;
    function hav(a, b) {
      const R = 6371008.8;
      const dLat = toRad(b[1] - a[1]), dLon = toRad(b[0] - a[0]);
      const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
      return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
    }
    function lineLength(coords) {
      let t = 0;
      for (let i = 1; i < coords.length; i++) t += hav(coords[i - 1], coords[i]);
      return t;
    }
    function lineMidpoint(coords) {
      let half = lineLength(coords) / 2;
      for (let i = 1; i < coords.length; i++) {
        const d = hav(coords[i - 1], coords[i]);
        if (half <= d && d > 0) {
          const f = half / d;
          return [coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * f, coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * f];
        }
        half -= d;
      }
      return coords[0];
    }
    const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

    // Time of one server route. The first and last segments are only partly driven (the route
    // starts and ends at points on them); their times are scaled by the part driven, measured on
    // the route geometry, so it does not matter whether the server reports them whole or in part.
    function routeTiming(resp, coordsXY, timeKey) {
      const res = (resp && resp.results) || [];
      const n = res.length;
      if (!n) throw new Error('The routing server returned an empty route.');
      const coords = (coordsXY || []).map(c => (Array.isArray(c) ? c : [c.x, c.y]));
      const T = r => (timeKey === 'live' ? num(r.crossTime) : (num(r.crossTimeWithoutRealTime) ?? num(r.crossTime))) || 0;
      const cum = [0];
      for (let k = 1; k < coords.length; k++) cum[k] = cum[k - 1] + hav(coords[k - 1], coords[k]);
      const total = cum.length ? cum[cum.length - 1] : 0;
      const idx = [0];
      for (let i = 1; i < n; i++) {
        const p = [res[i].path.x, res[i].path.y];
        let best = idx[i - 1], bd = Infinity;
        for (let k = idx[i - 1]; k < coords.length; k++) {
          const d = hav(coords[k], p);
          if (d < bd) { bd = d; best = k; }
          if (d < 0.5) break;
        }
        idx[i] = best;
      }
      let time = 0;
      for (let i = 0; i < n; i++) {
        const r = res[i];
        let t = T(r);
        if ((i === 0 || i === n - 1) && coords.length > 1 && num(r.length) > 0) {
          const driven = (i + 1 < n ? cum[idx[i + 1]] : total) - cum[idx[i]];
          if (driven < r.length) t *= Math.max(0, driven) / r.length;
        }
        time += t;
      }
      const r0 = res[0];
      return {
        time,
        length: total,
        n,
        segIds: res.map(r => (r.path ? r.path.segmentId : null)),
        // The node where the route leaves its first segment (null if it ends on it).
        leavePoint: n > 1 && res[1].path ? [res[1].path.x, res[1].path.y] : null,
        // Speed on the first segment (m/s), to time the part of it the route does not cover.
        firstSpeed: num(r0.length) > 0 && T(r0) > 0 ? r0.length / T(r0) : null,
        coords,
      };
    }

    // Which of two node positions a point is (within tol metres), or null.
    function whichEnd(pt, a, b, tol = 10) {
      if (!pt) return null;
      const da = hav(pt, a), db = hav(pt, b);
      if (Math.min(da, db) > tol) return null;
      return da <= db ? 'a' : 'b';
    }

    function verdict(withU, withoutU, minSec, minPct) {
      const save = withoutU - withU;
      const pct = withoutU > 0 ? (100 * save) / withoutU : 0;
      const okS = save >= minSec, okP = pct >= minPct;
      const level = save <= 0 ? 'no' : okS && okP ? 'yes' : okS || okP ? 'maybe' : 'no';
      return { save, pct, level };
    }

    return { hav, lineLength, lineMidpoint, routeTiming, whichEnd, verdict };
  })();
  /* ENGINE END */

  function init() {
    const sdk = PAGE.getWmeSdk({ scriptId: SCRIPT_ID, scriptName: SCRIPT_NAME });
    let ui = {};
    let plain = [];
    let drawn = null; // { withLine, withoutLine, node, seg }
    let busy = false;
    let layerOk = false;

    const DEF = {
      end: 'auto', minSec: 30, minPct: 25, uturnCost: 20, timeKey: 'typical',
      fallbackKmh: 10, maxRequests: 8, maxDepth: 3, allowUturns: true, showMap: true,
    };
    const settings = Object.assign({}, DEF);
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      if (['auto', 'a', 'b'].includes(s.end)) settings.end = s.end;
      if (['typical', 'live'].includes(s.timeKey)) settings.timeKey = s.timeKey;
      for (const k of ['minSec', 'minPct', 'uturnCost', 'fallbackKmh', 'maxRequests', 'maxDepth']) if (Number.isFinite(s[k]) && s[k] >= 0) settings[k] = s[k];
      for (const k of ['allowUturns', 'showMap']) if (typeof s[k] === 'boolean') settings[k] = s[k];
    } catch (e) { /* defaults */ }
    const save = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* */ } };

    const fmtTime = s => { s = Math.round(s); const m = Math.floor(Math.abs(s) / 60); return m ? `${s < 0 ? '-' : ''}${m} min ${String(Math.abs(s) % 60).padStart(2, '0')} s` : `${s} s`; };
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    // ---------- routing server (same request as Route Callouts) ----------
    function routingUrl() {
      let rc = '';
      try { rc = String(sdk.Settings.getRegionCode() || '').toLowerCase(); } catch (e) { /* */ }
      const AM = 'https://routing-livemap-am.waze.com/RoutingManager/routingRequest';
      const ROW = 'https://routing-livemap-row.waze.com/RoutingManager/routingRequest';
      if (rc === 'il') return 'https://routing-livemap-il.waze.com/RoutingManager/routingRequest';
      if (rc === 'usa' || rc === 'us' || rc === 'na') return AM;
      if (rc === 'row') return ROW;
      try { return sdk.Map.getMapCenter().lon < -30 ? AM : ROW; } catch (e) { return AM; }
    }
    function requestRoute(a, b) {
      const params = {
        from: `x:${a[0]} y:${a[1]}`, to: `x:${b[0]} y:${b[1]}`, at: 0,
        returnJSON: 'true', returnGeometries: 'true', returnInstructions: 'true',
        timeout: 60000, nPaths: 1, clientVersion: '4.0.0',
        type: settings.timeKey === 'live' ? 'TIME' : 'HISTORIC_TIME', vehicleType: 'PRIVATE',
        options: `AVOID_TOLL_ROADS:f,AVOID_PRIMARIES:f,AVOID_FERRIES:f,AVOID_DANGEROUS_TURNS:f,ALLOW_UTURNS:${settings.allowUturns ? 't' : 'f'},AVOID_LONG_TRAILS:t`,
      };
      const url = `${routingUrl()}?${Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
      return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
          method: 'GET', url, timeout: 60000,
          onload: r => {
            if (r.status !== 200) return reject(new Error(`Routing server answered HTTP ${r.status}.`));
            let j;
            try { j = JSON.parse(r.responseText); } catch (e) { return reject(new Error('Routing server reply was not JSON.')); }
            if (j.error) return reject(new Error(String(j.error).replace('|', ' — ')));
            const first = j.alternatives && j.alternatives.length ? j.alternatives[0] : j.response ? { response: j.response, coords: j.coords } : null;
            if (!first) return reject(new Error('Unexpected reply from the routing server.'));
            resolve(Engine.routeTiming(first.response, first.coords, settings.timeKey));
          },
          onerror: () => reject(new Error('Could not reach the routing server.')),
          ontimeout: () => reject(new Error('Routing server timed out.')),
        });
      });
    }

    // ---------- WME data ----------
    const getSeg = id => { try { return sdk.DataModel.Segments.getById({ segmentId: Number(id) }) || null; } catch (e) { return null; } };
    const getNode = id => { try { return sdk.DataModel.Nodes.getById({ nodeId: Number(id) }) || null; } catch (e) { return null; } };
    const coordsOf = sg => sg.geometry.coordinates;
    // Position of the node at one end of a segment, from the segment's own geometry.
    const endPos = (sg, nodeId) => { const g = coordsOf(sg); return nodeId === sg.fromNodeId ? g[0] : g[g.length - 1]; };
    const otherNode = (sg, nodeId) => (nodeId === sg.fromNodeId ? sg.toNodeId : sg.fromNodeId);
    // Can a car leave node `nodeId` along segment sg?
    const canLeave = (sg, nodeId) => sg.isTwoWay || (nodeId === sg.fromNodeId ? sg.isAtoB : sg.isBtoA);
    const canEnter = (sg, nodeId) => sg.isTwoWay || (nodeId === sg.toNodeId ? sg.isAtoB : sg.isBtoA);
    function turnAllowed(from, nodeId, to) {
      try { return !!sdk.DataModel.Turns.isTurnAllowed({ fromSegmentId: from, nodeId, toSegmentId: to }); }
      catch (e) { return null; }
    }
    function exitsAt(fromSeg, nodeId) {
      const nd = getNode(nodeId);
      const out = [], notes = [];
      for (const sid of (nd && nd.connectedSegmentIds) || []) {
        if (sid === fromSeg.id) continue;
        const sg = getSeg(sid);
        if (!sg || !sg.geometry) { notes.push(`segment ${sid} is not loaded`); continue; }
        if (!canLeave(sg, nodeId)) continue;
        const ok = turnAllowed(fromSeg.id, nodeId, sid);
        if (ok === false) continue;
        out.push(sg);
      }
      return { nd, out, notes };
    }

    function selectedTwo() {
      let s = null;
      try { s = sdk.Editing.getSelection(); } catch (e) { /* */ }
      if (!s || s.objectType !== 'segment' || !s.ids || s.ids.length !== 2) return null;
      const segs = [s.ids[0], s.ids[1]].map(getSeg);
      return segs.some(x => !x || !x.geometry) ? null : segs;
    }

    // ---------- section state (Lemon Box: this tool lives in a collapsible <details>) ----------
    const section = () => (ui.out ? ui.out.closest('details') : null);
    const sectionOpen = () => { const d = section(); return !d || d.open; };

    // ---------- map ----------
    function ensureLayer() {
      if (layerOk) return true;
      const ctx = {
        getLabel: ({ feature }) => (feature && feature.properties && feature.properties.label) || '',
        getColor: ({ feature }) => (feature && feature.properties && feature.properties.color) || '#1a73e8',
        getDash: ({ feature }) => (feature && feature.properties && feature.properties.dash) || 'solid',
      };
      const rules = [
        { predicate: p => p.kind === 'line', style: { strokeColor: '${getColor}', strokeWidth: 7, strokeOpacity: 0.75, strokeDashstyle: '${getDash}' } },
        { predicate: p => p.kind === 'node', style: { pointRadius: 10, fillColor: '#7b1fa2', fillOpacity: 0.95, strokeColor: '#fff', strokeWidth: 2, label: '${getLabel}', fontColor: '#fff', fontSize: '12px', fontWeight: 'bold' } },
        { predicate: p => p.kind === 'end', style: { pointRadius: 8, fillColor: '#2e7d32', fillOpacity: 1, strokeColor: '#fff', strokeWidth: 2, label: '${getLabel}', fontColor: '#fff', fontSize: '11px', fontWeight: 'bold' } },
      ];
      try { sdk.Map.addLayer({ layerName: LAYER, styleContext: ctx, styleRules: rules }); layerOk = true; }
      catch (e) { console.warn(`${SCRIPT_NAME}: map layer unavailable`, e); }
      return layerOk;
    }
    function dropLayer() {
      if (!layerOk) return;
      try { sdk.Map.removeLayer({ layerName: LAYER }); layerOk = false; }
      catch (e) { try { sdk.Map.removeAllFeaturesFromLayer({ layerName: LAYER }); } catch (e2) { /* */ } }
    }
    // Let clicks through to WME's own layers (the drawing is display-only).
    function passThrough(featureId) {
      const apply = () => {
        let el = null;
        try { el = sdk.Map.getFeatureDomElement({ layerName: LAYER, featureId }); } catch (e) { /* */ }
        if (!el || !el.style) return false;
        el.style.pointerEvents = 'none';
        const svg = el.ownerSVGElement;
        if (svg) svg.style.pointerEvents = 'none';
        const div = (el.closest && el.closest('.olLayerDiv')) || (svg && svg.parentElement) || null;
        if (div && div.style) div.style.pointerEvents = 'none';
        return true;
      };
      if (!apply()) setTimeout(apply, 0);
    }
    function drawMap() {
      if (!settings.showMap || !drawn || !sectionOpen()) { dropLayer(); return; }
      dropLayer();
      if (!ensureLayer()) return;
      const f = [];
      let id = 0;
      const line = (c, color, dash) => { if (c && c.length > 1) f.push({ id: `ut${id++}`, type: 'Feature', geometry: { type: 'LineString', coordinates: c }, properties: { kind: 'line', color, dash } }); };
      const pt = (c, kind, label) => f.push({ id: `ut${id++}`, type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: { kind, label } });
      for (const c of drawn.withoutLines) line(c, '#d93025', 'dash');
      for (const c of drawn.withLines) line(c, '#188038', 'solid');
      pt(drawn.node, 'node', 'U');
      pt(drawn.p, 'end', 'P');
      pt(drawn.d, 'end', 'D');
      try { sdk.Map.addFeaturesToLayer({ layerName: LAYER, features: f }); }
      catch (e) { for (const x of f) try { sdk.Map.addFeatureToLayer({ layerName: LAYER, feature: x }); } catch (e2) { /* */ } }
      if (f.length) passThrough(f[0].id);
    }

    // Part of a segment's geometry between its midpoint and one end (for drawing).
    function halfLine(sg, towardNode) {
      const g = coordsOf(sg), mid = Engine.lineMidpoint(g);
      const len = Engine.lineLength(g);
      const out = [mid];
      let acc = 0;
      if (towardNode === sg.toNodeId) {
        for (let i = 1; i < g.length; i++) { acc += Engine.hav(g[i - 1], g[i]); if (acc > len / 2) out.push(g[i]); }
      } else {
        for (let i = g.length - 2; i >= 0; i--) { acc += Engine.hav(g[i + 1], g[i]); if (acc > len / 2) out.push(g[i]); }
      }
      return out;
    }

    // ---------- the test ----------
    function setStatus(t) { ui.status.textContent = t; }
    const fallbackSpeed = () => Math.max(1, settings.fallbackKmh) / 3.6;
    const segTime = (sg, v) => Engine.lineLength(coordsOf(sg)) / (v || fallbackSpeed());

    async function test() {
      if (busy) return;
      const segs = selectedTwo();
      if (!segs) return setStatus('Select the PLR segment first, then Ctrl+click the exit (or destination) segment, then click Test.');
      const [S, D] = segs;
      if (S.id === D.id) return setStatus('Pick two different segments.');
      busy = true;
      ui.run.disabled = true;
      plain = [];
      drawn = null;
      dropLayer();
      const notes = [];
      try {
        if (S.roadType !== PLR) notes.push(`Segment ${S.id} is not a parking lot road (road type ${S.roadType}). Tested anyway.`);
        const pS = Engine.lineMidpoint(coordsOf(S)), pD = Engine.lineMidpoint(coordsOf(D));
        let N;
        if (settings.end === 'a') N = S.fromNodeId;
        else if (settings.end === 'b') N = S.toNodeId;
        else N = Engine.hav(endPos(S, S.fromNodeId), pD) >= Engine.hav(endPos(S, S.toNodeId), pD) ? S.fromNodeId : S.toNodeId;
        if (N === null || N === undefined) throw new Error('That end of the segment has no node.');
        const M = otherNode(S, N);
        const posN = endPos(S, N), posM = endPos(S, M);
        const endName = N === S.fromNodeId ? 'A' : 'B';
        if (!S.isTwoWay) throw new Error(`Segment ${S.id} is one-way, so there is no lane to U-turn into. Nothing to test.`);
        const ex = exitsAt(S, N);
        if (ex.nd && (ex.nd.connectedSegmentIds || []).length <= 1) {
          throw new Error(`Node ${N} (${endName} end) is a dead end. Waze allows U-turns at dead ends without a turn arrow, so there is nothing to test.`);
        }
        notes.push(...ex.notes.map(t => `At node ${N}: ${t}.`));
        const uNow = turnAllowed(S.id, N, S.id);
        drawn = { node: posN, p: pS, d: pD, withLines: [], withoutLines: [] };

        // 1. With the U-turn.
        setStatus('Asking the routing server for the route back the other way…');
        const W = await requestRoute(pS, pD);
        if (W.segIds[0] !== S.id) notes.push(`The server started the route on segment ${W.segIds[0]}, not ${S.id}. Results may be off.`);
        const vS = W.firstSpeed || fallbackSpeed();
        const tHalfS = Engine.lineLength(coordsOf(S)) / 2 / vS;
        const leaves = Engine.whichEnd(W.leavePoint, posN, posM);
        drawn.withLines.push(W.coords);
        if (leaves === 'a') {
          // The best route already goes through N.
          render({ S, D, N, endName, uNow, notNeeded: true, W, notes });
          drawMap();
          return;
        }
        if (leaves === null) notes.push('Could not tell which end of the segment the server left by; assumed the far end from the U-turn.');
        const withU = 2 * tHalfS + settings.uturnCost + W.time;
        drawn.withLines.push(halfLine(S, N));

        // 2. Without the U-turn: carry on through N.
        const queue = ex.out.map(E => ({ seg: E, at: N, acc: tHalfS, chain: [S.id], lines: [halfLine(S, N)], depth: 1 }));
        if (!queue.length) notes.push(`No turn out of node ${N} is allowed from segment ${S.id}. Without a U-turn, a driver there is stuck.`);
        const cands = [];
        let requests = 1;
        const best = () => (cands.length ? Math.min(...cands.map(c => c.total)) : Infinity);
        while (queue.length && requests < 1 + settings.maxRequests) {
          queue.sort((x, y) => x.acc - y.acc);
          const it = queue.shift();
          const E = it.seg, F = otherNode(E, it.at);
          if (it.acc >= best()) continue;
          if (E.id === S.id) continue; // looped back to the start
          const line = [...it.lines, coordsOf(E)];
          if (E.id === D.id) {
            cands.push({ total: it.acc + segTime(E) / 2, chain: [...it.chain, E.id], how: 'reaches the destination segment directly', lines: line });
            continue;
          }
          setStatus(`Routing the way around: request ${requests} of up to ${settings.maxRequests} (from segment ${E.id})…`);
          let R;
          try { R = await requestRoute(Engine.lineMidpoint(coordsOf(E)), pD); }
          catch (e) { notes.push(`Request from segment ${E.id} failed: ${e.message}`); requests++; continue; }
          requests++;
          const vE = R.segIds[0] === E.id && R.firstSpeed ? R.firstSpeed : fallbackSpeed();
          const tE = segTime(E, vE);
          const posAt = endPos(E, it.at), posF = F !== null && F !== undefined ? endPos(E, F) : null;
          const dir = posF ? Engine.whichEnd(R.leavePoint, posF, posAt) : null; // 'a' = away from N side
          if (R.segIds[0] !== E.id) { notes.push(`From segment ${E.id} the server started on segment ${R.segIds[0]}; skipped.`); continue; }
          if (dir === 'a' || (R.n === 1)) {
            cands.push({ total: it.acc + tE / 2 + R.time, chain: [...it.chain, E.id], how: 'then the server route', lines: [...it.lines, halfLine(E, F), R.coords] });
            continue;
          }
          // The server set off back toward the junction we came from: go one segment further.
          if (F === null || F === undefined) continue;
          const fn = getNode(F);
          const nConn = ((fn && fn.connectedSegmentIds) || []).length;
          if (nConn === 1) {
            // Dead end: Waze allows the U-turn there; then the server's route (which went back) applies.
            cands.push({ total: it.acc + tE + settings.uturnCost + tE / 2 + R.time, chain: [...it.chain, E.id], how: 'dead-end U-turn at its end, then the server route', lines: [...line, R.coords] });
            continue;
          }
          if (it.depth >= settings.maxDepth) { notes.push(`Stopped searching past segment ${E.id} (depth limit).`); continue; }
          if (!canEnter(E, F)) continue;
          const next = exitsAt(E, F);
          notes.push(...next.notes.map(t => `At node ${F}: ${t}.`));
          for (const G of next.out) queue.push({ seg: G, at: F, acc: it.acc + tE, chain: [...it.chain, E.id], lines: line, depth: it.depth + 1 });
        }
        if (queue.length) notes.push(`Stopped after ${settings.maxRequests} requests; ${queue.length} branch${queue.length === 1 ? '' : 'es'} not tried. The way around may be a little faster than shown.`);
        const bestC = cands.sort((x, y) => x.total - y.total)[0] || null;
        if (bestC) drawn.withoutLines = bestC.lines;
        render({ S, D, N, endName, uNow, W, withU, tHalfS, bestC, cands, notes });
        drawMap();
      } catch (e) {
        console.error(e);
        setStatus(`Failed: ${e.message}`);
        ui.out.innerHTML = '';
        drawn = null;
      } finally {
        busy = false;
        ui.run.disabled = false;
      }
    }

    function render(r) {
      const uState = r.uNow === true ? 'allowed now (in WME)' : r.uNow === false ? 'not allowed now' : 'unknown';
      const head = `Segment ${r.S.id} → destination segment ${r.D.id}. U-turn at node ${r.N} (${r.endName} end), currently ${uState}.`;
      plain = [`${SCRIPT_NAME}: ${head}`];
      let html = `<div style="margin-bottom:6px">${esc(head)}</div>`;
      const box = (bg, fg, title, sub) => `<div style="padding:6px 8px;border-radius:4px;background:${bg};color:${fg};margin-bottom:6px"><b>${esc(title)}</b><div style="font-size:12px">${esc(sub)}</div></div>`;
      if (r.notNeeded) {
        const sub = `From this segment the fastest way to the destination already goes through node ${r.N} (${fmtTime(r.W.time)}), so drivers would not use a U-turn there.`;
        html += box('#e8f0fe', '#0b3d91', 'Not needed', sub);
        plain.push(`Not needed: ${sub}`);
        if (r.uNow === true) plain.push('The U-turn is allowed now; it adds nothing for this destination.');
      } else if (!r.bestC) {
        const sub = 'No way around was found (no turns allowed out of the node, or every request failed). If drivers cannot get out without it, the U-turn is needed.';
        html += box('#fff3e0', '#8a4b00', 'No way around found', sub);
        plain.push(`No way around found: ${sub}`);
        html += `<div>With the U-turn: <b>${fmtTime(r.withU)}</b></div>`;
      } else {
        const v = Engine.verdict(r.withU, r.bestC.total, settings.minSec, settings.minPct);
        const words = { yes: ['Worth mapping', '#e6f4ea', '#0d652d'], maybe: ['Borderline', '#fff8e1', '#7a5b00'], no: ['Not worth it', '#fce8e6', '#a50e0e'] }[v.level];
        const sub = v.save > 0 ? `Saves about ${fmtTime(v.save)} (${Math.round(v.pct)} %) of the way around. Thresholds: ${settings.minSec} s and ${settings.minPct} %.`
          : `The way around is as fast or faster (${fmtTime(-v.save)} slower with the U-turn).`;
        html += box(words[1], words[2], words[0], sub);
        plain.push(`${words[0]}: ${sub}`);
        const rows = [
          ['With the U-turn (estimate)', r.withU, `U-turn ${settings.uturnCost} s + back along the segment ${fmtTime(2 * r.tHalfS)} + route ${fmtTime(r.W.time)}`],
          ['Way around (routing server)', r.bestC.total, `via ${r.bestC.chain.slice(1).join(' → ')}, ${r.bestC.how}`],
        ];
        html += '<table style="width:100%;border-collapse:collapse;font-size:12px">';
        for (const [k, t, how] of rows) {
          html += `<tr style="border-top:1px solid #eee"><td style="padding:3px 4px">${esc(k)}<div style="color:#777;font-size:11px">${esc(how)}</div></td><td style="padding:3px 4px;text-align:right;white-space:nowrap"><b>${fmtTime(t)}</b></td></tr>`;
          plain.push(`- ${k}: ${fmtTime(t)} (${how})`);
        }
        html += '</table>';
        if (r.cands.length > 1) {
          html += `<details style="margin-top:4px"><summary style="font-size:12px">All ways around tried (${r.cands.length})</summary><ol style="margin:4px 0 0 18px;padding:0;font-size:11px">`;
          for (const c of r.cands) html += `<li>${fmtTime(c.total)}: via ${esc(c.chain.slice(1).join(' → '))}</li>`;
          html += '</ol></details>';
        }
      }
      html += '<div style="font-size:11px;color:#777;margin-top:6px">Measured from the middle of the segment, facing the U-turn node. Green = with the U-turn, red dashed = the way around. Turn delays inside the lot are not included; the U-turn cost is an estimate.</div>';
      if (r.notes.length) {
        html += `<ul style="font-size:11px;color:#8a4b00;margin:6px 0 0 16px;padding:0">${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>`;
        plain.push(...r.notes.map(n => `Note: ${n}`));
      }
      ui.out.innerHTML = html;
      setStatus('Done.');
    }

    // ---------- tab ----------
    async function buildTab() {
      const { tabLabel, tabPane } = await sdk.Sidebar.registerScriptTab();
      tabLabel.textContent = 'U-turn';
      tabLabel.title = SCRIPT_NAME;
      const numIn = (k, text, unit, step = 1) => `<label style="display:block">${text} <input type="number" class="ut-num" data-k="${k}" min="0" step="${step}" style="width:55px"> ${unit}</label>`;
      tabPane.innerHTML = `
        <div style="padding:8px;font-size:13px">
          <h4 style="margin:0 0 6px">${SCRIPT_NAME} <small>v${VERSION}</small></h4>
          <p style="margin:0 0 8px">Select the parking lot road segment, then Ctrl+click the exit (or wherever drivers head). Compares a U-turn at the end of the segment with the way around the lot. Nothing is edited.</p>
          <label style="display:block;margin-bottom:6px">U-turn at <select id="ut-end"><option value="auto">The end farther from the exit</option><option value="a">The A end</option><option value="b">The B end</option></select></label>
          <button id="ut-run" class="waze-btn waze-btn-small waze-btn-blue">Test U-turn</button>
          <button id="ut-clear" class="waze-btn waze-btn-small waze-btn-white">Clear</button>
          <button id="ut-copy" class="waze-btn waze-btn-small waze-btn-white">Copy</button>
          <label style="display:block;margin-top:6px"><input type="checkbox" id="ut-map"> Draw both ways on the map</label>
          <details style="margin-top:6px"><summary>Settings</summary>
            <div style="margin:4px 0">
              <div style="font-weight:bold">Worth mapping when it saves at least</div>
              ${numIn('minSec', '', 's, and')}
              ${numIn('minPct', '', '% of the way around')}
              ${numIn('uturnCost', 'U-turn cost (estimate)', 's')}
              <div style="font-size:11px;color:#666">Waze does not publish its U-turn penalty. Raise this to be stricter.</div>
              <label style="display:block">Times <select id="ut-time"><option value="typical">Typical (historic)</option><option value="live">Live (with traffic)</option></select></label>
              ${numIn('fallbackKmh', 'Lot speed when the server gives none', 'km/h')}
              ${numIn('maxRequests', 'Max requests for the way around', '')}
              ${numIn('maxDepth', 'Search up to', 'segments past the node')}
              <label style="display:block"><input type="checkbox" id="ut-uturns"> Let the server use mapped U-turns elsewhere on the route</label>
              <button id="ut-reset" class="waze-btn waze-btn-small waze-btn-white" style="margin-top:4px">Reset settings</button>
            </div>
          </details>
          <div id="ut-status" style="margin-top:8px;font-style:italic"></div>
          <div id="ut-out" style="margin-top:6px"></div>
        </div>`;
      const q = s => tabPane.querySelector(s);
      ui = { run: q('#ut-run'), clear: q('#ut-clear'), copy: q('#ut-copy'), map: q('#ut-map'), end: q('#ut-end'),
        time: q('#ut-time'), uturns: q('#ut-uturns'), reset: q('#ut-reset'), status: q('#ut-status'), out: q('#ut-out') };
      const fill = () => {
        ui.map.checked = settings.showMap; ui.end.value = settings.end; ui.time.value = settings.timeKey; ui.uturns.checked = settings.allowUturns;
        tabPane.querySelectorAll('.ut-num').forEach(el => { el.value = settings[el.dataset.k]; });
      };
      fill();
      ui.map.addEventListener('change', () => { settings.showMap = ui.map.checked; save(); drawMap(); });
      ui.end.addEventListener('change', () => { settings.end = ui.end.value; save(); });
      ui.time.addEventListener('change', () => { settings.timeKey = ui.time.value; save(); });
      ui.uturns.addEventListener('change', () => { settings.allowUturns = ui.uturns.checked; save(); });
      tabPane.querySelectorAll('.ut-num').forEach(el => el.addEventListener('change', () => {
        const v = parseFloat(el.value);
        if (Number.isFinite(v) && v >= 0) settings[el.dataset.k] = ['maxRequests', 'maxDepth'].includes(el.dataset.k) ? Math.max(1, Math.min(30, Math.round(v))) : v;
        el.value = settings[el.dataset.k];
        save();
      }));
      ui.reset.addEventListener('click', () => { Object.assign(settings, DEF); save(); fill(); });
      ui.run.addEventListener('click', () => test());
      ui.clear.addEventListener('click', () => { drawn = null; dropLayer(); plain = []; ui.out.innerHTML = ''; setStatus(''); });
      ui.copy.addEventListener('click', async () => {
        if (!plain.length) return setStatus('Nothing to copy yet.');
        try { await navigator.clipboard.writeText(plain.join('\n')); setStatus('Copied.'); }
        catch (e) { setStatus('Could not copy (browser blocked clipboard access).'); }
      });
      const d = section();
      if (d) d.addEventListener('toggle', () => drawMap());
      setStatus('Select the PLR segment, then Ctrl+click the exit segment.');
    }

    const start = () => buildTab().catch(e => console.error(`${SCRIPT_NAME}: could not build tab`, e));
    if (sdk.State.isReady && sdk.State.isReady()) start();
    else sdk.Events.once({ eventName: 'wme-ready' }).then(start);
  }

  (function waitForSdk() {
    if (PAGE.SDK_INITIALIZED) PAGE.SDK_INITIALIZED.then(init);
    else setTimeout(waitForSdk, 250);
  })();
})();
});

// ═════════════════════════════════════════════════════════════════════════════════════════════
// TOOL: Traffic Watch v0.3.0 (suggested from R4) — verbatim from wme-traffic-watch.user.js (header removed)
// ═════════════════════════════════════════════════════════════════════════════════════════════
LEMONBOX.run("wme-traffic-watch", function (window, unsafeWindow) {

/* What it does (v0.3.0)
 * v0.3.0: junction box hints only for complex intersections (H, partial #, #). Each movement's
 *         intersection is classified from the map: its junction nodes joined by short drivable
 *         segments (median length setting, default 50 m), all on divided roads (one-way
 *         carriageways). Single-node intersections, paths through more than one intersection, and
 *         clusters without a divided road are listed as "not considered".
 * v0.2.3: the map layer no longer blocks clicks on segments (it lets the mouse through), and it is
 *         removed from the map when there is nothing to draw or the Lemon Box section is folded.
 * v0.2.2: segment numbers in junction box hints and movement cards are links (click selects the
 *         segment, panning to it if needed; Ctrl+click opens a WME permalink in a new tab).
 * v0.2.1 shows times as minutes and seconds (CSV export stays in plain seconds for spreadsheets).
 *
 * v0.2.0 removed the live jams layer of v0.1.0. Tested 2 Dec 2026: the Live Map feed
 * (/live-map/api/georss) now answers 403 unless the request carries the Live Map's reCAPTCHA
 * token (X-Recaptcha-Token header), so a script cannot use it. Its "users" list is also empty,
 * so real Wazer positions are not available either. The routing server below still answers
 * without a token.
 *
 * 1. MOVEMENTS. Select two segments (approach first, then exit; Ctrl+click) and add them as a
 *    movement, e.g. "PLR -> Princess St left". Each movement is routed by the live-map routing
 *    server (the request Route Callouts uses), midpoint to midpoint, one route, private car,
 *    default options. Per route it sums the segments' crossing times three ways:
 *      typical  = crossTimeWithoutRealTime (historic for that departure time)
 *      live     = crossTime (with current traffic)
 *      freeflow = crossTimeFreeFlow
 *    and the DELAY = time - free-flow. Delays are comparable between movements; raw times are
 *    not (different exit segments, half segments at each end).
 *    - Typical-day profile: the same request with a departure offset ("at", minutes ahead, max
 *      one week) every 30/60 min across a day. Confirmed 2 Dec 2026: historic times do change
 *      with the departure time (a Kingston cross-town test: 591 s leaving 15:00, 643 s leaving
 *      17:00), and for future departures live = typical. The server may also pick a different
 *      path at different times; that shows as a path-change warning. If every departure comes
 *      back identical the script says so instead of drawing a flat line.
 *    - Live log: every N minutes while WME stays open (tab can be in the background; the
 *      computer must stay awake), routes every movement now.
 *    Each sample keeps the segment path. "Not on selected segments" means the server snapped an
 *    end to another segment; a path change between samples means it chose another way through.
 *
 * 2. COMPARE. Per movement: free-flow time, typical/live now, the quietest and busiest typical
 *    delay of the profile day, the worst live delay logged, and a small chart (line = typical
 *    profile, dots = live log). JUNCTION BOX HINTS (a heuristic, not a rule): movements that
 *    share an internal segment but whose busiest delays differ by the threshold or more, and
 *    movements whose delay grows by twice the threshold at peak while crossing an internal
 *    segment under 50 m. Export everything as CSV.
 *
 * Data stays in this browser (localStorage). Nothing on the map is edited or saved.
 */

(function () {
  'use strict';

  const PAGE = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const SCRIPT_ID = 'wme-traffic-watch';
  const SCRIPT_NAME = 'Traffic Watch';
  const VERSION = '0.3.0';
  const SETTINGS_KEY = 'wme-traffic-watch-settings';
  const DATA_KEY = 'wme-traffic-watch-data';
  const MOVE_LAYER = 'wme_traffic_watch_moves';
  const MAX_SAMPLES = 8000;
  const REQUEST_GAP_MS = 1200; // between routing requests

  /* ENGINE START (no WME dependencies, so it can be tested on its own) */
  const Engine = (() => {
    const R = 6371008.8;
    const toRad = d => (d * Math.PI) / 180;
    const num = v => (v === null || v === undefined || v === '' ? null : Number.isFinite(+v) ? +v : null);

    function hav(a, b) {
      const dLat = toRad(b[1] - a[1]), dLon = toRad(b[0] - a[0]);
      const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
      return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
    }

    function lineMidpoint(coords) {
      let total = 0;
      for (let i = 1; i < coords.length; i++) total += hav(coords[i - 1], coords[i]);
      let half = total / 2;
      for (let i = 1; i < coords.length; i++) {
        const d = hav(coords[i - 1], coords[i]);
        if (half <= d && d > 0) {
          const f = half / d;
          return [coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * f, coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * f];
        }
        half -= d;
      }
      return coords[0];
    }

    // Routing server reply -> first route { response, coords }.
    function firstRoute(j) {
      if (!j || typeof j !== 'object') throw new Error('Unexpected reply from the routing server.');
      if (j.error) throw new Error(String(j.error).replace('|', ' — '));
      if (Array.isArray(j.alternatives) && j.alternatives.length) return { response: j.alternatives[0].response, coords: j.alternatives[0].coords };
      if (j.response) return { response: j.response, coords: j.coords };
      throw new Error('Unexpected reply from the routing server.');
    }

    // Totals for one route. Times are sums of the segments' crossing times so all three share a basis.
    function summarizeRoute(resp, coordsXY, fromId, toId) {
      const res = (resp && resp.results) || [];
      if (!res.length) throw new Error('The routing server returned an empty route.');
      let live = 0, typical = 0, free = 0, freeOk = true, dist = 0;
      const ids = [], segs = [];
      for (const r of res) {
        const id = r.path ? r.path.segmentId : null;
        const ct = num(r.crossTime);
        const cw = num(r.crossTimeWithoutRealTime) ?? ct;
        const cf = num(r.crossTimeFreeFlow);
        live += ct ?? 0;
        typical += cw ?? 0;
        if (cf === null) freeOk = false; else free += cf;
        dist += num(r.length) ?? 0;
        ids.push(id);
        const at = r.path && num(r.path.x) !== null && num(r.path.y) !== null ? [num(r.path.x), num(r.path.y)] : null;
        segs.push({ id, len: num(r.length), live: ct, typical: cw, free: cf, street: (resp.streetNames || [])[r.street] || null, at });
      }
      const path = ids.filter((x, i) => i === 0 || x !== ids[i - 1]);
      return {
        live, typical, free: freeOk ? free : null, dist, path,
        internal: path.slice(1, -1),
        segs,
        onPath: String(path[0]) === String(fromId) && String(path[path.length - 1]) === String(toId),
        coords: (coordsXY || []).map(c => [num(c.x), num(c.y)]).filter(c => c[0] !== null && c[1] !== null),
      };
    }

    // Delay of a sample (time minus free-flow), or the raw time when free-flow is unknown.
    const valueOf = (s, which) => (s[which] === null || s[which] === undefined ? null : s.free !== null && s.free !== undefined ? s[which] - s.free : s[which]);

    // Departure offsets (minutes from now) for a profile day.
    // day: 'next24' or a weekday number 0 (Sun) ... 6 (Sat) = its next occurrence, midnight to midnight.
    function profileOffsets(day, step, now = new Date(), maxAt = 10080) {
      step = Math.max(15, Math.round(step) || 60);
      let start = 0;
      if (day !== 'next24') {
        const k = Number(day);
        const ahead = ((k - now.getDay() + 7) % 7) || 7;
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead, 0, 0, 0, 0);
        start = Math.round((d.getTime() - now.getTime()) / 60000);
      }
      const out = [];
      for (let m = 0; m < 1440; m += step) {
        const at = start + m;
        if (at >= 0 && at <= maxAt) out.push(at);
      }
      return out;
    }

    const minuteOfDay = ms => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); };

    // Summary for one movement's samples.
    function movementStats(samples) {
      const out = { profile: [], live: [], quiet: null, busy: null, flat: false, worstLive: null, latest: null, basis: 'delay', pathChanges: 0 };
      if (!samples.length) return out;
      if (samples.some(s => s.free === null || s.free === undefined)) out.basis = 'time';
      const sweeps = samples.filter(s => s.kind === 'profile').map(s => s.sweep);
      const lastSweep = sweeps.length ? Math.max(...sweeps) : null;
      out.profile = samples.filter(s => s.kind === 'profile' && s.sweep === lastSweep).sort((a, b) => a.dep - b.dep);
      out.live = samples.filter(s => s.kind === 'live').sort((a, b) => a.t - b.t);
      for (const s of out.profile) {
        const v = valueOf(s, 'typical');
        if (v === null) continue;
        if (!out.quiet || v < out.quiet.v) out.quiet = { v, dep: s.dep };
        if (!out.busy || v > out.busy.v) out.busy = { v, dep: s.dep };
      }
      if (out.profile.length >= 3 && out.quiet && out.busy && out.busy.v - out.quiet.v < 1) out.flat = true;
      for (const s of out.live) {
        const v = valueOf(s, 'live');
        if (v !== null && (!out.worstLive || v > out.worstLive.v)) out.worstLive = { v, t: s.t, ratio: s.free > 0 ? s.live / s.free : null };
      }
      const all = samples.slice().sort((a, b) => a.t - b.t);
      out.latest = all[all.length - 1];
      for (let i = 1; i < all.length; i++) if (all[i].path !== all[i - 1].path) out.pathChanges++;
      return out;
    }

    // What kind of intersection a movement goes through, from the junction cluster found on the map.
    // j: { loaded, nodeCount, dividedNodes, longInternal: { id, len } | null }
    // Junction boxes are only for complex intersections (H and #: several junction nodes joined by
    // short median segments on divided roads). A single-node intersection never gets one.
    function classifyJunction(j, maxLen = 50) {
      if (!j || !j.loaded) return { kind: 'unknown', complex: null, text: 'not checked yet: show this intersection on the map (zoom 17) and route the movement' };
      if (j.longInternal) return { kind: 'spread', complex: false, text: `the path crosses segment ${j.longInternal.id} (${Math.round(j.longInternal.len)} m, over ${maxLen} m), so it runs through more than one intersection` };
      const n = j.nodeCount || 0;
      if (n <= 1) return { kind: 'simple', complex: false, text: 'simple intersection (one junction node)' };
      if ((j.dividedNodes || 0) < n) return { kind: 'nearby', complex: false, text: `${n} junction nodes close together, but not all on a divided road, so not an H or #` };
      const kind = n === 2 ? 'H' : n === 3 ? 'partial #' : n === 4 ? '#' : 'large complex';
      return { kind, complex: true, text: `${kind} intersection (${n} junction nodes on divided roads)` };
    }

    // Junction box hints, for movements through complex (H / #) intersections only.
    // info: [{ id, label, internal: [segIds], segLen: {id: m}, busy, quiet, worstLive, complex }]
    function jbHints(info, threshold = 30, maxLen = 50) {
      const hints = [];
      info = info.filter(x => x.complex === true);
      const peakOf = x => Math.max(x.busy ?? -Infinity, x.worstLive ?? -Infinity);
      for (let i = 0; i < info.length; i++) {
        for (let k = i + 1; k < info.length; k++) {
          const a = info[i], b = info[k];
          const shared = a.internal.filter(id => b.internal.map(String).includes(String(id)));
          if (!shared.length) continue;
          const pa = peakOf(a), pb = peakOf(b);
          if (!Number.isFinite(pa) || !Number.isFinite(pb)) continue;
          const diff = Math.abs(pa - pb);
          if (diff >= threshold) {
            hints.push({ kind: 'shared', a: a.id, b: b.id, shared, diff,
              text: `“${a.label}” and “${b.label}” share internal segment${shared.length > 1 ? 's' : ''} ${shared.join(', ')} but their busiest delays differ by ${fmtDur(diff)} (${fmtDur(pa)} vs ${fmtDur(pb)}). Segment and node timing has to average them; a junction box would time each path separately.` });
          }
        }
      }
      for (const x of info) {
        const peak = peakOf(x);
        if (!Number.isFinite(peak) || x.quiet === null || x.quiet === undefined) continue;
        const short = x.internal.filter(id => x.segLen[id] !== undefined && x.segLen[id] !== null && x.segLen[id] <= maxLen);
        if (short.length && peak - x.quiet >= 2 * threshold) {
          hints.push({ kind: 'short', a: x.id, shared: short, diff: peak - x.quiet,
            text: `“${x.label}” goes from ${fmtDur(x.quiet)} to ${fmtDur(peak)} of delay at peak and crosses short internal segment${short.length > 1 ? 's' : ''} (${short.map(id => `${id}: ${Math.round(x.segLen[id])} m`).join(', ')}). Queues spanning short internal segments are the classic junction box case.` });
        }
      }
      return hints;
    }

    const csvCell = v => {
      if (v === null || v === undefined) return '';
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const localStamp = ms => {
      const d = new Date(ms), p = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
    };

    function toCSV(movements, samples) {
      const byId = Object.fromEntries(movements.map(m => [m.id, m]));
      const head = ['movement', 'label', 'from_segment', 'to_segment', 'kind', 'sweep', 'departure_local', 'sampled_local',
        'typical_s', 'live_s', 'freeflow_s', 'typical_delay_s', 'live_delay_s', 'distance_m', 'segments', 'on_selected_segments',
        'path'];
      const rows = [head.join(',')];
      for (const s of samples.slice().sort((a, b) => a.t - b.t || a.dep - b.dep)) {
        const m = byId[s.m] || {};
        const r2 = v => (v === null || v === undefined || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);
        const hasFree = s.free !== null && s.free !== undefined;
        rows.push([s.m, m.label, m.from, m.to, s.kind, s.sweep || '', localStamp(s.dep), localStamp(s.t),
          r2(s.typical), r2(s.live), r2(s.free), hasFree ? r2(s.typical - s.free) : null,
          hasFree ? r2(s.live - s.free) : null, Math.round(s.dist || 0), s.n, s.on ? 'yes' : 'no',
          s.path].map(csvCell).join(','));
      }
      return rows.join('\n');
    }

    // Durations as minutes and seconds: 43 s, 2 min 05 s, 1 h 04 min 10 s. signed adds +/−.
    function fmtDur(v, signed = false) {
      if (v === null || v === undefined || !Number.isFinite(v)) return '–';
      const r = Math.round(v), neg = r < 0, a = Math.abs(r);
      const h = Math.floor(a / 3600), m = Math.floor((a % 3600) / 60), sec = a % 60;
      const ss = String(sec).padStart(2, '0'), mm = String(m).padStart(2, '0');
      const body = h ? `${h} h ${mm} min ${ss} s` : m ? `${m} min ${ss} s` : `${sec} s`;
      return (neg ? '−' : signed ? '+' : '') + body;
    }
    // Compact m:ss for chart axes: 0:43, 2:05, -0:30.
    function fmtClock(v) {
      const r = Math.round(v), a = Math.abs(r);
      return `${r < 0 ? '-' : ''}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`;
    }
    return { classifyJunction, fmtDur, fmtClock, num, hav, lineMidpoint, firstRoute, summarizeRoute, valueOf, profileOffsets, minuteOfDay, movementStats, jbHints, toCSV, localStamp };
  })();
  /* ENGINE END */

  // ---------------- WME part ----------------
  function init() {
    const sdk = PAGE.getWmeSdk({ scriptId: SCRIPT_ID, scriptName: SCRIPT_NAME });
    const COLORS = ['#1a73e8', '#d93025', '#188038', '#f29900', '#9334e6', '#00838f', '#c2185b', '#5d4037'];
    const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const DEF = { logEvery: 5, profStep: 60, profDay: 'next24', jbThreshold: 30, maxMedian: 50, showMoves: true, logging: false };
    const settings = Object.assign({}, DEF);
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      for (const k of ['showMoves', 'logging']) if (typeof s[k] === 'boolean') settings[k] = s[k];
      if ([5, 10, 15, 30].includes(s.logEvery)) settings.logEvery = s.logEvery;
      if ([30, 60].includes(s.profStep)) settings.profStep = s.profStep;
      if (s.profDay === 'next24' || /^[0-6]$/.test(String(s.profDay))) settings.profDay = String(s.profDay);
      if (Number.isFinite(s.jbThreshold) && s.jbThreshold > 0) settings.jbThreshold = s.jbThreshold;
      if (Number.isFinite(s.maxMedian) && s.maxMedian >= 5 && s.maxMedian <= 300) settings.maxMedian = s.maxMedian;
    } catch (e) { /* defaults */ }
    const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* */ } };

    let data = { movements: [], samples: [], sweep: 0 };
    try {
      const d = JSON.parse(localStorage.getItem(DATA_KEY) || 'null');
      if (d && Array.isArray(d.movements) && Array.isArray(d.samples)) data = { movements: d.movements, samples: d.samples, sweep: d.sweep || 0 };
    } catch (e) { /* empty */ }
    let saveTimer = null;
    const saveData = () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        if (data.samples.length > MAX_SAMPLES) data.samples = data.samples.slice(-MAX_SAMPLES);
        try { localStorage.setItem(DATA_KEY, JSON.stringify(data)); }
        catch (e) { setStatus('Could not save data (browser storage full?). Export and clear old samples.'); }
      }, 300);
    };

    let ui = {};
    const paths = {};          // movement id -> latest route summary (this session)
    let sweeping = false, cancelSweep = false;
    let logTimer = null, logBusy = false, lastLog = null;

    const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const fmtS = v => Engine.fmtDur(v);
    const fmtSigned = v => Engine.fmtDur(v, true);
    const clock = ms => { const d = new Date(ms); return `${DAYS[d.getDay()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    function setStatus(t) { if (ui.status) ui.status.textContent = t; }

    // ---------- intersection shape ----------
    // Not part of an intersection: walking trail, pedestrian boardwalk, ferry, stairway, private road,
    // railroad, runway, parking lot road.
    const NON_JUNCTION_TYPES = new Set([5, 10, 15, 16, 17, 18, 19, 20]);
    const getSeg = id => { try { return sdk.DataModel.Segments.getById({ segmentId: Number(id) }) || null; } catch (e) { return null; } };
    const getNode = id => { try { return sdk.DataModel.Nodes.getById({ nodeId: Number(id) }) || null; } catch (e) { return null; } };
    const roadLike = sg => sg && sg.isDrivable !== false && !NON_JUNCTION_TYPES.has(sg.roadType);

    // The junction cluster the movement goes through: its junction nodes, joined by short drivable
    // segments (up to maxMedian m), and how many of those nodes sit on a divided road (have a one-way
    // carriageway leaving the cluster). Needs the intersection loaded in WME.
    function junctionCluster(m) {
      const cur = paths[m.id];
      const a = getSeg(m.from), b = getSeg(m.to);
      if (!cur || !a || !b) return { loaded: false };
      const maxLen = settings.maxMedian;
      const internal = cur.internal.map(getSeg);
      if (internal.some(x => !x)) return { loaded: false };
      for (const sg of internal) if (sg.length > maxLen) return { loaded: true, longInternal: { id: sg.id, len: sg.length } };
      const nodes = new Set(), inner = new Set(internal.map(sg => sg.id));
      for (const sg of internal) for (const n of [sg.fromNodeId, sg.toNodeId]) if (n !== null && n !== undefined) nodes.add(n);
      if (!internal.length) for (const n of [a.fromNodeId, a.toNodeId]) if (n !== null && n !== undefined && (n === b.fromNodeId || n === b.toNodeId)) nodes.add(n);
      if (!nodes.size) return { loaded: true, nodeCount: 0, dividedNodes: 0 };
      const ends = new Set([a.id, b.id]);
      const queue = [...nodes];
      while (queue.length && nodes.size <= 8) {
        const nd = getNode(queue.shift());
        if (!nd) return { loaded: false };
        for (const sid of nd.connectedSegmentIds || []) {
          if (ends.has(sid) || inner.has(sid)) continue;
          const sg = getSeg(sid);
          if (!roadLike(sg) || !(sg.length <= maxLen)) continue;
          inner.add(sid);
          for (const n of [sg.fromNodeId, sg.toNodeId]) if (n !== null && n !== undefined && !nodes.has(n)) { nodes.add(n); queue.push(n); }
        }
      }
      let dividedNodes = 0;
      for (const nid of nodes) {
        const nd = getNode(nid);
        if (!nd) return { loaded: false };
        if ((nd.connectedSegmentIds || []).some(sid => !inner.has(sid) && (sg => roadLike(sg) && !sg.isTwoWay)(getSeg(sid)))) dividedNodes++;
      }
      return { loaded: true, nodeCount: nodes.size, dividedNodes, nodes: [...nodes], inner: [...inner] };
    }

    // Classify, and remember the answer so it survives panning away from the intersection.
    function junctionOf(m) {
      const c = Engine.classifyJunction(junctionCluster(m), settings.maxMedian);
      if (c.kind !== 'unknown') {
        const keep = { kind: c.kind, complex: c.complex, text: c.text, maxMedian: settings.maxMedian };
        if (!m.junction || m.junction.text !== keep.text || m.junction.maxMedian !== keep.maxMedian) { m.junction = keep; saveData(); }
        return c;
      }
      return m.junction && m.junction.maxMedian === settings.maxMedian ? m.junction : c;
    }

    // ---------- segment links ----------
    // Where a segment is: its loaded geometry midpoint, else where a stored route entered it.
    function segPoint(id) {
      try {
        const sg = sdk.DataModel.Segments.getById({ segmentId: Number(id) });
        if (sg && sg.geometry) return Engine.lineMidpoint(sg.geometry.coordinates);
      } catch (e) { /* not loaded */ }
      for (const k of Object.keys(paths)) {
        const hit = (paths[k].segs || []).find(x => String(x.id) === String(id) && x.at);
        if (hit) return hit.at;
      }
      for (const m of data.movements) {
        if (String(m.from) === String(id)) return m.a;
        if (String(m.to) === String(id)) return m.b;
      }
      return null;
    }
    // WME permalink for one segment (Ctrl/middle-click opens it in a new tab).
    function segPermalink(id) {
      const q = new URLSearchParams();
      try { const env = new URLSearchParams(PAGE.location.search).get('env'); if (env) q.set('env', env); } catch (e) { /* */ }
      const p = segPoint(id);
      if (p) { q.set('lon', p[0].toFixed(6)); q.set('lat', p[1].toFixed(6)); q.set('zoomLevel', '18'); }
      q.set('segments', String(id));
      let base = 'https://www.waze.com/editor';
      try { base = `${PAGE.location.origin}${PAGE.location.pathname}`; } catch (e) { /* */ }
      return `${base}?${q.toString()}`;
    }
    const segLink = id => `<a href="${esc(segPermalink(id))}" class="tw-seg" data-seg="${esc(id)}" target="_blank" rel="noopener" title="Select segment ${esc(id)} (Ctrl+click: open in a new tab)">${esc(id)}</a>`;
    // Escape text, then turn the given segment IDs (whole numbers only) into links.
    function linkSegs(text, ids) {
      let html = esc(text);
      const uniq = [...new Set((ids || []).map(String))].filter(x => /^\d+$/.test(x)).sort((a, b) => b.length - a.length);
      if (!uniq.length) return html;
      const re = new RegExp(`(^|[^\\d])(${uniq.join('|')})(?![\\d])`, 'g');
      return html.replace(re, (all, pre, id) => `${pre}${segLink(id)}`);
    }
    // Plain click: select the segment here (pan to it first if WME hasn't loaded it).
    async function selectSeg(id) {
      const segmentId = Number(id);
      const pick = () => { sdk.Editing.setSelection({ selection: { ids: [segmentId], objectType: 'segment' } }); };
      let loaded = null;
      try { loaded = sdk.DataModel.Segments.getById({ segmentId }); } catch (e) { /* */ }
      try {
        const p = segPoint(id);
        if (p) {
          const wait = loaded ? null : sdk.Events.once({ eventName: 'wme-map-data-loaded' });
          sdk.Map.setMapCenter({ lonLat: { lon: p[0], lat: p[1] }, zoomLevel: Math.max(sdk.Map.getZoomLevel(), 17) });
          if (wait) await Promise.race([wait, sleep(8000)]);
        }
        pick();
        setStatus(`Selected segment ${id}.`);
      } catch (e) {
        setStatus(`Could not select segment ${id}${segPoint(id) ? '' : ' (its location is not known yet; route the movement first)'}. Ctrl+click opens it in a new tab.`);
      }
    }
    function wireSegLinks(root) {
      root.querySelectorAll('.tw-seg').forEach(el => el.addEventListener('click', e => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; // let the browser open the permalink
        e.preventDefault();
        selectSeg(el.dataset.seg);
      }));
    }

    // ---------- requests ----------
    function gmGet(url, timeout = 30000) {
      return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
          method: 'GET', url, timeout,
          onload: r => {
            if (r.status !== 200) return reject(new Error(`Server answered HTTP ${r.status}.`));
            try { resolve(JSON.parse(r.responseText)); } catch (e) { reject(new Error('Reply was not JSON.')); }
          },
          onerror: () => reject(new Error('Could not reach the server.')),
          ontimeout: () => reject(new Error('Server timed out.')),
        });
      });
    }

    function regionCode() {
      let rc = '';
      try { rc = String(sdk.Settings.getRegionCode() || '').toLowerCase(); } catch (e) { /* */ }
      if (!rc) try { rc = String((sdk.DataModel.Countries.getTopCountry() || {}).regionCode || '').toLowerCase(); } catch (e) { /* */ }
      return rc;
    }
    function routingUrl() {
      const rc = regionCode();
      const AM = 'https://routing-livemap-am.waze.com/RoutingManager/routingRequest';
      const ROW = 'https://routing-livemap-row.waze.com/RoutingManager/routingRequest';
      if (rc === 'il') return 'https://routing-livemap-il.waze.com/RoutingManager/routingRequest';
      if (rc === 'usa' || rc === 'us' || rc === 'na') return AM;
      if (rc === 'row') return ROW;
      try { return sdk.Map.getMapCenter().lon < -30 ? AM : ROW; } catch (e) { return AM; }
    }

    // One routing request at a time, spaced out, so the server isn't hammered.
    let chain = Promise.resolve();
    function queued(fn) {
      const p = chain.then(fn).then(async r => { await sleep(REQUEST_GAP_MS); return r; }, async e => { await sleep(REQUEST_GAP_MS); throw e; });
      chain = p.catch(() => {});
      return p;
    }

    async function routeMovement(m, at) {
      const params = {
        from: `x:${m.a[0]} y:${m.a[1]}`, to: `x:${m.b[0]} y:${m.b[1]}`, at: Math.max(0, Math.round(at || 0)),
        returnJSON: 'true', returnGeometries: 'true', returnInstructions: 'false', timeout: 60000, nPaths: 1,
        clientVersion: '4.0.0', type: 'HISTORIC_TIME', vehicleType: 'PRIVATE',
        options: 'AVOID_TOLL_ROADS:f,AVOID_PRIMARIES:f,AVOID_FERRIES:f,AVOID_DANGEROUS_TURNS:f,ALLOW_UTURNS:t,AVOID_LONG_TRAILS:t',
      };
      const url = `${routingUrl()}?${Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
      const { response, coords } = Engine.firstRoute(await gmGet(url, 60000));
      return Engine.summarizeRoute(response, coords, m.from, m.to);
    }

    function pushSample(m, kind, s, at, sweep, t0) {
      data.samples.push({
        m: m.id, kind, sweep: sweep || 0, t: Date.now(), dep: t0 + at * 60000, at,
        typical: s.typical, live: s.live, free: s.free, dist: Math.round(s.dist), n: s.path.length, on: s.onPath ? 1 : 0,
        path: s.path.join(' '),
      });
    }

    // ---------- map layers ----------
    const layerOk = {};
    function ensureLayer(name) {
      if (layerOk[name]) return true;
      const ctx = {
        getLabel: ({ feature }) => (feature && feature.properties && feature.properties.label) || '',
        getColor: ({ feature }) => (feature && feature.properties && feature.properties.color) || '#1a73e8',
        getWidth: ({ feature }) => (feature && feature.properties && feature.properties.width) || 5,
        getOpacity: ({ feature }) => (feature && feature.properties && feature.properties.opacity) || 0.8,
        getDash: ({ feature }) => (feature && feature.properties && feature.properties.dash) || 'solid',
      };
      const rules = [
        { predicate: p => p.kind === 'line', style: { strokeColor: '${getColor}', strokeWidth: '${getWidth}', strokeOpacity: '${getOpacity}', strokeDashstyle: '${getDash}', strokeLinecap: 'round' } },
        { predicate: (p, z) => p.kind === 'label' && z >= 16, style: { pointRadius: 0, fillOpacity: 0, strokeOpacity: 0, label: '${getLabel}', fontColor: '#111', fontSize: '10px', fontWeight: 'bold', labelOutlineColor: '#fff', labelOutlineWidth: 3 } },
        { predicate: (p, z) => p.kind === 'label' && z < 16, style: { pointRadius: 0, fillOpacity: 0, strokeOpacity: 0 } },
        { predicate: p => p.kind === 'end', style: { pointRadius: 8, fillColor: '${getColor}', fillOpacity: 1, strokeColor: '#fff', strokeWidth: 2, label: '${getLabel}', fontColor: '#fff', fontSize: '11px', fontWeight: 'bold' } },
      ];
      try {
        sdk.Map.addLayer({ layerName: name, styleContext: ctx, styleRules: rules });
        layerOk[name] = true;
      } catch (e) {
        try {
          sdk.Map.addLayer({ layerName: name, styleRules: rules.map(r => ({ predicate: r.predicate, style: Object.fromEntries(Object.entries(r.style).filter(([, v]) => !String(v).includes('${'))) })) });
          layerOk[name] = true;
        } catch (e2) { console.warn(`${SCRIPT_NAME}: map layer ${name} unavailable`, e2); }
      }
      return !!layerOk[name];
    }
    function clearLayer(name) { if (layerOk[name]) try { sdk.Map.removeAllFeaturesFromLayer({ layerName: name }); } catch (e) { /* */ } }
    // Take the layer off the map altogether (not just empty it) when there is nothing to show.
    function dropLayer(name) {
      if (!layerOk[name]) return;
      try { sdk.Map.removeLayer({ layerName: name }); } catch (e) { clearLayer(name); return; }
      layerOk[name] = false;
    }
    // Let clicks through our drawing to WME's own layers. OpenLayers gives each vector layer its own
    // full-map <div>/<svg>; a script layer stacked above the roads layer would otherwise catch the
    // clicks meant for segments. Our features are display-only, so none of them needs the mouse.
    function passThrough(layerName, featureId) {
      const apply = () => {
        let el = null;
        try { el = sdk.Map.getFeatureDomElement({ layerName, featureId }); } catch (e) { /* */ }
        if (!el || !el.style) return false;
        el.style.pointerEvents = 'none';
        const svg = el.ownerSVGElement;
        if (svg) svg.style.pointerEvents = 'none';
        const div = (el.closest && el.closest('.olLayerDiv')) || (svg && svg.parentElement) || null;
        if (div && div.style) div.style.pointerEvents = 'none';
        return true;
      };
      if (!apply()) setTimeout(apply, 0);
    }
    function addFeatures(name, f) {
      if (!f.length) return;
      try { sdk.Map.addFeaturesToLayer({ layerName: name, features: f }); }
      catch (e) { for (const x of f) try { sdk.Map.addFeatureToLayer({ layerName: name, feature: x }); } catch (e2) { /* */ } }
    }

    // In Lemon Box this tool sits in a foldable section; draw only while it is open.
    let boxSection = null;
    const sectionOpen = () => !boxSection || boxSection.open;

    function drawMoves() {
      if (!settings.showMoves || !data.movements.length || !sectionOpen()) { dropLayer(MOVE_LAYER); return; }
      clearLayer(MOVE_LAYER);
      if (!ensureLayer(MOVE_LAYER)) return;
      const f = [];
      let id = 0;
      data.movements.forEach((m, i) => {
        const s = paths[m.id];
        if (s && s.coords.length > 1) {
          f.push({ id: `twm${id++}`, type: 'Feature', geometry: { type: 'LineString', coordinates: s.coords },
            properties: { kind: 'line', color: m.color, width: 5, opacity: 0.85, dash: 'dash' } });
        }
        f.push({ id: `twm${id++}`, type: 'Feature', geometry: { type: 'Point', coordinates: m.a }, properties: { kind: 'end', color: m.color, label: `${i + 1}` } });
        f.push({ id: `twm${id++}`, type: 'Feature', geometry: { type: 'Point', coordinates: m.b }, properties: { kind: 'end', color: m.color, label: `${i + 1}›` } });
      });
      addFeatures(MOVE_LAYER, f);
      if (f.length) passThrough(MOVE_LAYER, f[0].id);
    }

    // ---------- 1. movements ----------
    function streetName(seg) {
      try {
        const st = seg.primaryStreetId ? sdk.DataModel.Streets.getById({ streetId: seg.primaryStreetId }) : null;
        return (st && st.name) || `#${seg.id}`;
      } catch (e) { return `#${seg.id}`; }
    }

    async function addMovement() {
      let sel = null;
      try { sel = sdk.Editing.getSelection(); } catch (e) { /* */ }
      if (!sel || sel.objectType !== 'segment' || !sel.ids || sel.ids.length !== 2) {
        return setStatus('Select exactly two segments: the approach first, then Ctrl+click the exit.');
      }
      const segs = sel.ids.map(id => sdk.DataModel.Segments.getById({ segmentId: id }));
      if (segs.some(x => !x || !x.geometry)) return setStatus('Could not read the selected segments.');
      const label = (ui.label.value || '').trim() || `${streetName(segs[0])} → ${streetName(segs[1])}`;
      const used = new Set(data.movements.map(m => m.color));
      const m = {
        id: Date.now().toString(36), label, from: segs[0].id, to: segs[1].id,
        a: Engine.lineMidpoint(segs[0].geometry.coordinates), b: Engine.lineMidpoint(segs[1].geometry.coordinates),
        color: COLORS.find(c => !used.has(c)) || COLORS[data.movements.length % COLORS.length], created: Date.now(),
      };
      data.movements.push(m);
      ui.label.value = '';
      saveData();
      setStatus(`Added “${label}”. Routing it once to check the path…`);
      try {
        const s = await queued(() => routeMovement(m, 0));
        paths[m.id] = s;
        pushSample(m, 'live', s, 0, 0, Date.now());
        saveData();
        setStatus(s.onPath ? `“${label}”: ${s.path.length} segments, ${fmtS(s.typical)} typical. Check the dashed path on the map goes the way you mean.`
          : `“${label}”: the server's route did not start and end on the selected segments. Check the dashed path on the map.`);
      } catch (e) { setStatus(`“${label}” added, but routing failed: ${e.message}`); }
      renderAll();
      drawMoves();
    }

    async function routeNow(m) {
      setStatus(`Routing “${m.label}”…`);
      try {
        const s = await queued(() => routeMovement(m, 0));
        paths[m.id] = s;
        pushSample(m, 'live', s, 0, 0, Date.now());
        saveData();
        setStatus(`“${m.label}”: typical ${fmtS(s.typical)}, live ${fmtS(s.live)}${s.free !== null ? `, free-flow ${fmtS(s.free)}` : ''}.`);
      } catch (e) { setStatus(`Routing failed: ${e.message}`); }
      renderAll();
      drawMoves();
    }

    function removeMovement(m) {
      if (!PAGE.confirm(`Remove “${m.label}” and its ${data.samples.filter(s => s.m === m.id).length} samples?`)) return;
      data.movements = data.movements.filter(x => x.id !== m.id);
      data.samples = data.samples.filter(s => s.m !== m.id);
      delete paths[m.id];
      saveData();
      renderAll();
      drawMoves();
    }

    async function runProfile() {
      if (sweeping) { cancelSweep = true; setStatus('Stopping after the current request…'); return; }
      if (!data.movements.length) return setStatus('Add a movement first.');
      const offs = Engine.profileOffsets(settings.profDay, settings.profStep, new Date());
      if (!offs.length) return setStatus('That day is more than a week ahead; the server only plans a week out.');
      const ms = data.movements.slice();
      const total = offs.length * ms.length;
      const sweep = ++data.sweep;
      const t0 = Date.now();
      sweeping = true; cancelSweep = false;
      ui.profBtn.textContent = 'Stop profile';
      let done = 0, fails = 0, lastErr = '';
      for (const at of offs) {
        for (const m of ms) {
          if (cancelSweep) break;
          try {
            const s = await queued(() => routeMovement(m, at));
            pushSample(m, 'profile', s, at, sweep, t0);
            if (!paths[m.id]) paths[m.id] = s;
          } catch (e) { fails++; lastErr = e.message; }
          done++;
          setStatus(`Typical-day profile: ${done}/${total} requests${fails ? ` (${fails} failed)` : ''}…`);
        }
        if (cancelSweep) break;
        if (done % (ms.length * 4) === 0) { saveData(); renderAll(); }
      }
      sweeping = false;
      ui.profBtn.textContent = 'Build typical-day profile';
      saveData();
      renderAll();
      drawMoves();
      setStatus(`${cancelSweep ? 'Profile stopped' : 'Profile done'}: ${done - fails} of ${total} requests answered${fails ? `; last error: ${lastErr}` : ''}.`);
    }

    async function logTick() {
      clearTimeout(logTimer);
      if (!settings.logging) return;
      if (logBusy || sweeping) { logTimer = setTimeout(logTick, 60000); return; }
      logBusy = true;
      const ms = data.movements.slice();
      let fails = 0;
      if (ms.length) {
        const t0 = Date.now();
        for (const m of ms) {
          try {
            const s = await queued(() => routeMovement(m, 0));
            paths[m.id] = s;
            pushSample(m, 'live', s, 0, 0, t0);
          } catch (e) { fails++; }
        }
        lastLog = Date.now();
        saveData();
        renderAll();
        drawMoves();
        setStatus(`Logged ${ms.length - fails}/${ms.length} movement${ms.length === 1 ? '' : 's'} at ${clock(lastLog)}. Next in ${settings.logEvery} min.`);
      }
      logBusy = false;
      if (settings.logging) logTimer = setTimeout(logTick, settings.logEvery * 60000);
    }
    function setLogging(on) {
      settings.logging = on;
      saveSettings();
      clearTimeout(logTimer);
      if (on) logTick();
      renderLogState();
    }
    function renderLogState() {
      if (!ui.logBtn) return;
      ui.logBtn.textContent = settings.logging ? 'Stop live log' : 'Start live log';
      ui.logBtn.className = `waze-btn waze-btn-small ${settings.logging ? 'waze-btn-red' : 'waze-btn-white'}`;
      ui.logState.textContent = settings.logging ? `● Logging every ${settings.logEvery} min${lastLog ? ` · last ${clock(lastLog)}` : ''}. Keep this WME tab open and the computer awake.` : '';
    }

    // ---------- 2. compare ----------
    function chartSvg(st, color) {
      const W = 300, H = 92, L = 34, B = 16, T = 6;
      const prof = st.profile.map(s => ({ x: Engine.minuteOfDay(s.dep), y: Engine.valueOf(s, 'typical') })).filter(p => p.y !== null).sort((a, b) => a.x - b.x);
      const live = st.live.map(s => ({ x: Engine.minuteOfDay(s.t), y: Engine.valueOf(s, 'live'), slow: s.free > 0 && s.live / s.free >= 1.5 })).filter(p => p.y !== null);
      if (!prof.length && !live.length) return '';
      const ys = prof.concat(live).map(p => p.y);
      const lo = Math.min(0, ...ys), hi = Math.max(30, ...ys) * 1.1;
      const X = m => L + (m / 1440) * (W - L - 4);
      const Y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
      const grid = [0, 6, 12, 18, 24].map(h => `<line x1="${X(h * 60)}" y1="${T}" x2="${X(h * 60)}" y2="${H - B}" stroke="#eee"/><text x="${X(h * 60)}" y="${H - 4}" font-size="9" text-anchor="middle" fill="#777">${h}h</text>`).join('');
      const yl = [lo, (lo + hi) / 2, hi].map(v => `<text x="${L - 3}" y="${Y(v) + 3}" font-size="9" text-anchor="end" fill="#777">${Engine.fmtClock(v)}</text>`).join('');
      const line = prof.length > 1 ? `<polyline fill="none" stroke="${color}" stroke-width="2" points="${prof.map(p => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ')}"/>` : '';
      const dots = live.map(p => `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="2.6" fill="${p.slow ? '#e53935' : '#333'}" fill-opacity="0.75"/>`).join('');
      return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="display:block;margin-top:4px" role="img" aria-label="Delay by time of day">
        <line x1="${L}" y1="${H - B}" x2="${W - 4}" y2="${H - B}" stroke="#bbb"/>${grid}${yl}${line}${dots}</svg>
        <div style="font-size:10px;color:#777">${st.basis === 'delay' ? 'Delay over free-flow (min:sec)' : 'Time (min:sec)'} by time of day · line: typical profile · dots: live log (red = 1.5× free-flow time or worse)</div>`;
    }

    function renderAll() {
      renderLogState();
      if (!ui.moveOut) return;
      const ms = data.movements;
      if (!ms.length) {
        ui.moveOut.innerHTML = '<div style="color:#777">No movements yet. Select an approach segment, Ctrl+click the exit segment, then “Add selected”.</div>';
        ui.cmpOut.innerHTML = '';
        return;
      }
      const info = [];
      const cards = ms.map((m, i) => {
        const samples = data.samples.filter(s => s.m === m.id);
        const st = Engine.movementStats(samples);
        const cur = paths[m.id];
        const lat = st.latest;
        const segLen = {};
        if (cur) for (const sg of cur.segs) if (sg.len !== null) segLen[sg.id] = Math.max(segLen[sg.id] || 0, sg.len);
        const internal = cur ? cur.internal : lat ? lat.path.split(' ').slice(1, -1) : [];
        const jn = junctionOf(m);
        info.push({ id: m.id, label: m.label, internal, segLen, busy: st.busy ? st.busy.v : null, quiet: st.quiet ? st.quiet.v : null, worstLive: st.worstLive ? st.worstLive.v : null, complex: jn.complex, jtext: jn.text });
        const jColor = jn.complex === true ? '#1b5e20' : jn.complex === false ? '#555' : '#b36b00';
        const jLine = `<div style="font-size:11px;color:${jColor}">Intersection: ${esc(jn.text)}${jn.complex === false ? ' · junction box not appropriate' : ''}</div>`;
        const warn = [];
        if (lat && !lat.on) warn.push('route did not start/end on the selected segments');
        if (st.pathChanges) warn.push(`path changed ${st.pathChanges}× between samples`);
        if (st.flat) warn.push('every departure time gave the same typical time, so the server may ignore departure time here');
        const nowLine = lat
          ? `Free-flow ${fmtS(lat.free)} · typical ${fmtS(lat.typical)}${lat.free !== null ? ` (${fmtSigned(lat.typical - lat.free)})` : ''} · live ${fmtS(lat.live)}${lat.free !== null ? ` (${fmtSigned(lat.live - lat.free)})` : ''} <span style="color:#888">· ${clock(lat.t)}</span>`
          : 'Not routed yet.';
        const profLine = st.quiet
          ? `Typical day (${st.profile.length} departures from ${clock(st.profile[0].dep)}): quietest ${fmtSigned(st.quiet.v)} at ${clock(st.quiet.dep)} · busiest <b>${fmtSigned(st.busy.v)}</b> at ${clock(st.busy.dep)}`
          : '';
        const liveLine = st.live.length
          ? `Live log: ${st.live.length} sample${st.live.length === 1 ? '' : 's'}${st.worstLive ? ` · worst <b>${fmtSigned(st.worstLive.v)}</b> at ${clock(st.worstLive.t)}${st.worstLive.ratio ? ` (${st.worstLive.ratio.toFixed(1)}× free-flow)` : ''}` : ''}`
          : '';
        return `<div style="margin-top:8px;padding:5px 6px;border-left:4px solid ${m.color};background:#fafafa">
          <div><b>${i + 1}. ${esc(m.label)}</b>
            <span style="float:right"><a href="#" class="tw-route" data-i="${i}" title="Route it now">route</a> · <a href="#" class="tw-show" data-i="${i}" title="Centre the map on it">show</a> · <a href="#" class="tw-del" data-i="${i}" title="Remove" style="color:#c62828">✕</a></span></div>
          <div style="font-size:11px;color:#666">segment ${segLink(m.from)} → ${segLink(m.to)}${lat ? ` · ${lat.n} segments, ${Math.round(lat.dist)} m` : ''}${internal.length ? ` · internal: ${internal.map(segLink).join(', ')}` : ''}</div>
          ${jLine}
          <div style="font-size:12px;margin-top:2px">${nowLine}</div>
          ${profLine ? `<div style="font-size:12px">${profLine}</div>` : ''}
          ${liveLine ? `<div style="font-size:12px">${liveLine}</div>` : ''}
          ${warn.length ? `<div style="font-size:11px;color:#b36b00">⚠ ${esc(warn.join('; '))}</div>` : ''}
          ${chartSvg(st, m.color)}
        </div>`;
      });
      ui.moveOut.innerHTML = cards.join('');
      wireSegLinks(ui.moveOut);
      ui.moveOut.querySelectorAll('.tw-route').forEach(el => el.addEventListener('click', e => { e.preventDefault(); routeNow(ms[Number(el.dataset.i)]); }));
      ui.moveOut.querySelectorAll('.tw-del').forEach(el => el.addEventListener('click', e => { e.preventDefault(); removeMovement(ms[Number(el.dataset.i)]); }));
      ui.moveOut.querySelectorAll('.tw-show').forEach(el => el.addEventListener('click', e => {
        e.preventDefault();
        const m = ms[Number(el.dataset.i)];
        try { sdk.Map.setMapCenter({ lonLat: { lon: (m.a[0] + m.b[0]) / 2, lat: (m.a[1] + m.b[1]) / 2 }, zoomLevel: Math.max(sdk.Map.getZoomLevel(), 17) }); } catch (e2) { /* */ }
      }));

      const hints = Engine.jbHints(info, settings.jbThreshold, settings.maxMedian);
      const haveData = info.some(x => x.busy !== null || x.worstLive !== null);
      const left = info.filter(x => x.complex !== true);
      const leftOut = left.length
        ? `<div style="font-size:11px;color:#555;margin-top:4px"><b>Not considered</b> (junction boxes are only for complex H / # intersections):${left.map(x => `<div style="margin-left:8px">· “${esc(x.label)}”: ${esc(x.jtext)}</div>`).join('')}</div>`
        : '';
      ui.cmpOut.innerHTML = `
        <div style="font-weight:bold;margin-top:4px">Junction box hints</div>
        ${!haveData ? '<div style="color:#777">Build a profile or log some samples first.</div>'
          : hints.length ? hints.map(h => `<div style="margin-top:4px;padding:4px;background:#fff8e1;border-left:3px solid #f9a825">${linkSegs(h.text, h.shared)}</div>`).join('')
            : info.some(x => x.complex === true)
              ? `<div style="color:#555">Nothing flagged at a ${Engine.fmtDur(settings.jbThreshold)} threshold.</div>`
              : '<div style="color:#555">No movement goes through an H or # intersection, so there is nothing to check.</div>'}
        ${leftOut}
        ${hints.length ? '<div style="font-size:10px;color:#777;margin-top:4px">Click a segment number to select it on the map; Ctrl+click opens it in a new tab.</div>' : ''}
        <div style="font-size:10px;color:#777;margin-top:4px">A heuristic, not a rule. Check the junction box guidance (and that simpler fixes don't apply) before proposing one. Delays come from Waze's routing server and only exist where Waze has enough drivers.</div>`;
      wireSegLinks(ui.cmpOut);
    }

    function exportCSV() {
      if (!data.samples.length) return setStatus('No samples to export yet.');
      const csv = Engine.toCSV(data.movements, data.samples);
      const blob = new Blob([csv], { type: 'text/csv' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `traffic-watch-${Engine.localStamp(Date.now()).replace(/[: ]/g, '-')}.csv`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      setStatus(`Exported ${data.samples.length} samples.`);
    }

    function clearSamples() {
      if (!PAGE.confirm(`Delete all ${data.samples.length} samples? Movements are kept.`)) return;
      data.samples = [];
      saveData();
      renderAll();
      setStatus('Samples cleared.');
    }

    // ---------- UI ----------
    async function buildTab() {
      const { tabLabel, tabPane } = await sdk.Sidebar.registerScriptTab();
      if (tabPane.parentElement && tabPane.parentElement.tagName === 'DETAILS') {
        boxSection = tabPane.parentElement;
        boxSection.addEventListener('toggle', () => drawMoves());
      }
      tabLabel.textContent = 'Traffic';
      tabLabel.title = SCRIPT_NAME;
      const opt = (v, t, cur) => `<option value="${v}"${String(cur) === String(v) ? ' selected' : ''}>${t}</option>`;
      tabPane.innerHTML = `
        <div style="padding:8px;font-size:13px">
          <h4 style="margin:0 0 4px">${SCRIPT_NAME} <small>v${VERSION}</small></h4>
          <p style="margin:0 0 6px;font-size:12px">Real Waze timing from the routing server: movements through an intersection, typical-day profile, live log, and a peak vs off-peak comparison. Nothing is edited.</p>
          <div id="tw-status" style="font-style:italic;font-size:12px;min-height:16px"></div>

          <details open style="margin-top:6px"><summary style="font-weight:bold;cursor:pointer">1. Movements</summary>
            <div style="margin:4px 0">
              <div style="font-size:11px;color:#555">Select the approach segment, Ctrl+click the exit segment, name it, then add. One movement per turn you want to compare (left, through, right, PLR exit…).</div>
              <input id="tw-label" type="text" placeholder="Name, e.g. PLR → Princess left" style="width:100%;margin:3px 0;box-sizing:border-box">
              <button id="tw-add" class="waze-btn waze-btn-small waze-btn-blue">Add selected</button>
              <label style="margin-left:4px"><input type="checkbox" id="tw-showmoves"> Draw on map</label>
              <div style="margin-top:6px;padding-top:4px;border-top:1px solid #eee">
                <b style="font-size:12px">Typical-day profile</b> <span style="font-size:11px;color:#666">(asks the server for future departures)</span><br>
                <label>Day <select id="tw-profday">${opt('next24', 'Next 24 h', settings.profDay)}${[1, 2, 3, 4, 5, 6, 0].map(d => opt(d, `Next ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d]}`, settings.profDay)).join('')}</select></label>
                <label>every <select id="tw-profstep">${opt(30, '30 min', settings.profStep)}${opt(60, '60 min', settings.profStep)}</select></label>
                <button id="tw-prof" class="waze-btn waze-btn-small waze-btn-white">Build typical-day profile</button>
                <div id="tw-profnote" style="font-size:11px;color:#666"></div>
              </div>
              <div style="margin-top:6px;padding-top:4px;border-top:1px solid #eee">
                <b style="font-size:12px">Live log</b><br>
                <label>every <select id="tw-logevery">${[5, 10, 15, 30].map(v => opt(v, `${v} min`, settings.logEvery)).join('')}</select></label>
                <button id="tw-log" class="waze-btn waze-btn-small waze-btn-white">Start live log</button>
                <div id="tw-logstate" style="font-size:11px;color:#2e7d32"></div>
              </div>
              <div id="tw-moveout" style="max-height:700px;overflow:auto"></div>
            </div>
          </details>

          <details open style="margin-top:6px"><summary style="font-weight:bold;cursor:pointer">2. Compare</summary>
            <div style="margin:4px 0">
              <label>Flag differences of <input id="tw-thr" type="number" min="5" step="5" style="width:50px"> seconds or more</label>
              <label style="display:block">Median segments up to <input id="tw-median" type="number" min="5" max="300" step="5" style="width:50px"> m count as inside one intersection</label>
              <div id="tw-cmpout"></div>
              <div style="margin-top:6px">
                <button id="tw-csv" class="waze-btn waze-btn-small waze-btn-white">Export CSV</button>
                <button id="tw-clear" class="waze-btn waze-btn-small waze-btn-white">Clear samples</button>
              </div>
            </div>
          </details>
        </div>`;
      const q = s => tabPane.querySelector(s);
      ui = {
        status: q('#tw-status'),
        label: q('#tw-label'), add: q('#tw-add'), showMoves: q('#tw-showmoves'), profDay: q('#tw-profday'), profStep: q('#tw-profstep'),
        profBtn: q('#tw-prof'), profNote: q('#tw-profnote'), logEvery: q('#tw-logevery'), logBtn: q('#tw-log'), logState: q('#tw-logstate'),
        moveOut: q('#tw-moveout'), thr: q('#tw-thr'), median: q('#tw-median'), cmpOut: q('#tw-cmpout'), csv: q('#tw-csv'), clear: q('#tw-clear'),
      };
      ui.showMoves.checked = settings.showMoves;
      ui.thr.value = settings.jbThreshold;
      ui.median.value = settings.maxMedian;

      const profNote = () => {
        const n = Engine.profileOffsets(settings.profDay, settings.profStep, new Date()).length * Math.max(1, data.movements.length);
        ui.profNote.textContent = `${n} requests, about ${Math.ceil((n * (REQUEST_GAP_MS + 400)) / 60000)} min.`;
      };
      profNote();

      ui.add.addEventListener('click', () => { addMovement().then(profNote); });
      ui.showMoves.addEventListener('change', () => { settings.showMoves = ui.showMoves.checked; saveSettings(); drawMoves(); });
      ui.profDay.addEventListener('change', () => { settings.profDay = ui.profDay.value; saveSettings(); profNote(); });
      ui.profStep.addEventListener('change', () => { settings.profStep = Number(ui.profStep.value); saveSettings(); profNote(); });
      ui.profBtn.addEventListener('click', () => runProfile());
      ui.logEvery.addEventListener('change', () => { settings.logEvery = Number(ui.logEvery.value); saveSettings(); if (settings.logging) setLogging(true); });
      ui.logBtn.addEventListener('click', () => setLogging(!settings.logging));
      ui.thr.addEventListener('change', () => {
        const v = Number(ui.thr.value);
        if (v > 0) settings.jbThreshold = v; else ui.thr.value = settings.jbThreshold;
        saveSettings(); renderAll();
      });
      ui.median.addEventListener('change', () => {
        const v = Number(ui.median.value);
        if (v >= 5 && v <= 300) settings.maxMedian = v; else ui.median.value = settings.maxMedian;
        saveSettings(); renderAll();
      });
      ui.csv.addEventListener('click', exportCSV);
      ui.clear.addEventListener('click', clearSamples);

      renderAll();
      // Re-route each movement once so its path is drawn (spaced out by the queue).
      for (const m of data.movements) {
        queued(() => routeMovement(m, 0)).then(s => { paths[m.id] = s; drawMoves(); renderAll(); }).catch(() => {});
      }
      if (settings.logging) logTick();
      try { sdk.Events.on({ eventName: 'wme-map-data-loaded', eventHandler: () => { if (data.movements.some(m => !m.junction)) renderAll(); } }); } catch (e) { /* */ }
      setStatus(data.movements.length ? `${data.movements.length} movement(s), ${data.samples.length} samples stored.` : 'Add a movement to start timing.');
    }

    const start = () => buildTab().catch(e => console.error(`${SCRIPT_NAME}: could not build tab`, e));
    if (sdk.State.isReady && sdk.State.isReady()) start();
    else sdk.Events.once({ eventName: 'wme-ready' }).then(start);
  }

  (function waitForSdk() {
    if (PAGE.SDK_INITIALIZED) PAGE.SDK_INITIALIZED.then(init);
    else setTimeout(waitForSdk, 250);
  })();
})();
});
