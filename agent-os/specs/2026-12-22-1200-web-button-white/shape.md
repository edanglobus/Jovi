# Shape: web Button in the white Apple style (B364)

Restyle the one web `Button` (`packages/ui/src/web/Button.tsx`, B342). Same props, sizes and
behavior; only the look of primary, secondary and tertiary changes.

Sources, short names used in `acceptance.md`:

- **Rule**: `agent-os/specs/2026-12-22-0100-ui-shift-v4/shape.md`, "Buttons", "Color", "Motion"
- **ADR**: `agent-os/decisions/` 0022
- **Set**: Figma 287:448 (`design/v4/components.png`); **Card**: Figma 312:2473
  (`design/v4/screens-ledger.png`). Both read on 2026-12-22. Merged in #644
- **B342**: `agent-os/specs/2026-12-22-0600-ui-web-primitives`, what stays as it is

## The look

| State          | Primary                                                                       | Secondary                                                                    | Tertiary                           | Destructive (unchanged)         |
| -------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------- | ------------------------------- |
| Rest           | `bg/surface`, 1 px `text/primary` border, `text/primary` 600, shadow 0 1 2 8% | `bg/surface`, 1 px `border/strong`, `text/secondary` 500, shadow 0 1 2 at 5% | no fill or border, `text/link` 600 | `action/destructive`, white 600 |
| Hover          | fill `bg/selected`, border stays                                              | fill `bg/selected`, border stays                                             | fill `bg/brand-subtle` (new)       | `action/destructive-pressed`    |
| Pressed        | hover fill + 97% on a spring                                                  | same                                                                         | same                               | 97% on a spring, fill as today  |
| Keyboard focus | rest look + 4 px `focus/ring`                                                 | same                                                                         | same                               | same                            |
| Disabled       | rest look at 45%, no pointer events                                           | same                                                                         | same                               | 50%, as today                   |

- Icons take the label's color. Sizes stay sm 36, md 40, xl 48; labels 14 (xl 16). The label
  weight belongs to the variant now (xl sets 600 today, which would beat Secondary's 500)
- Pressed sets the fill itself (`active:`): a touch screen has no hover
- Reduced motion: no transition and no scale; the pressed fill still shows
- No loading state: the web Button has none and the design draws none. Not added here

## Tokens

- **New: `bg/brand-subtle`** = brand 25 `#F5F8FF` in `packages/tokens/src/json/color.tokens.json`.
  Screens may not use the primitive `brand/25`. B372's selected row can use it too
- `bg/hover` is not changed. It is gray 50, the page's own color, and table rows and nav items use it
- The two shadows (mixed from the ink token, like `FLOAT_SHADOW`) and the press spring are named
  constants in `src/web/layer.ts`. `@jovi/tokens` has no shadow or motion group yet, and one
  component is not a reason to add one. Spring: scale only, 350 ms, ease-out curve with a light
  overshoot; the fill fades in 150 ms
- `action/primary` and `action/primary-hover` lose their last user. They stay until B355 cleans up

## Contrast (WCAG AA)

| Pair                                              | Ratio         | Bar  |
| ------------------------------------------------- | ------------- | ---- |
| `text/primary` on `bg/surface` / `bg/selected`    | 17.35 / 15.10 | 4.5  |
| `text/secondary` on `bg/surface` / `bg/selected`  | 9.98 / 8.68   | 4.5  |
| `text/link` on `bg/surface` / `bg/page`           | 5.41 / 5.01   | 4.5  |
| `text/link` on `bg/brand-subtle` (new pair in CI) | 5.09          | 4.5  |
| Secondary border `border/strong` on white / page  | 1.51 / 1.40   | none |

The Secondary border is decoration: the label names the button. Disabled buttons are exempt.

## Where design, rule and code disagree

1. **Hover fill.** Rule and Figma say `bg/hover`, and Figma's `bg/hover` is `#F1EFEA`. Ours is
   `#F7F6F3`, so on the page a hovered button would vanish into it. We use our `bg/selected`,
   which is `#F1EFEA`: same color, other name (mapping already written down in B342)
2. **Tertiary blue.** Figma's `text/brand` is `#004EEB`. The written Color rule and the ADR say
   `#155EEF` for Tertiary buttons. The written rule wins: `text/link`
3. **Focus ring.** Figma's Focused variants have a ring 0 px wide, so the pictures show none. The
   rule says 4 px at 24%: we keep the ring every web primitive has
4. **Secondary shadow.** The rule names none; the Set draws 0 1 2 at 5%. We follow the Set
5. **Disabled.** The rule says 45%, and also "Destructive unchanged"; the Set draws Destructive at
   50%. So 45% for three variants, 50% for Destructive
6. **Left alone.** The Set draws a 20 px icon in sm and a 6 px gap (ours: 16 and 8), and a faint
   shadow on Destructive. Not in this item ("no other visual change"); see Out of scope

## What changes by itself, and what does not

**By itself** (they render this Button):

- `apps/web/src/features/shell/components/AppShell.tsx`: New job in the toolbar, white with an ink
  border on every page
- `apps/web/src/features/shell/components/WebSidebar.tsx`: the collapse arrow is Tertiary, so it
  turns from ink to blue
- `DataTable` Previous and Next (Secondary)
- 11 story baselines in `packages/ui/visual/__screenshots__`: `web-button--variants`,
  `web-card--surface`, `web-datatable--empty`, `web-datatable--jobs`, `web-dialog--alert`,
  `web-dialog--open`, `web-dialog--from-a-trigger`, `web-drawer--open`,
  `web-drawer--from-a-trigger`, `web-emptystate--kinds`, `web-pageheader--kinds`

**Needs an edit here**:

- `Button.stories.tsx` copies the hover classes to draw Hover and Pressed
- `Button.test.tsx` and `apps/web/src/features/shell/shell-v4.dom.test.tsx` ("toolbar") expect the
  old dark `bg-action-primary`
- `packages/ui/AGENTS.md`: one line on what each variant looks like

**Does not change**:

- The old kit `apps/web/src/features/ui/Button.tsx` (`accent`, `ghost`, `danger`, `buttonStyle`):
  its own code and v3 colors. All screens, their dialogs and drawers, banners, empty and error
  states use it, also the New job drawer's own buttons. They move with B345 to B348; B355 deletes
  the kit. Until then a white New job sits above filled buttons on old screens
- `ICON_BUTTON` (close, row menu), Menu, Segmented, NavItem: they do not use Button
- The phone `Button` (B350) and the phone baselines

## Standards

`global/encapsulation.md`, `global/reuse.md`, `global/naming.md`, `web/app.md`, `testing/tdd.md`,
`packages/ui/AGENTS.md`, `packages/tokens/AGENTS.md`.
