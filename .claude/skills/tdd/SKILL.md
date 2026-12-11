---

name: tdd
description: Use when writing or changing production code. Runs the red-green-refactor loop one acceptance line at a time.
---

# Test-driven loop

For each unchecked line in the spec's `acceptance.md`:

1. **Red**: write one test named with the line's words, through the public door (module
   `index.ts`, route, or component). Use fakes for ports and repos
2. Run only that test: `pnpm --filter <pkg> exec vitest run <file> -t "<name>"`
3. Check it fails **for the right reason** (missing behavior, not a typo or import error)
4. **Green**: write the smallest code that passes. Run the test again
5. **Refactor**: remove duplication, improve names, keep functions small. Tests stay green
6. Tick the line in `acceptance.md`. Commit: `test(...)` + `feat(...)` or one `feat(...)`

Rules:

- Never `.skip`, `.only`, delete or loosen a test to get green. If a test is wrong, say why and
  fix the spec first
- Bug fix: first a test that reproduces the bug, then the fix
- After the last line: `pnpm verify`

Standards: @agent-os/standards/testing/tdd.md @agent-os/standards/testing/test-types.md
