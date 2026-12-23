# Components

- Before a new component, check `@jovi/ui` and the Figma library. Most screens need none
- A component lives in `packages/ui` if two features use it, or it exists in the Figma library
- Feature-only components stay in `features/<f>/components/`
- Props are small and typed. Variants as a union prop (`variant: "primary" | "ghost"`), like Figma
- Components show data, they don't fetch it. Data comes from the feature's hooks
- Each `@jovi/ui` component: one file, one export, named like Figma, a11y label support
- New components are styled with v4 classes (`bg-bg-surface`, `rounded-card`), no `StyleSheet`; a
  press uses `usePressScale` (`packages/ui/src/motion`). Rules: `packages/ui/AGENTS.md` "Phone
  building blocks". New screens use `Button`, never `LegacyButton`
- A tab screen is `TabScreen` (`features/shell`), never its own title or safe area; its content keeps the tab bar's
  room (`apps/mobile/AGENTS.md` "Shell")
- Change a shared component carefully: check every screen that uses it
