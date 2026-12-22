# Acceptance: web Button in the white Apple style (B364)

Each line becomes one test with the same words. The source is in brackets, names as in `shape.md`.
Tests: `packages/ui/src/web/Button.test.tsx`, `packages/tokens/src/dtcg.test.ts` and
`contrast-pairs.test.ts`, `packages/ui/visual/keys.spec.ts` (real browser),
`apps/web/src/features/shell/shell-v4.dom.test.tsx`.

## Look

- [x] Given `<Button>Save</Button>`, then it is primary and md: `bg-bg-surface`,
      `border-text-primary`, a `text-text-primary` 600 label, a shadow, and no `bg-action-primary`
      [Rule Buttons, ADR, Set 287:184]
- [x] Given `variant="secondary"`, then it is `bg-bg-surface` with `border-border-strong`, a
      `text-text-secondary` 500 label and a shadow [Rule Buttons, Set 287:232]
- [x] Given `variant="tertiary"`, then it has no fill, no visible border, no shadow and a
      `text-text-link` 600 label [Rule Buttons and Color, ADR]
- [x] Given `variant="destructive"`, then it keeps `bg-action-destructive`, white 600 label and
      hover `bg-action-destructive-pressed`, with no shadow [Rule "Destructive unchanged", B342]
- [x] Given sizes sm, md and xl, then every variant is 36, 40 and 48 px high and pill shaped, and
      keeps its own label weight (secondary 500, the others 600) [Rule Buttons, Set]

## States

- [x] Given hover or press, then primary and secondary fill with `bg-bg-selected` and keep their
      border, and tertiary fills with `bg-bg-brand-subtle` [Rule Buttons, Card, B342 name mapping]
- [x] Given a pressed button of any variant, then it scales to 97% on the spring from `layer.ts`
      [Rule Buttons and Motion, Card]
- [x] Given reduced motion, then a pressed button does not scale or animate and still shows its
      pressed fill (real browser) [Rule Motion]
- [x] Given Tab to a primary button, then it has the 4 px `focus/ring` around its ink border; given
      a mouse click, then no ring (real browser) [Rule Buttons, B342]
- [x] Given `disabled`, then primary, secondary and tertiary are at 45% and destructive at 50%, and
      a click does not call `onClick` [Rule Buttons, Card, Set 287:418, B342]

## Tokens

- [x] Given the semantic colors, then `bg/brand-subtle` is #F5F8FF and `bg/hover` is still #F7F6F3
      [Rule Buttons, Set 287:358; "no other visual change"]
- [x] Given the contrast pairs, then they hold `text/link` on `bg/brand-subtle`, and every pair
      meets WCAG AA [umbrella acceptance, contrast gate]

## Shell

- [x] Given a business gives `job.create`, then the toolbar's "New job" is the white Primary
      (`bg-bg-surface`, `border-text-primary`) and still opens the New job drawer
      [ADR "white buttons", `screens-ledger.png`]

## Stories and screenshots (review check, not a unit test)

- `web-button--variants` shows every variant, size and state on the page color, next to
  `design/v4/components.png`
- The 11 baselines listed in `shape.md` are made again and looked at by eye. The visual check lets
  1% of pixels differ, so a stale picture can pass: do not trust green alone
- No other baseline changes, phone ones included

## Permissions

- None: no route, no data, no role. UI only

## Out of scope

- The old kit in `apps/web/src/features/ui` and every screen on it (B345 to B348, B355)
- Phone Button and the round New job button (B350, B351)
- A loading state
- sm icon 20 px and a 6 px gap as the Set draws them, and the Destructive shadow
- A stronger focus ring: 24% blue is faint on white, but the rule sets it for all primitives
- Removing `action/primary*` tokens (B355)
