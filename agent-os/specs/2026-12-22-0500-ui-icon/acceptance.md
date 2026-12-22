# Acceptance: one `Icon` on web and phone (B340)

Each line becomes one test with the same words. Tests: `packages/ui/src/icons/names.test.ts`,
`packages/ui/src/web/Icon.test.tsx`, `packages/ui/src/components/Icon.test.tsx` (phone, rendered
through react-native-web), `apps/web/src/features/ui/index.test.ts`.

## One name map

- [ ] Given the name map, then it has exactly the 26 names (`shape.md`, plus `more` and `briefcase` from B343), each with a Lucide
      file that exists in both `lucide-react` and `lucide-react-native`
- [ ] Given `@jovi/ui` and `@jovi/ui/web`, then both export `Icon`, `IconName` and `IconProps`
      from the same name map (same names, same props: `name`, `size`, `color`)

## Tree-shaken

- [ ] Given the web and phone `Icon` files, then each imports every mapped icon from its own
      file (`lucide-react/icons/<file>`, `lucide-react-native/icons/<file>`), one import per
      name, and never the package root or `import *`
- [ ] Given the web door's `Icon` built by Vite, then the output holds exactly the 26 mapped
      Lucide icons and no other

## Web `Icon`

- [ ] Given `<Icon name="home" />`, then it renders Lucide's `house` SVG at 20 px with a 2 px
      stroke, `currentColor` and `aria-hidden="true"`
- [ ] Given `size={16}` and `color="var(--color-accent)"`, then the SVG is 16 px in that color
- [ ] Given `chevron-back`, `chevron-forward` or `undo`, then the SVG has `rtl:-scale-x-100`;
      given `home`, then it has not
- [ ] Given `styles.css` compiled with the web door's own files, then it holds the
      `rtl:-scale-x-100` rule

## Screens keep their meaning

- [ ] Given the web app, then `apps/web/src/features/ui` has no own `Icon.tsx`, its index
      re-exports `Icon` from `@jovi/ui/web`, and no web file uses the old names `alert`,
      `chevron-left`, `chevron-right` or the `flip` prop
- [ ] Given the sidebar, empty states and banners, then they still render an `<svg>` per icon
      (existing tests in `components.test.tsx` and `shell.test.tsx` stay green)

## Phone

- [ ] Given `apps/mobile`, then `react-native-svg` is a dependency at the version Expo SDK 58
      names (`expo install`), and `@jovi/ui` lists it as an optional peer
- [ ] Given `<Icon name="home" />` with no color, then it draws in `colors.ink` at 20 px (the
      phone default stays 20 until B350, see `shape.md` Out of scope)
- [ ] Given right-to-left, then `chevron-back`, `chevron-forward` and `undo` are mirrored and
      `home` is not; given left-to-right, then none is
- [ ] Given the Storybook `Components/Icon` story, then it shows every name in the name map
- Review check (not a unit test): the story's screenshot `components-icon--names.png` is the
  new baseline, looked at by eye (CI job `visual`)

## Permissions

- None: no route, no data, no role. UI only

## Out of scope

- Icons no screen uses yet (B342, B350), native tab bar symbols (B351)
