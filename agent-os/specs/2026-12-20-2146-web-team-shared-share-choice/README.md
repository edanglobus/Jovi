# refactor(web): team uses the shared share choice from ui [b308]

Backlog B308 (PR 522 review; after PR 516). The member drawer's `ShareChoice` and `percentBody`
are a copy of the ones B296 put in `apps/web/src/features/ui/share-choice.ts`. Team takes them
from the `features/ui` door and drops its copy. No behaviour change.

- `shape.md`: what moves and what stays
- `acceptance.md`: one line per test
- `tasks.md`: steps and approval
- `standards.md`: rules that apply
