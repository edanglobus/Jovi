---

name: spec-first
description: Use before writing any code for a feature or fix. Finds or creates the spec folder in agent-os/specs and adds acceptance.md and tasks.md.
---

# Spec first

No code until a spec exists and the person approved it.

1. Look in `agent-os/specs/` for a folder that covers this work. Read its `acceptance.md` and
   `tasks.md`. If found and approved, go to the `implement-spec` skill
2. None found: switch to plan mode and run `/agent-os:shape-spec`. Read
   `agent-os/product/` and the source spec feature (F1...) in `agent-os/product/roadmap.md`
3. In the spec folder, add `acceptance.md` and `tasks.md` from `agent-os/specs/_template/`:
   - One `Given / When / Then` line per behavior. Each becomes one test, same words
   - Always include a Permissions section (tech vs owner, business A vs B)
   - Include money edge cases (rounding, parts cost, zero, refunds) when money is touched
   - Write "Out of scope" so the work stays small
4. Adds or changes an API route? Write its contract in `shape.md` (method, path, access,
   input, answer, error codes) and add acceptance lines for its errors.
   Rules: @agent-os/standards/api/http-contract.md
5. Has screens? Load the `impeccable` skill and put its four framing lines in `shape.md`
6. List the standards that apply in `standards.md` (use `/agent-os:inject-standards`)
7. Show the person the acceptance list and ask for approval. Record it in `tasks.md`
   (`Spec approved by: ... on ...`). Then start `implement-spec`

Small fix with no behavior change? A one-line `acceptance.md` is enough. Chores need no spec.

Standards: @agent-os/standards/testing/tdd.md
