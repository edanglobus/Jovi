# Standards for this spec

- Mobile: `apps/mobile/AGENTS.md`, `standards/mobile/features.md` (logic in `cancel.ts`, thin
  hooks), `components.md`, `ui-and-design.md` (tokens, 44 pt targets, screen reader labels)
- Text: `standards/global/constants-and-text.md` (every word through `t()`), `naming.md`,
  `comments.md`
- Errors and logs: `standards/global/errors.md`, `logging.md` (no reason or note in logs)
- Security: `standards/security/permissions.md` (claims are display only, the API decides),
  ADR 0011 (cancel reason is personal)
- Tests: `standards/testing/tdd.md`, `permission-matrix.md`
- Earlier specs: `../2026-12-15-1700-cancel-taken-job/`, `../2026-12-14-1720-owner-board/`
