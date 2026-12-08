# Lemon Box release notes

Newest first. Tampermonkey installs a release once its version is on the main branch of this repo.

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
