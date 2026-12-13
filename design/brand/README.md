# Brand: app icon and wordmark

Approved by Edan on 2026-12-13 (issue #26). Not from Figma yet.

- **App icon** (`app-icon.svg`, `app-icon-1024.png`): white "j" on the accent blue gradient. The dot
  is a job on the map. `app-icon-dark.*` is the dark option B. Export iOS and Android sizes from
  the 1024 master; never add text or a transparent background (App Store rule)
- **Wordmark** (`wordmark.css`): lowercase "jovi" in Geist 600, the dots of the j and i are the
  accent blue dot from the icon. Built from the dotless letters `ȷ` and `ı` with the dot drawn on
  top. On blue or dark, the dots turn white or light blue. See `wordmark-sheet.png`
- Colors match the v3 tokens in `packages/ui/src/tokens.ts` (`ink` #111114, `accent` #2F5BEA;
  #5A80FF is a lighter accent only for the dots). Use the tokens in code, never these hex values
- Icon and wordmark together: `icon-sheet.png`, `brand-sheet.html`
