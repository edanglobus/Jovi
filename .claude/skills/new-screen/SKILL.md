---

name: new-screen
description: Use to build an app screen from the Figma design - feature folder, @jovi/ui components, states.
---

# New screen

Load the `impeccable` skill first: it is how we design and judge every screen, and its list "Our rules
win" settles any clash.

Then find the approved picture: `design/v4/README.md` first (the look now), else the screen's group in
`design/manifest.json`. In neither, or `stale: true`? Stop. The rules (approved, stale, legacy) live in one place: "Figma first, then the
repo" in `design/README.md`. Never build from a mockup.

1. Find the screen in `design/INDEX.md`, open its PNG and the notes in the section README under
   `design/mobile/` or `design/web/` (see `design/README.md`). Then get exact values from its Figma node with the Figma MCP
   (`get_design_context`, node id in the README)
2. Map every element to an `@jovi/ui` component with the same Figma name. Missing one? Build it in
   `packages/ui` first (@agent-os/standards/mobile/components.md)
3. Missing token? Add it to `packages/tokens` (`@jovi/tokens`) with the Figma variable name
4. Screen goes in `apps/mobile/src/features/<f>/screens/`. Route file in `src/app/` only renders it.
   A `design/web/` page goes in `apps/web/src/features/<f>/pages/` instead: plain React with the parts of
   `@jovi/ui/web`, never `@jovi/ui` or React Native (ADR 0016, @agent-os/standards/web/app.md)
5. Data from a TanStack Query hook in the feature. No fetch in components
6. Handle loading, empty, error and offline. Title + subtitle + one main action
7. Test the screen's logic (hooks, formatters). Check a11y labels and 44pt taps
8. Run "Does it look made by AI?" and "Before you say it is done" of `impeccable` on your own
   screenshots, and fix what fails
9. Add a Storybook story for any new `@jovi/ui` component. Compare the screen to the design PNG
   and add both screenshots to the PR

Standards: @agent-os/standards/mobile/features.md @agent-os/standards/mobile/ui-and-design.md
