// ==UserScript==
// @name         WME Rank Script Guide (Canada)
// @namespace    https://greasyfork.org/users/wme-rank-script-guide
// @version      0.2.3
// @description  Shows which WME scripts fit your editor rank, matched to the Canadian locking standard and the Waze rank ladder. Pick any rank to build a list for a mentee. In Lemon Box, its list also sets the rank each Lemon Box tool is suggested for. Read-only: never edits the map.
// @match        https://www.waze.com/editor*
// @match        https://www.waze.com/*/editor*
// @match        https://beta.waze.com/editor*
// @match        https://beta.waze.com/*/editor*
// @exclude      https://www.waze.com/user/editor*
// @grant        none
// @run-at       document-end
// ==/UserScript==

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
