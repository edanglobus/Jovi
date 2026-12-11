---

name: new-screen
description: Use to build an app screen from the Figma design - feature folder, @jovi/ui components, states.
---

# New screen

1. Find the screen in Figma (file `Zn91RbDfi7swH1Nbhb93Hk`, page "App · Screens (iPhone)",
   sections 01-10, or "Web · Screens (owner)"). Get its design context with the Figma MCP
2. Map every element to an `@jovi/ui` component with the same Figma name. Missing one? Build it in
   `packages/ui` first (@agent-os/standards/mobile/components.md)
3. Missing token? Add it to `packages/ui/src/tokens.ts` with the Figma variable name
4. Screen goes in `apps/mobile/src/features/<f>/screens/`. Route file in `src/app/` only renders it
5. Data from a TanStack Query hook in the feature. No fetch in components
6. Handle loading, empty, error and offline. Title + subtitle + one main action
7. Test the screen's logic (hooks, formatters). Check a11y labels and 44pt taps
8. Add a screenshot to the PR

Standards: @agent-os/standards/mobile/features.md @agent-os/standards/mobile/ui-and-design.md
