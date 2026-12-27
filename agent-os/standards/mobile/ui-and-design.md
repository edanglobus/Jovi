# UI and Design

- Web and phone: load the `impeccable` skill before design work. The approved look wins over it
- Build screens from `@jovi/ui` components. A new look = a new component or token, not inline style
- Classes (Uniwind, B349) work only inside `packages/ui`: `className` in `apps/mobile/src` is a lint
  error, inline `style={{ }}` warns until B355, also inside a list or a style function
  (`scripts/lint/*-phone.grit`)
- Feel: `haptic("success" | "warning" | "error" | "tick")` from `@jovi/ui`, never `expo-haptics` (lint error)
- Component and token names match the Figma library "Components · Jovi design system"
- No raw colors, sizes or fonts in screens. Use tokens (`colors.accent`, `space.md`)
- v4 tokens live in `@jovi/tokens` (`tokens.color.semantic.text.primary`), re-exported by
  `@jovi/shared`. Screens keep the v3 names until B350-B355 move them; a new color pair goes in
  `contrast-pairs.ts` first (AA check in CI)
- Text at least 12pt, tap targets at least 44pt, labels for screen readers
- Every screen explains itself: clear title, one-line subtitle, obvious main action
- App UI text is US English, always through i18n keys (`global/constants-and-text.md`)
- Text uses `textStyles.<name>` (Figma "Jovi/<Name>"), never a bare fontSize
- Font: the system font on iPhone, Inter on Android (B365), embedded at build time by the `expo-font`
  plugin in `app.json`. The family comes with `textStyles`, `tokens.text` or the class `font-sans`:
  never write a `fontFamily` yourself, only a `fontWeight`. Money uses `textStyles.numberXl`/`numberL` or `fontVariant: ["tabular-nums"]`
- Before building, look at the screen in `design/` and read its Figma node
- Every `@jovi/ui` component has a Storybook story; its screenshot is a visual test baseline
- Figma: https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk
