#!/usr/bin/env node
/* Builds the WME Lemon Box userscript from the standalone tool scripts.
 *
 * Workflow: edit a standalone script (each stays a complete, installable script of its own),
 * then run:  node build-toolbox.mjs <src-dir> <out-file> <toolbox-version>
 * and upload <out-file> to the GitHub repo below (root of the main branch, same file name).
 * Tampermonkey only updates when the version goes up, so use a higher version on every build.
 *
 * Each standalone script's body (everything after its ==/UserScript== header) is pasted in
 * VERBATIM, wrapped in (function (window, unsafeWindow) { ... })(toolboxWindow, toolboxWindow).
 * That wrapper hands the tool a stand-in for the page window whose getWmeSdk() gives an SDK
 * whose Sidebar.registerScriptTab() returns a collapsible section of the shared Lemon Box tab
 * instead of a new sidebar tab. Everything else (the SDK, W, localStorage, document) is the real
 * thing, so each tool keeps its own scriptId and settings.
 *
 * Rank locks: the Rank Script Guide is the one place that says which rank each tool needs.
 * The build reads its SCRIPTS list (entries with status 'yours', matched by tool name) and gives
 * each tool that minimum rank. In WME, Lemon Box reads the editor's rank and only starts the
 * tools at or below it; the others show as locked ("Unlocks at R3"). The guide itself is R1.
 * A tool missing from the guide stops the build, so the guide is updated with every new tool.
 * The lock is a convenience, not security: WME's own permissions still decide what can be edited.
 *
 * View as: any editor can view Lemon Box as any rank R1-R6. Viewing as a LOWER rank locks the
 * tools above it (as a mentee sees it). Viewing as a HIGHER rank shows the tools that rank gets
 * as previews (name, rank, what it does) without running them. Only the OWNER account below can
 * view as a higher rank with those tools actually running (for testing).
 *
 * Grants: the box gets the union of the tools' @grant and @connect lines. When any tool needs a
 * grant (Route Callouts needs GM_xmlhttpRequest), Tampermonkey runs the whole box in its
 * sandbox, where `window` is not the page window. So the runtime always works from the page
 * window (unsafeWindow when it exists), and passes the stand-in as both `window` and
 * `unsafeWindow` to every tool.
 *
 * Updates: @updateURL / @downloadURL point at the raw file in the GitHub repo, so every browser
 * that installed Lemon Box from that address picks up a new version on its own.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Order of sections in the tab. Add a new tool here (and to the Rank Script Guide).
const GUIDE = 'wme-rank-script-guide.user.js';
const MODULES = [
  GUIDE,
  'wme-rpp-lock-harmonizer.user.js',
  'wme-ra-to-standard-road.user.js',
  'wme-route-callouts.user.js',
  'wme-traffic-watch.user.js',
];

// Where the built file is hosted (raw file on the main branch of the repo).
const REPO_URL = 'https://github.com/lemoncitronwaze/wme-lemon-box';
// WME username that may view as a higher rank with those tools running (case ignored).
const OWNER = 'LemonCitron';
const RAW_URL = 'https://raw.githubusercontent.com/lemoncitronwaze/wme-lemon-box/main/wme-lemon-box.user.js';

const [srcDir, outFile, version] = process.argv.slice(2);
if (!srcDir || !outFile || !/^\d+\.\d+\.\d+$/.test(version || '')) {
  console.error('usage: node build-toolbox.mjs <src-dir> <out-file> <version x.y.z>');
  process.exit(1);
}

function parse(file) {
  const text = readFileSync(join(srcDir, file), 'utf8').replace(/\r\n/g, '\n');
  const m = text.match(/^\/\/ ==UserScript==\n([\s\S]*?)\n\/\/ ==\/UserScript==\n/);
  if (!m) throw new Error(`${file}: no ==UserScript== header`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const k = line.match(/^\/\/\s+@(\S+)\s+(.*)$/);
    if (k) (meta[k[1]] = meta[k[1]] || []).push(k[2].trim());
  }
  const body = text.slice(m[0].length);
  if (!/getWmeSdk\(/.test(body)) throw new Error(`${file}: body does not call getWmeSdk(`);
  if (/\bW\.userscripts\.registerSidebarTab\b/.test(body)) throw new Error(`${file}: registers its own tab outside the SDK; the wrapper cannot redirect it`);
  const name = (meta.name || [file])[0].replace(/^WME\s+/, '');
  return { file, id: file.replace(/\.user\.js$/, ''), name, version: (meta.version || ['?'])[0], meta, body };
}

const mods = MODULES.map(parse);

// Minimum rank per tool, from the guide's SCRIPTS list: { ..., r: 3, name: '...', status: 'yours' ... }.
const guide = mods.find(m => m.file === GUIDE);
const rankOf = {}, whatOf = {};
for (const e of guide.body.matchAll(/\{\s*id:\s*'[^']+',\s*r:\s*(\d),\s*name:\s*'([^']+)',\s*status:\s*'yours'[^}]*?what:\s*'((?:[^'\\]|\\.)*)'/g)) {
  rankOf[e[2]] = Number(e[1]);
  whatOf[e[2]] = e[3].replace(/\\(.)/g, '$1');
}
for (const m of mods) {
  m.minRank = m.file === GUIDE ? 1 : rankOf[m.name];
  m.what = whatOf[m.name] || (m.meta.description || [''])[0];
  if (!m.minRank) throw new Error(`${m.file}: "${m.name}" has no entry with status 'yours' in the Rank Script Guide; add one (its r = the rank that unlocks it)`);
}

const union = key => [...new Set(mods.flatMap(m => m.meta[key] || []))];
let grants = union('grant');
if (grants.length > 1) grants = grants.filter(g => g !== 'none');
const connects = union('connect');

const pad = s => s.padEnd(13);
const header = [
  '// ==UserScript==',
  `// ${pad('@name')}WME Lemon Box`,
  `// ${pad('@namespace')}https://greasyfork.org/users/wme-lemon-box`,
  `// ${pad('@version')}${version}`,
  `// ${pad('@description')}LemonCitron's WME tools in one sidebar tab, each unlocked at the editor rank it needs: ${mods.map(m => `${m.name} v${m.version}`).join(', ')}. Never saves on its own.`,
  `// ${pad('@homepageURL')}${REPO_URL}`,
  `// ${pad('@updateURL')}${RAW_URL}`,
  `// ${pad('@downloadURL')}${RAW_URL}`,
  ...union('match').map(v => `// ${pad('@match')}${v}`),
  ...union('exclude').map(v => `// ${pad('@exclude')}${v}`),
  ...grants.map(v => `// ${pad('@grant')}${v}`),
  ...connects.map(v => `// ${pad('@connect')}${v}`),
  `// ${pad('@run-at')}document-end`,
  '// ==/UserScript==',
].join('\n');

const runtime = `
/* WME Lemon Box v${version} — built ${new Date().toISOString().slice(0, 10)} by build-toolbox.mjs. Do not edit by hand:
 * edit the standalone script, then rebuild. Contents (unlocked at):
${mods.map(m => ` *   - ${m.name} v${m.version}  R${m.minRank}+  (${m.file})`).join('\n')}
 * Rank locks come from the Rank Script Guide. Tools above your rank show as locked and never run.
 * "View as" (in the tab) shows Lemon Box as any rank R1-R6 sees it; it takes effect after reloading
 * WME. Lower: the tools above that rank lock (as a mentee sees it). Higher: that rank's extra tools
 * show as previews and do not run. Only ${OWNER} can view higher with those tools running.
 * Turn off the standalone copies of these tools in Tampermonkey while this is on, or they run twice.
 * Hosted at ${REPO_URL} (Tampermonkey updates from there when the version goes up).
 */

