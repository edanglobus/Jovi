# Acceptance: web primitives per Figma Components v4 (B342)

Each line becomes one test with the same words. Tests: `packages/ui/src/web/<Name>.test.tsx`
(server markup, and `happy-dom` for clicks and keys), `packages/ui/src/web/door.test.ts`,
`packages/tokens/src/dtcg.test.ts`, `packages/tokens/src/contrast-pairs.test.ts`.

## Door

- [ ] Given `@jovi/ui/web`, then it exports `Button`, `Badge`, `Input`, `Checkbox`, `Avatar`,
      `Segmented` and `Card`, and each has a `Web/<Name>` story file next to it

## Tokens

- [ ] Given the Figma variables of node 287:36, when the semantic colors are resolved, then
      `border/strong` #D6D2C9, `border/brand` #84ADFF, `fg/brand` #155EEF, `fg/icon` #6F7682,
      `text/placeholder` #9A9FA8 and `status/info-bg` #EFF4FF
- [ ] Given the contrast pairs, then they hold the avatar tints, the checked box and the input
      error line, and every pair meets WCAG AA

## Button

- [ ] Given `<Button>Save</Button>`, then it is a `type="button"` pill, primary (ink) and md (40)
- [ ] Given each variant, then it uses its v4 classes: primary `bg-action-primary`, secondary
      `bg-bg-surface` with `border-border-default`, tertiary no fill, destructive
      `bg-action-destructive`, each with its hover class
- [ ] Given sizes sm, md and xl, then the heights are 36, 40 and 48 px (`h-9`, `h-10`, `h-12`)
- [ ] Given `icon="plus"`, then it renders the Lucide plus before the label, hidden from screen
      readers
- [ ] Given any button, then it has the brand focus ring on keyboard focus only, presses to 97%
      (off under reduced motion) and is 50% when disabled
- [ ] Given a click on a disabled button, then `onClick` is not called

## Badge

- [ ] Given each tone, then a hidden dot in `bg-status-<tone>` (error uses `status/danger`) sits
      before a 12/500 `text-text-secondary` label, with no fill

## Input

- [ ] Given `label="Search"`, then a `<label>` names the input; given `hideLabel`, then the label
      is visually hidden but still names it
- [ ] Given the input, then it is 40 px high, radius 8, `border-border-strong`, with a
      `focus:border-border-brand` ring and `placeholder:text-text-placeholder`
- [ ] Given `icon="search"`, then the icon sits at the start and the text is padded past it
- [ ] Given `error="Required"`, then the input is `aria-invalid` and described by the error text
- [ ] Given a caller's `aria-describedby` and an error, then the input is described by both

## Checkbox

- [ ] Given `label="Select row"`, then a `role="checkbox"` element is named by the label and
      `aria-checked` follows `checked`
- [ ] Given a click, then `onCheckedChange` gets the new value, and a second click unticks
      (happy-dom)
- [ ] Given focus on the checkbox, then Space toggles it and Enter does not (ARIA checkbox;
      real browser, `visual/keys.spec.ts`)
- [ ] Given `name`, `required` or `aria-*`, then they reach the checkbox
- [ ] Given the checkbox, then its hit target is 24 px, the box is 16 px with `border-border-strong`,
      and checked it fills `bg-fg-brand` with the check icon

## Avatar

- [ ] Given `name="Dana Rosen"`, then it shows `DR`, has `role="img"` and `aria-label="Dana Rosen"`
- [ ] Given a one-word name, then one letter; given sizes sm, md and lg, then 24, 32 and 40 px
- [ ] Given the same name twice, then the same tint; given many names, then more than one tint

## Segmented

- [ ] Given `label="Range"` and options Day, Week, Month, then a `role="radiogroup"` named
      "Range" holds three `role="radio"` items and the picked one is `aria-checked="true"`
- [ ] Given a click on another item, then `onValueChange` gets its value (happy-dom)
- [ ] Given the picked item, then it is white with a 1 px line; the others are `text-text-secondary`
- [ ] Given Tab, then the group is one tab stop (its picked item); given an arrow key, then the
      pick moves (real browser, `visual/keys.spec.ts`)
- [ ] Given `name` or `aria-*`, then they reach the group

## Card

- [ ] Given `<Card>`, then it is white, 1 px `border-border-default`, `rounded-card`, padding 16,
      and a `className` is merged (a later padding wins)

## Stories and screenshots

- Review check (not a unit test): `web-*` story screenshots in `visual/__screenshots__` are the
  new baselines, looked at by eye next to `design/v4/components.png` (CI job `visual`)
- The phone story baselines do not change

## Permissions

- None: no route, no data, no role. UI only

## Out of scope

- Composites (B343), shell (B344), phone primitives (B350), screens (B345+)
