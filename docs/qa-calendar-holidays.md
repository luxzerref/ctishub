# QA — Calendar weekend and holiday markers

Saturday and Sunday are computed from the WIB civil date for any year. National holiday and joint leave markers are local data from the annual SKB schedules for 2024–2027, including the August 2025 amendment. They are visual only; they do not create activities, prevent scheduling, change activity status, or affect agenda counts. Cuti bersama uses a lighter fill and dashed border, not a status color. Today retains the theme accent outline even on holidays. Existing status colors remain independent. Outside the covered years the calendar displays a coverage note; no holiday dates are inferred. This dataset does not include ad hoc election holidays, regional/agency-specific days, or subsequent decrees not listed here. Review and extend the local dataset when official schedules or changes are published.

## Official annual references (verified 9 Dec 2026)
- 2024: [Kemenko PMK, annual schedule](https://www.kemenkopmk.go.id/node/4359), [2024 amendment](https://kemenkopmk.go.id/skb-3-menteri-tentang-cuti-bersama-dan-libur-nasional-tahun-2024) (holiday nomenclature).
- 2025: [Kemenko PMK, annual schedule](https://www2.kemenkopmk.go.id/pemerintah-tetapkan-hari-libur-nasional-dan-cuti-bersama-tahun-2025), [18 August amendment](https://www.kemenkopmk.go.id/pemerintah-tetapkan-cuti-bersama-18-agustus-2025-untuk-peringatan-hut-ke-80-ri).
- 2026: [Kemenko PMK, annual schedule](https://www.kemenkopmk.go.id/pemerintah-tetapkan-17-hari-libur-nasional-dan-8-hari-cuti-bersama-tahun-2026).
- 2027: [Kemenko PMK, annual schedule](https://kemenkopmk.go.id/pemerintah-tetapkan-18-hari-libur-nasional-dan-8-cuti-bersama-tahun-2027).

## QA
Check weekday and weekend headers, all three views, Christmas 25 Dec 2026, joint leave 24 Dec 2026, weekend with an activity, current day on a holiday, cross-year cells, uncovered years, mobile and light/dark themes. Confirm counts and existing filters remain unchanged. No migration or new dependencies.
