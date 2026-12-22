# Acceptance: web log in to v4 (B449)

Each line becomes one test with the same words, but the "Real browser" lines, checked by hand.

## Shared parts (`packages/ui/src/web`)

- [x] Given `Input size="lg"`, then the field is 48 px high with 16 px text; left out, it is 40 px as before
- [x] Given `Input` with `hint`, then the input is described by the hint; with an error too, then the error replaces it
- [x] Given `Input` with `labelEnd` and `end`, then both show, and the label's own words stay the label alone
- [x] Given `Input` with an error, then the error is read out at once (`role="alert"`)
- [x] Given `PasswordInput`, when Show is pressed, then the text shows, the button says Hide, and the field keeps its value; pressed again, it hides
- [x] Given Show in a form, when it is pressed, then the form is not sent
- [x] Given `CodeInput length={6}` with "4821", then four boxes are filled, and one input takes typing, paste and the browser's code
- [x] Given `CodeInput` with an error, then the input is `aria-invalid` and described by the line, which is read out at once
- [x] Given a code pasted with spaces, then all its digits arrive
- [x] Given the password is shown, when its form is sent, then the field hides again
- [x] Given `FormPage`, then the title is the page's one `h1`, and the `aside` is hidden under 900 px
- [x] Given `PhonePreview`, then its picture has an empty alt and loads lazily
- [x] Given `TextLink` with `href`, then it is a link; with `onClick` alone, then a button that never sends a form
- [x] Given `Logo` with `mark`, then the picture takes the square's place and the word is still read once

## Log in

- [x] Given no one signed in, when the log in page shows, then it says "Welcome back" and "Log in to see where the day stands.", with no sidebar and no line about technicians
- [x] Given a wrong password, then its line shows under the password field, that field is invalid, and the name field is not
- [x] Given no name typed, when Log in is pressed, then the line shows under the name field
- [x] Given a limit or a lost connection, then the line shows above the button and no field is invalid
- [x] Given a wrong code, then the line shows under the code boxes
- [x] Given the next step opens, then the phone picture stays as it was, with no second fade in
- [x] Given the password is shown, when Log in is pressed, then what was typed is sent, as before
- [x] Given the phone picture, then it adds no words a screen reader reads but the headline

## Create account and reset

- [x] Given create account, code, reset and reset code, then each shows on the same page look with its phone panel
- [x] Given the reset code step, then the title is "Check your email"
- [x] Given a line for a field (create account), then it shows under that field

## Unchanged

- [x] Given the tests of B118, B134 and B275, then they pass; only the old title and subtitle words are changed
- [x] Given setup steps 1 and 3, then they look and work as before
- [x] Every word comes from `t()`, every color from a token

## Real browser

- [x] At 390, 700, 900, 1440 and 1920 px, and at 1440 x 600: no sideways scroll, the button can be reached, the panel never covers the form
- [x] Tab order: name, password, Show, forgot password, stay logged in, Log in, Create an account
- [x] The picture is not asked for at 390 px

# Acceptance: phone log in to v4 (B450)

## Shared parts (`packages/ui/src/components`)

- [x] Given `Input` with `hint`, then it shows and is spoken with the field; with an error too, then the error replaces it
- [x] Given `Input` with `labelEnd` and `end`, then both show, and `labelEnd` stands on the label's row, never over the field
- [x] Given `PasswordInput`, when Show is pressed, then the text shows and the button says Hide; pressed again, it hides
- [x] Given the password is shown, when the field is emptied after a wrong try, then the next one starts hidden
- [x] Given Show (web and phone), then a screen reader hears which field it is for
- [x] Given `TextLink`, then it is a button, or a link when asked, with a target 44 high
- [x] Given the password is shown, when its form is sent, then the field hides again
- [x] Given an error in `Input` or `FormNote`, then it is read out at once, on an iPhone too
- [x] Given `FormPage`, then the title is the one heading and back has its words
- [x] Given `WelcomePage`, then the picture is silent, and the order is logo, title, subtitle, buttons, note

## Screens

- [x] Given Welcome, then Log in is primary and Create account secondary (only Create account with `passwordLogin` off, as in B44)
- [x] Given wrong details, then the log in line has the same words as the web and still never says which part was wrong
- [x] Given wrong details, then only the password turns red, as on the web (B44 marked both fields)
- [x] Given Log in, then "New here? Create an account" opens Create account
- [x] Given a failed reset, then its line sits under the code, under the password, or above the button
- [x] Given the tests of B44, B132 and B281, then they pass; only button looks and words changed here differ

## By hand

- [ ] On a real iPhone and Android phone: the keyboard never covers the field or the button, VoiceOver reads Show with its field and errors at once

# Out of scope

- Setup's look (B348), Privacy, Terms and Help (B325, B328)
- What log in does: calls, session, limits
