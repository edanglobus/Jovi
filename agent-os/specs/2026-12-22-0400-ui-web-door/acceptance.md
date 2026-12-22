# Acceptance: web UI door `@jovi/ui/web` (B341)

Each line becomes one test with the same words. Tests: `packages/ui/src/web/*.test.ts`,
`apps/web/src/styles/css-variables.test.ts`, `scripts/ui-fence-lint.test.mjs`.

## Door

- [ ] Given `@jovi/ui/web`, when imported, then it exports `cn`, and `packages/ui/package.json`
      exports `./web` and `./web/styles.css`
- [ ] Given `cn("px-2", false, "px-4")`, then it answers `"px-4"` (later wins, falsy dropped)
- [ ] Given `cn("text-body", "text-text-primary")`, then both stay (size and color are
      different groups); `cn("text-body", "text-caption")` keeps only `text-caption`
- [ ] Given `cn("rounded-badge", "rounded-card")`, then it answers `"rounded-card"`
- [ ] Given every `--text-<name>` and `--radius-<name>` in `@jovi/tokens/theme.css`, then `cn`
      knows the name (a new token is not silently merged as a color)
- [ ] Given any file in `packages/ui/src/web/`, then it imports no `@/` alias and nothing from
      React Native, Expo or the native components

## Tailwind wiring

- [ ] Given `styles.css` compiled by Tailwind with no classes, then the output has no preflight
      (no `box-sizing` reset, no `margin: 0` on `body`) and sets no `--color-*` variable
- [ ] Given `styles.css` compiled with `bg-bg-surface text-text-primary rounded-card`, then the
      output has `--color-bg-surface: #FFFFFF`, `--color-text-primary: #0E1B2B`,
      `--radius-card: 12px` inside `@layer theme`, and the three classes inside
      `@layer utilities`
- [ ] Given `styles.css` compiled with `bg-blue-500`, then no class is made (Tailwind's default
      palette is off)
- [ ] Given `apps/web`, then `vite.config.ts` uses the `@tailwindcss/vite` plugin and
      `main.tsx` imports `@jovi/ui/web/styles.css` before `./styles/tokens.css`

## Screens unchanged

- [ ] Given `apps/web/src/styles/tokens.css` and `@jovi/tokens/theme.css`, then the only
      variable both set is `--radius-full`, and both values are at least `999px` (a pill)
- [ ] Given the change, then `apps/web/src/styles/tokens.css` still equals its generated output
      and no file under `apps/web/src/features` changed

## Lint fence

- [ ] Given a file in `apps/web/src` or `apps/mobile/src` importing `@base-ui/react`,
      `@radix-ui/react-dialog`, `lucide-react`, `@tanstack/react-table`, `@rn-primitives/slot`
      or `uniwind`, when lint runs, then it fails and says use `@jovi/ui` or `@jovi/ui/web`
- [ ] Given the same imports in `packages/ui/src`, when lint runs, then it passes
- [ ] Given `"#0E1B2B"`, `'#fff'`, a JSX `color="#155EEF"` or a template with `#ABCDEF80` in
      `apps/web/src` or `apps/mobile/src`, when lint runs, then each is an error that says use a
      token
- [ ] Given `"var(--color-ink)"` or `"job 1043"`, when lint runs, then there is no hex error
- [ ] Given `style={{ padding: 4 }}` in `apps/web/src`, when lint runs, then it warns (exit 0)
      and says move it to a class; `style={box}` does not warn
- [ ] Given the repo today, when `pnpm lint` runs, then it passes (warnings only)

## Permissions

- None: no route, no data, no role. Build and lint wiring only

## Out of scope

- Primitives, stories, screenshots (B342); Inter files and preload (B339); icons (B340)
- Preflight, moving screens to classes (B343-B348); inline style as error and primitive-token
  ban (B355); the phone fence for inline style (B349)
