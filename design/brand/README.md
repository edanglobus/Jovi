# Brand: name, app icon and mascot

Name **Servlex** and icon A approved by Edan on 2026-12-22 (Figma page "08 New look · v4", section
383:5764). The name is not final: it may change before production. "Jovi" stays the code name.

- **App icon** (`app-icon.svg`, `app-icon-1024.png`): a white S on the brand blue gradient. The S is
  a road and the dot is the job at its end. Never add text or a transparent background (App Store rule)
- **Test app** ("Servlex Dev", B630): the same mark, dark with a yellow dot, so nobody opens the wrong app.
  Drawn from the same file by `scripts/brand-icons.mjs`
- **Name**: Inter Semi Bold beside the icon, written "Servlex", drawn by `Logo` in `@jovi/ui`
- **In the apps**: always `AppLogo` from `features/brand` (web and phone have their own), with
  `collapsed` for the icon alone. Never a letter in a square, never a second copy of the picture.
  The phone's start screen is the white logo on blue (`splash-logo.png`, drawn by `scripts/brand-icons.mjs`); Expo Go shows its own icon, only a real build shows ours

## Change the name or the icon

1. `PRODUCT_NAME` in `packages/shared/src/constants/product.ts`: every screen, email, receipt and
   file name follows
2. `<title>` in `apps/web/index.html`, and `name` and the permission texts in `apps/mobile/app.json`:
   plain files, a test fails until they match
3. Icon: edit `app-icon.svg`, then `node scripts/brand-icons.mjs` draws every web and phone file (needs `cwebp`)
4. Figma: the `Log in logo` component 357:4484 and the sidebar texts on page 08

## Change the mascot's name or look

He is "Bax" to people and `Mascot` in code (rules and pictures: [`design/v4/bax`](../v4/bax/README.md)). No screen
names him or a picture, so a change stays here:

1. `MASCOT_NAME` in `packages/shared/src/constants/product.ts`
2. Pictures: new files with the same names in `design/v4/bax/poses`, then `node scripts/brand-mascot.mjs`
   draws the files of the apps and the phone notices (needs `cwebp`). `peek.webp` cut at another height: `MASCOT_PEEK` in `constants/mascot.ts`
3. A pose that is new to an app: add it to `PICTURES` in the script, run it, then to `pictures` in that app's
   `features/brand/Mascot.tsx`. A whole new pose: `MASCOT_POSES` too
4. His street behind the pages (B673), with him on Today only: `street-houses-*.svg` in `apps/web/src/features/brand/assets`, drawn from
   `design/v4/backgrounds/scenes`. The sky is a color that fills the page (`street-pictures.ts`), the houses stand at the bottom
   On the phone (B676) the same street is drawn in code: `apps/mobile/src/features/brand/Street.tsx`, its colors in
   `packages/tokens/src/street-colors.ts`
5. He also stands in two scenes, on Today only, The workshop (`lean`) and Up close (`peek`, B780): place and size are `sceneMascots` in
   `packages/tokens/src/scenes/draw-scene.ts`. Look at both after a change of these poses
6. His yellow: `bg/mascot` in `packages/tokens`

Not part of a rename (accounts and installed apps depend on them): the `jovi://` link, bundle ids,
Expo slug, cloud projects, the repository, `@jovi/*` packages, storage keys and cookies.
