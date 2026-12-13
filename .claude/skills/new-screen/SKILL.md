---

name: new-screen
description: Use to build an app screen from the Figma design - feature folder, @jovi/ui components, states.
---

# New screen

Screen not exported in `design/` yet, or its group in `design/manifest.json` has `stale: true`?
Stop: it goes into Figma first and is synced only after approval (see "Figma first, then the repo"
in `design/README.md`). Never build from a mockup. A group with no `approved` date (synced
before the rule) is fine to build from.

1. Open the screen's PNG and notes in `design/app/<NN-feature>/` or `design/web/` (see
   `design/README.md`). Then get exact values from its Figma node with the Figma MCP
   (`get_design_context`, node id in the README)
2. Map every element to an `@jovi/ui` component with the same Figma name. Missing one? Build it in
   `packages/ui` first (@agent-os/standards/mobile/components.md)
3. Missing token? Add it to `packages/ui/src/tokens.ts` with the Figma variable name
4. Screen goes in `apps/mobile/src/features/<f>/screens/`. Route file in `src/app/` only renders it
5. Data from a TanStack Query hook in the feature. No fetch in components
6. Handle loading, empty, error and offline. Title + subtitle + one main action
7. Test the screen's logic (hooks, formatters). Check a11y labels and 44pt taps
8. Add a Storybook story for any new `@jovi/ui` component. Compare the screen to the design PNG
   and add both screenshots to the PR

Standards: @agent-os/standards/mobile/features.md @agent-os/standards/mobile/ui-and-design.md