const LEMONBOX = (function () {
  'use strict';
  const TB_ID = 'wme-lemon-box';
  const TB_NAME = 'Lemon Box';
  const TB_VERSION = '${version}';
  const OWNER = ${JSON.stringify(OWNER)};
  const MODULES = ${JSON.stringify(mods.map(m => ({ id: m.id, name: m.name, version: m.version, minRank: m.minRank, what: m.what })))};
  const OPEN_KEY = 'wme-lemon-box-open';
  const VIEW_KEY = 'wme-lemon-box-view-as';
  // The page's own window. With any @grant, Tampermonkey's \`window\` is a sandbox wrapper.
  const PAGE = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

  const sections = {};
  const waiting = {};       // tool id -> its start function, until the rank check lets it run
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
  // Signed-in WME username, or '' if it cannot be read.
  function readUser(sdk) {
    try { const i = sdk.State.getUserInfo(); if (i && i.userName) return String(i.userName); } catch (e) { /* */ }
    try { return String(PAGE.W.loginManager.user.getUsername() || ''); } catch (e) { /* */ }
    try { return String(PAGE.W.loginManager.user.attributes.userName || ''); } catch (e) { /* */ }
    return '';
  }

  async function buildTab(sdk) {
    const real = readRank(sdk);
    const isOwner = readUser(sdk).toLowerCase() === OWNER.toLowerCase();
    let viewAs = null;
    try { viewAs = Number(localStorage.getItem(VIEW_KEY)) || null; } catch (e) { /* */ }
    if (!real || !(viewAs >= 1 && viewAs <= 6) || viewAs === real) viewAs = null;
    // runRank: tools at or below it run. showRank: tools at or below it are shown (run or preview).
    // Viewing lower locks tools; viewing higher only previews them, except for the owner.
    const runRank = viewAs && (viewAs < real || isOwner) ? viewAs : (real || 1);
    const showRank = viewAs || real || 1;

    const { tabLabel, tabPane } = await sdk.Sidebar.registerScriptTab();
    tabLabel.textContent = 'Lemon Box';
    tabLabel.title = \`\${TB_NAME} v\${TB_VERSION}\`;
    const nRun = MODULES.filter(m => m.minRank <= runRank).length;
    const nPreview = MODULES.filter(m => m.minRank > runRank && m.minRank <= showRank).length;
    const head = document.createElement('div');
    head.style.cssText = 'padding:6px 8px;font-size:11px;color:#666';
    head.textContent = \`\${TB_NAME} v\${TB_VERSION} · \${real ? \`You are R\${real}\` : 'Rank not readable'}\`
      + \`\${viewAs ? \` · viewing as R\${viewAs}\` : ''} · \${nRun} of \${MODULES.length} tools unlocked\`
      + \`\${nPreview ? \` · \${nPreview} in preview\` : ''}\`;
    tabPane.appendChild(head);
    if (!real) {
      const warn = document.createElement('div');
      warn.style.cssText = 'padding:0 8px 6px;font-size:11px;color:#b36b00';
      warn.textContent = 'Could not read your editor rank, so only the R1 tools are unlocked. Sign in and reload WME.';
      tabPane.appendChild(warn);
    }
    if (viewAs && viewAs > real && isOwner) {
      const own = document.createElement('div');
      own.style.cssText = 'padding:0 8px 6px;font-size:11px;color:#7b1fa2';
      own.textContent = \`Owner view: tools up to R\${viewAs} run. WME still limits edits to your own rank (R\${real}).\`;
      tabPane.appendChild(own);
    }
    if (real) {
      // View as any rank. Applies after a reload.
      const row = document.createElement('label');
      row.style.cssText = 'display:block;padding:0 8px 6px;font-size:11px;color:#666';
      const sel = document.createElement('select');
      sel.style.fontSize = '11px';
      for (let r = 6; r >= 1; r--) {
        const o = document.createElement('option');
        o.value = r === real ? '' : String(r);
        o.textContent = r === real ? \`R\${r} (you)\` : r > real ? \`R\${r} (\${isOwner ? 'tools run' : 'preview'})\` : \`R\${r}\`;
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

    const who = viewAs ? \`You are viewing Lemon Box as R\${viewAs}.\` : real ? \`You are R\${real}.\` : 'Your rank could not be read.';
    for (const m of MODULES) {
      const runs = m.minRank <= runRank;
      const preview = !runs && m.minRank <= showRank;
      const d = document.createElement('details');
      d.style.cssText = 'border-top:1px solid #ddd';
      d.open = runs && !!openState[m.id];
      const s = document.createElement('summary');
      s.style.cssText = \`padding:6px 8px;font-weight:bold;cursor:pointer;user-select:none\${runs ? '' : ';color:#999'}\`;
      s.textContent = \`\${runs ? '' : preview ? '👁 ' : '🔒 '}\${m.name} \`;
      const v = document.createElement('small');
      v.style.cssText = 'font-weight:normal;color:#888';
      v.textContent = runs ? \`v\${m.version}\` : preview ? \`preview · unlocks at R\${m.minRank}\` : \`unlocks at R\${m.minRank}\`;
      s.appendChild(v);
      const body = document.createElement('div');
      if (preview) {
        body.style.cssText = 'padding:4px 8px 8px;font-size:12px;color:#555';
        const what = document.createElement('div');
        what.textContent = m.what;
        const why = document.createElement('div');
        why.style.cssText = 'margin-top:4px;font-size:11px;color:#777';
        why.textContent = \`Preview only: this is what R\${m.minRank} editors get. You are R\${real}, so it does not run for you yet.\`;
        body.append(what, why);
      } else if (!runs) {
        body.style.cssText = 'padding:4px 8px 8px;font-size:12px;color:#555';
        body.textContent = \`\${m.name} unlocks at R\${m.minRank}. \${who} The Rank Script Guide lists what to learn on the way.\`;
      } else {
        body.textContent = 'Loading…';
      }
      d.append(s, body);
      d.addEventListener('toggle', () => {
        if (!runs) return;
        openState[m.id] = d.open;
        try { localStorage.setItem(OPEN_KEY, JSON.stringify(openState)); } catch (e) { /* */ }
      });
      tabPane.appendChild(d);
      sections[m.id] = body;
      if (runs && waiting[m.id]) { const go = waiting[m.id]; delete waiting[m.id]; go(); }
      else if (!runs) delete waiting[m.id];
    }
    resolveRoot();
  }

  function init() {
    const sdk = PAGE.getWmeSdk({ scriptId: TB_ID, scriptName: TB_NAME });
    const start = () => buildTab(sdk).catch(e => console.error(\`\${TB_NAME}: could not build tab\`, e));
    if (sdk.State.isReady && sdk.State.isReady()) start();
    else sdk.Events.once({ eventName: 'wme-ready' }).then(start);
  }
  (function waitForSdk() {
    if (PAGE.SDK_INITIALIZED) PAGE.SDK_INITIALIZED.then(init);
    else setTimeout(waitForSdk, 250);
  })();

  // What a tool sees as \`window\` (and \`unsafeWindow\`): the real page window, except getWmeSdk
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

  // Tools wait here until the tab is built and the rank check has unlocked them.
  // A locked tool's code never runs.
  function run(id, fn) {
    waiting[id] = () => {
      try { const w = moduleWindow(id); fn(w, w); }
      catch (e) { console.error(\`\${TB_NAME}: \${id} failed to start\`, e); }
    };
  }

  return { run };
})();
`;

const modBlocks = mods.map(m => `
// ═════════════════════════════════════════════════════════════════════════════════════════════
// TOOL: ${m.name} v${m.version} (unlocks at R${m.minRank}) — verbatim from ${m.file} (header removed)
// ═════════════════════════════════════════════════════════════════════════════════════════════
LEMONBOX.run(${JSON.stringify(m.id)}, function (window, unsafeWindow) {
${m.body.replace(/\s+$/, '')}
});
`).join('');

writeFileSync(outFile, `${header}\n${runtime}${modBlocks}`);
console.log(`wrote ${outFile}: v${version} with ${mods.map(m => `${m.name} v${m.version} (R${m.minRank}+)`).join(', ')}`);
console.log(`grants: ${grants.join(', ')}${connects.length ? ` · connect: ${connects.join(', ')}` : ''}`);
console.log(`updates from: ${RAW_URL}`);
