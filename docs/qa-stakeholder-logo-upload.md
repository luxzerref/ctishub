# QA / Security review — Stakeholder logo upload (PR-D)

## Design and constraints
- The Edit Stakeholder UI accepts PNG, JPG/JPEG, JFIF and WebP (source image up to 5 MB). The browser checks the image signature, rasterizes it and reduces it to PNG (max 512 KB / 1024×1024 px) before upload.
- The existing API remains **PNG-only** and validates final PNG bytes. Only the converted PNG is stored in the existing `stakeholder_logos` PostgreSQL table. No new dependency, migration or direct SVG support is introduced.
- Only authenticated `stakeholders:update` may PUT/DELETE; only `stakeholders:read` may GET. Archived stakeholder logo GET also requires `stakeholders:restore`.
- Do not accept external URLs, SVG, active content, arbitrary filenames, oversized bodies or cross-origin browser uploads.
- GET uses private no-store, nosniff and Content-Security-Policy sandbox. No public-upload directory.
- Update/delete actions generate atomic Audit Log + stakeholder activity entries; bytes are never written into logs.
- Default avatar is `/assets/stakeholder-default.svg`, not an official Kemenkeu logo.
- PNG/JPEG/JFIF/WebP can be selected from Edit Stakeholder, converted automatically, uploaded independently, or reset to default.

## IMPORTANT: database migration (QA only, after backup)
- This is a **schema migration**, unlike prior UI-only PRs. Do NOT deploy new code on an unmigrated QA database.
- Before applying, verify the QA database target, operator permissions, and a restorable database backup. Do not paste DATABASE_URL/credentials into chat.
- After explicit operational approval and verified backup, run Prisma migration deploy against **QA** only, followed by `npx prisma generate`, `NODE_ENV=production npm run build` and restart port 3002. Do not touch port 3001.
- No demo record or existing stakeholder data is changed by the migration. The new table starts empty.

## QA cases
1. User with read only sees default or authorized uploaded logo but cannot upload/delete.
2. Update user uploads small legitimate PNG and sees it in table/profile after refresh and separate browser login.
3. Client: select JPG, JPEG, JFIF, WebP or PNG and verify automatic PNG conversion, image dimension reduction, and UI preview on QA. Invalid/oversized source images are rejected.
4. Server: direct PUT of malformed PNG, SVG renamed .png, oversized PNG, 1025px dimensions, or non-PNG content still rejects with 415/413, and previous logo remains intact.
5. Upload twice: latest converted PNG replaces previous, audit entries record replacements without bytes.
6. Reset to default: PNG deleted, Audit Log records deletion, UI shows default again.
7. Archived stakeholder cannot be modified; unauthorized image GET is rejected, including archive policy.
8. Cross-origin requests must be rejected; unrelated web sessions and permissions must not change.
9. Theme/light/dark, 390/1024/1440px layout and existing sector Edit remain correct.

## Rollback
- Retain migration on rollback; it is additive and does not modify existing data. Do not drop table or delete images without approved data migration.
- Roll back application code to the previous commit if the feature fails, leaving the new table unused.
