# Shape: log in to v4, "the app itself" (B449 web, B450 phone)

Edan asked for a nicer log in page and picked direction D on 2026-12-22: the form beside a phone that
shows the real Today screen. Pictures: `design/v4/login/`. No new route, contract, table or permission:
the steps, calls and error words of B134, B118 and B275 stay.

## Web (B449)

- **Two halves from 900 px.** Left: logo at the top, the form 400 px wide in the middle. Right: a
  paper panel (`bg/selected`, radius 28, 12 px from the edges) with one headline and the phone, cut by
  the panel's bottom edge
- **Under 900 px** the panel is gone (its picture is not even loaded), the form starts under the logo
- **The panel is decoration.** The picture has an empty `alt`. Names and jobs in it are made up
- **Form.** Title 36/44, one line under it, fields 48 px high, one xl button (the v4 primary). Forgot
  password sits on the password's label row
- **Show / Hide** on every password field, words not an eye icon. A field starts hidden on each visit
- **Errors sit where they belong**: name missing under the name; password missing and wrong password
  under the password; limits and lost connections above the button. All are read out (`role="alert"`)
- **Copy.** "Welcome back" / "Log in to see where the day stands." The old line said technicians use the
  phone app; it goes, since techs get the web (B423). Copy names no trade and not the product
- **The name can change.** The word is `shell.logo` (as in the sidebar), the mark is one file (`public/app-mark.svg`), the
  picture is one file (`assets/app-today.webp`, exported from Figma 362:4803)

The browser's 8 px body margin goes (`styles/base.css`): it made every full height page scroll a little.

New in `@jovi/ui/web`: `FormPage` (logo, title, form, `aside`), `PhonePreview`, `CodeInput`, `TextLink`,
`FormNote`; `Input` gets `size`, `hint`, `labelEnd`, `end`; `PasswordInput` is an `Input` with Show;
`Logo` gets `mark`.

## Decisions (mine, easy to change)

- Setup pages keep their old card (`AuthCard`): they are B348's
- Privacy, Terms and Help are drawn at the bottom but have no page yet: B325 and B328 add them. No dead links
- Hints stay under the fields ("At least 10 characters."): the pictures put them in the label

## Phone (B450, next PR)

Welcome is the same phone behind a sheet with Log in and Create account; log in is the web's form with a
round back button. Its acceptance lines are written with that PR.
