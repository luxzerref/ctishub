# QA: Dashboard Pastel Visual Language V5

## Visual target
Use the approved dashboard monitoring panels (Aktif, Proses, Antrian)
as the reference: subtle pastel headers, meaningful outline icons, different
category colors, prominent legible KPI numbers, compact horizontal bars,
gentle borders, and the existing Space Grotesk / Chakra Petch typography.

**Scope:** Dashboard Progress analytics and its new Labeling CTIS / Tahun
Mulai Implementasi / Capaian YYYY panels. Existing monitoring panels,
stakeholder data, permission checks, server aggregation, and Dashboard
Internal remain functionally unchanged.

## Component reuse
- `src/components/dashboard/dashboard-category-visual.ts`: single shared
  map for the nine IIV tones and the 13 Labeling CTIS categories; unknown
  categories use the neutral ellipsis symbol. A calendar year receives a
  stable tone based on its year number, independent of filter ordering.
- `src/components/dashboard/dashboard-pastel-components.tsx`: shared
  `DashboardPastelPanelHeading` and `DashboardPastelBar` components.
- `src/components/ui/icon.tsx`: three inline line icons (factory,
  graduation-cap, globe); no remote icon dependency.
- `src/app/globals.css` block `Dashboard pastel visual language V5`:
  shared typography, tones, bar tracks, icon sizes, responsive behavior
  and theme-aware tints. The colors reference the same
  `--dashboard-sector-color` / `--dashboard-sector-soft` tokens used by
  existing monitoring panels.

The UI Design System's section 10 describes the requirement to reuse these
primitives for future dashboard features instead of adding arbitrary inline
gradients or yet another bar chart variation.

## Nonfunctional changes
The following MUST NOT change during QA:
- API JSON, stakeholder counts, sector/label/year filters, status semantics,
  and interaction of the year/cumulative selector;
- sector taxonomy or parent-child Labeling CTIS business logic;
- permissions; the dashboard still requires the existing permission grants;
- global light/dark/accent selectors, landing/login visuals and navigation;
- live data sourcing (no screenshot example numbers copied to the UI).

## QA commands
No new database migration is needed for V5, assuming the existing CTIS Labeling
migration has been applied previously.

```bash
cd ~/ctishub-masterdata-qa
git status --short
git pull --ff-only origin feat/stakeholder-profile-v2
npm run typecheck && npm test && npm run build
systemctl --user restart ctis-masterdata-qa
```

If a check fails, stop and do not restart.

## Manual review
1. Open Dashboard → Progress Implementasi on desktop and narrow mobile.
   The three new charts have pastel headers, consistent rounded borders,
   readable category icons and numbers, comparable to the monitoring panels.
2. In Labeling CTIS, inspect Keuangan (mint/landmark), Pendidikan
   (lavender/graduation cap), ESDM (amber/zap), Industri (amber/factory),
   and Internasional (blue/globe). The icons should communicate categories
   without relying on color alone.
3. In Tahun Mulai Implementasi, every year bar uses a stable pastel tone.
   The same year keeps its color after changing sector/status filters.
4. In Capaian YYYY switch Labeling CTIS / Sektor IIV, then Tahun tersebut /
   Akumulatif. The horizontal bars and icons update while KPI totals
   and counts retain their pre-change logic.
5. Check dark/light modes and all available UI accent selections. Main text,
   numbers, axis labels and state hints should remain readable.
6. Check viewport widths 390, 768, 1024 and 1440 pixels. Long Indonesian
   labels wrap cleanly; charts should not overflow their cards.
7. Tab through selectors/controls. Focus ring is visible. Enable system
   reduced motion; bar width changes do not animate.
8. Verify missing/zero labeling behavior, authorization, loading and
   empty chart states, and that Dashboard Internal has not changed.
