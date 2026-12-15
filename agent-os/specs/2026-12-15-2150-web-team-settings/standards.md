# Standards for this spec

- Web: `standards/web/app.md` (thin pages, logic in plain `.ts`, `t()`, tokens, typed client)
- API use: `standards/api/http-contract.md` (codes the page reads: `already_member`,
  `validation_failed`, `invite_used`, `protected_member`, `not_found`)
- Security: `standards/security/permissions.md` (actions, not roles: `team.manage`); no token
  kept after the link dialog closes, never in a URL of the web app or a log
- Input: `standards/security/input-and-data.md` (phone to E.164, whole percents 0-100, F4)
- Reuse and text: `standards/global/reuse.md` (`phoneText` moves down), `constants-and-text.md`
- Tests: `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`
- Naming and comments: `standards/global/naming.md`, `comments.md`, `agent-os/product/glossary.md`
- Folders: `standards/global/folder-structure.md` (new feature folder with `index.ts` door)
