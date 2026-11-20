# QA / Security review — Stakeholder logo upload (PR-D)

## Design and constraints
- Data is stored in a separate PostgreSQL `stakeholder_logos` table, maximum 512 KB per PNG and dimensions maximum 1024×1024.
- Only authenticated `stakeholders:update` may PUT/DELETE; only `stakeholders:read` may GET. Archived stakeholder logo GET also requires `stakeholders:restore`.
- Do not accept external URLs, SVG, active content, arbitrary filenames, oversized bodies or cross-origin browser uploads.
- GET uses private no-store, nosniff and Content-Security-Policy sandbox. No public-upload directory.
- Update/delete actions generate atomic Audit Log + stakeholder activity entries; bytes are never written into logs.
- Default avatar is `/assets/stakeholder-default.svg`, not an official Kemenkeu logo.
- A PNG can be selected from Edit Stakeholder, uploaded independently, or reset to default.

## IMPORTANT: database migration (QA only, after backup)
- This is a **schema migration**, unlike prior UI-only PRs. Do NOT deploy new code on an unmigrated QA database.
- Before applying, verify the QA database target, operator permissions, and a restorable database backup. Do not paste DATABASE_URL/credentials into chat.
- After explicit operational approval and verified backup, run Prisma migration deploy against **QA** only, followed by `npx prisma generate`, `NODE_ENV=production npm run build` and restart port 3002. Do not touch port 3001.
- No demo record or existing stakeholder data is changed by the migration. The new table starts empty.

## QA cases
1. User with read only sees default or authorized uploaded logo but cannot upload/delete.
2. Update user uploads small legitimate PNG and sees it in table/profile after refresh and separate browser login.
3. Upload malformed PNG, SVG renamed .png, oversized PNG, 1025px dimensions: server rejects with 415/413, previous logo remains intact.
4. Upload twice: latest PNG replaces previous, audit entries record replacements without bytes.
5. Reset to default: PNG deleted, Audit Log records deletion, UI shows default again.
6. Archived stakeholder cannot be modified; unauthorized image GET is rejected, including archive policy.
7. Cross-origin requests must be rejected; unrelated web sessions and permissions must not change.
8. Theme/light/dark, 390/1024/1440px layout and existing sector Edit remain correct.

## Rollback
- Retain migration on rollback; it is additive and does not modify existing data. Do not drop table or delete images without approved data migration.
- Roll back application code to the previous commit if the feature fails, leaving the new table unused.
