# UI and Design

- Build screens from `@jovi/ui` components. A new look = a new component or token, not inline style
- Component and token names match the Figma library "Components · Jovi design system"
- No raw colors, sizes or fonts in screens. Use tokens (`colors.accent`, `space.md`)
- Text at least 12pt, tap targets at least 44pt, labels for screen readers
- Every screen explains itself: clear title, one-line subtitle, obvious main action
- App UI text is US English, always through i18n keys (`global/constants-and-text.md`)
- Text uses `textStyles.<name>` (Figma "Jovi/<Name>"), never a bare fontSize
- Before building, look at the screen in `design/` and read its Figma node
- Every `@jovi/ui` component has a Storybook story; its screenshot is a visual test baseline
- Figma: https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk
