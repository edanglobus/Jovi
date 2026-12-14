---

name: new-screen
description: Use to build an app screen from the Figma design - feature folder, @jovi/ui components, states.
---

# New screen

Before you build, look up the screen's group in `design/manifest.json`. Not there, or
`stale: true`? Stop. The rules (approved, stale, legacy) live in one place: "Figma first, then the
repo" in `design/README.md`. Never build from a mockup.

1. Find the screen in `design/INDEX.md`, open its PNG and the notes in the section README under
   `design/mobile/` or `design/web/` (see `design/README.md`). Then get exact values from its Figma node with the Figma MCP
   (`get_design_context`, node id in the README)
2. Map every element to an `@jovi/ui` component with the same Figma name. Missing one? Build it in
   `packages/ui` first (@agent-os/standards/mobile/components.md)
3. Missing token? Add it to `packages/ui/src/tokens.ts` with the Figma variable name
4. Screen goes in `apps/mobile/src/features/<f>/screens/`. Route file in `src/app/` only renders it.
   A `design/web/` page goes in `apps/web/src/features/<f>/pages/` instead: plain React, tokens
   from `@jovi/shared`, never `@jovi/ui` or React Native (ADR 0016; steps 2-3 apply to its own
   components, until B95 writes `standards/web/`)
5. Data from a TanStack Query hook in the feature. No fetch in components
6. Handle loading, empty, error and offline. Title + subtitle + one main action
7. Test the screen's logic (hooks, formatters). Check a11y labels and 44pt taps
8. Add a Storybook story for any new `@jovi/ui` component. Compare the screen to the design PNG
   and add both screenshots to the PR

Standards: @agent-os/standards/mobile/features.md @agent-os/standards/mobile/ui-and-design.md
