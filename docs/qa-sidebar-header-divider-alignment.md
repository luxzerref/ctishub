# QA — Sidebar header alignment and collapse placement

## Scope
- Desktop expanded: move collapse button beside the JUSTCTIS HUB logo/name in the sidebar header.
- Align the sidebar header's bottom border at exactly 68px with the adjoining topbar's bottom border.
- Keep one continuous vertical sidebar/content divider and the same light/dark divider token.
- Desktop collapsed: retain the expand button **below the brand header** in its previous visual position; no duplicate focusable toggle.
- Mobile: preserve the existing 95px drawer brand area and the close drawer button.
- Do not alter page content, authentication, routes, sidebar persistence, database, or API.

## QA port 3002
1. At desktop widths 1440 and 1024, expanded sidebar shows the logo/name on the left, collapse chevron at the right end of that same header row.
2. The sidebar header bottom line joins the right-hand topbar bottom line at one consistent 68px height with no stagger, overlap, or double border.
3. Click Collapse: the sidebar becomes icon-only and the Expand chevron remains visible below the header. Click Expand: the same header button returns to the top-right, menu text returns.
4. With keyboard Tab/Enter, collapse/expand; check focus visibility, aria-label, tooltip and menu active state. Refresh to confirm saved preference.
5. At 840px and below, the hamburger/mobile drawer and close button remain unchanged, with readable branding and no collapse chevron.
6. Check both light/dark themes and multiple accent colors. No overflow or clipped logo at desktop 841/1024/1440.
7. Confirm production port 3001 remains untouched and QA alone is rebuilt after green CI.

No DB migration or permission changes are involved.
