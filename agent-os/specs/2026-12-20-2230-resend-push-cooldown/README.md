# Resend offer push cooldown (B309)

A picked tech whose open offer was sent less than 1 minute ago gets no new push when the owner
resends to them. Follow-up of B297 (PR #524 security review: Resend could push the same tech
again and again).

Files: `shape.md` (database, contract), `acceptance.md` (one line = one test), `tasks.md`,
`standards.md`, `references.md`.
