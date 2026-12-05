# Project rules
- Stack: NestJS + Payload CMS (v2, on the same express instance), PostgreSQL, Redis (sessions), nginx proxy. Flow: front -> back -> db.
- Payload owns `/admin` and `/api`; Nest routes live under `/v1` (plus `/health`).
- One branch per task, changes go through a merge request.
- Never merge into `main` without the owner's explicit approval and code review.
- Allowed: web search, install packages, git push/pull.
- No DB backups yet.
