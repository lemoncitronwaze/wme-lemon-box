# Lemon Box release notes

Newest first. Tampermonkey installs a release once its version is on the main branch of this repo.

## 1.12.0 — 2026-12-31

**A new tool maps the stores in a mall.**

- **New: Mall Mapper v0.1.0**, suggested from R2. It adds the stores of a mall as Point places:
  - **Mall:** select the mall's place to copy its name and address to every store.
  - **Entrances:** name each mall entrance and click it on the map. They can also be added to the mall's own place as named entry points; existing ones are kept.
  - **Stores:** paste one store per line, or a spreadsheet with Store, Category, Entrance, Unit, Phone, Website, Lat, Lon. Only the store name is needed.
  - **Placing:** click the map once per store; rows with Lat and Lon need no click. Each place is named "Store - Mall", with its entry point at its entrance.
  - A store already on the map near the mall is skipped. A store with no category waits until you pick one. Placing pauses at a cap of unsaved edits (default 80), and nothing is saved for you.
  - Colour-coded lines on the map join each store to its entrance, and the list of entrances and their stores can be copied.
- **Rank Script Guide (Canada) v0.2.3:** lists Mall Mapper.
- No changes to the other tools: RPP Lock Harmonizer v0.11.0, RA to Standard Road v0.2.0, Route Callouts v0.3.1, PLR U-turn Tester v0.1.0, Traffic Watch v0.3.0.

## 1.11.0 — 2026-12-08

**Rank locks become rank suggestions, and a new tool tests parking lot U-turns.**

- **No more locks.** Every tool runs for every editor. A tool suggested for a higher rank than yours shows "suggested from R4" (for example) and a note that it may not be much use to you yet, with what it does.
- **A focus for each rank:** R1 segments, R2 places, R3 solving URs and how segments and places fit together, R4 routing. The notes and the Rank Script Guide show it.
- **Routing tools are suggested from R4:**

  | Tool | Suggested from |
  |---|---|
  | Rank Script Guide (Canada) | R1 |
  | RPP Lock Harmonizer | R3 |
  | RA to Standard Road | R3 |
  | Route Callouts | R4 (was R2) |
  | PLR U-turn Tester | R4 |
  | Traffic Watch | R4 |

- **View as** still shows any rank R1 to R6, but now only changes which tools carry the note. The owner-only "tools run" view is gone, since every tool runs.
- **New: PLR U-turn Tester v0.1.0.** Select the parking lot road segment, then Ctrl+click the exit (or wherever drivers head). The U-turn node is the end of the segment farther from the exit, or pick the A or B end.
  - **The way around** comes from Waze's routing server: for each turn allowed out of the node, it asks for the route on to the exit. When the server tries to set off back through the node, it searches one segment further (up to 3 segments, 8 requests by default). A dead end on the way counts as a dead-end U-turn.
  - **The U-turn** is estimated: back along the segment, plus a U-turn cost (default 20 s, an estimate), plus the server's route from there. The server can't route a U-turn that isn't on the live map yet.
  - **Verdict:** Worth mapping when it saves at least 30 s and 25 % of the way around (both adjustable); Borderline when only one is met; Not worth it otherwise. Not needed when the fastest route already goes through the node.
  - Both ways are drawn on the map (green with the U-turn, red dashed around), and the result can be copied for Discord or a PM.
- **Rank Script Guide (Canada) v0.2.2:** lists PLR U-turn Tester, shows each rank's focus, and moves Route Callouts and the community WME Route Checker / Route Speeds from R2 to R4.
- Build: `build-toolbox.mjs` reads the suggested ranks and focus from the guide; PLR U-turn Tester added.
- No changes to the other tools: RPP Lock Harmonizer v0.11.0, RA to Standard Road v0.2.0, Route Callouts v0.3.1, Traffic Watch v0.3.0.

## 1.10.0 — 2026-12-07

**View as now goes up as well as down.**

- **View as** lists every rank from R1 to R6, not only ranks below yours.
- **Viewing a higher rank** shows the tools that rank gets as 👁 previews: the name, the rank that unlocks it, and what it does. Preview tools don't run.
- **Owner testing:** the LemonCitron account can view a higher rank with those tools running. WME still limits edits to the account's real rank.
- **Rank Script Guide (Canada) v0.2.1** opens on the View-as rank, so the guide and the locks show the same rank. Its rank buttons still pick any rank.
- Build: preview text comes from each tool's entry in the Rank Script Guide.
- No changes to the other tools: RPP Lock Harmonizer v0.11.0, RA to Standard Road v0.2.0, Route Callouts v0.3.1, Traffic Watch v0.3.0.

## 1.9.0 — 2026-12-07

**Rank locks, and the Rank Script Guide joins Lemon Box.**

- **New: Rank Script Guide (Canada) v0.2.0** is now a Lemon Box section, open to everyone (R1). It shows which WME scripts fit each editor rank under the Canadian locking standard, and the skills for that rank.
- **New: rank locks.** Each tool unlocks at the rank the guide lists for it. Tools above your rank show as 🔒 with the rank that unlocks them, and their code never runs.

  | Tool | Unlocks at |
  |---|---|
  | Rank Script Guide (Canada) | R1 |
  | Route Callouts | R2 |
  | RPP Lock Harmonizer | R3 |
  | RA to Standard Road | R3 |
  | Traffic Watch | R4 |

- **New: View as.** From R2 up, you can show Lemon Box as a lower rank sees it, for example for a mentee. It applies after a reload and never unlocks anything above your own rank.
- If your rank can't be read, only the R1 tools unlock.
- Build: `build-toolbox.mjs` reads the locks from the guide and stops if a tool has no entry there.
- No changes to the other tools: RPP Lock Harmonizer v0.11.0, RA to Standard Road v0.2.0, Route Callouts v0.3.1, Traffic Watch v0.3.0.

## 1.8.0 — 2026-12-07

**RPP Lock Harmonizer v0.11.0: entry points.**

- Scans also list RPPs with no entry point.
- New option: **Add one on the address street, if within 50 m of the pin** (distance adjustable, up to 200 m). The entry point goes on the nearest segment named like the RPP's address street, kept 5 m in from its ends. Existing exit points are kept.
- RPPs it can't place are listed to fix by hand, with the reason: no street in the address, no segment with that name loaded nearby, or the street is too far away.
- The Lock button becomes **Fix**, which uplocks and adds entry points in one pass. **Auto-lock** is renamed **Auto-apply** and does both.
- The edit cap counts both edits on an RPP (lock and entry point).
- Unapproved, ad-locked and no-permission RPPs are still never edited.

## 1.7.2 and earlier

Not recorded here. At 1.7.2 (2026-12-04), Lemon Box held RPP Lock Harmonizer v0.10.0, RA to Standard Road v0.2.0, Route Callouts v0.3.1 and Traffic Watch v0.3.0. Each tool's own version history is in the comment at the top of its script.
