# Acceptance: backgrounds and dark mode

## Values (B671)

- [x] Given Dark or any background, when the contrast check runs, then every pair in `contrast-pairs.ts` passes, as in Light
- [x] Given a semantic color with no dark value, when the tokens are made, then it fails and names the color
- [x] Given Light and Clean, when the tokens are made, then every value is the same as before this spec

## Look (B672 web, B674 and B675 phone)

- [x] Given nothing was chosen, when the app opens, then it is Light and Clean, also on a phone or computer set to dark
- [x] Given Dark is pressed in Appearance, when the press ends, then the whole app is dark at once, with no Save
- [x] Given Same as phone (web: Same as computer), when the device turns dark or light, then the app follows without a restart
- [x] Given Dark was chosen, when the app or page opens again, then it is dark from the first paint
- [x] Given Dark was chosen, when the person signs out and in again on the device, then it is still dark after log in
- [x] Given a saved value this version does not know, when the app opens, then it is Light and Clean and nothing breaks
- [x] Given the device refuses to save, when Dark is pressed, then it works until the app closes
- [ ] Given Dark, when any screen, sheet, dialog, menu, chart or toast after log in shows, then no word or icon is unreadable and no light
      box is left (pictures of every page, web and phone)
- [ ] Given Dark on the phone, when the status bar and keyboard show, then they are dark too
- [x] Given Dark, when log in, join, terms, a receipt, an estimate page, an email or a PDF opens, then it is light

## Background (B673 web, B676 phone)

- [x] Given Sky, Sand or Sage, when any page opens, then its colors follow and text, buttons and status colors do not change
- [x] Given Bax's street in Light, when Today opens before 17:00 device time, then it is morning and he waves
- [x] Given Bax's street in Light, when Today opens from 17:00, then it is evening and he gives a thumbs up
- [x] Given Bax's street in Light, when Today opens at 23:00, then it is still the evening street and the app's colors are Light
- [x] Given Bax's street in Dark, when Today opens at any hour, then it is the night street
- [x] Given it is after 17:00 and all jobs of the day are done or canceled, when Today opens, then he sleeps; with one job left he does not (a tech with no board: he stays awake, see `b674-b676.md`)
- [x] Given a day with many jobs, when Today opens, then the first card starts at the same place as on Clean
- [x] Given he already shows on Today (Get started, a new offer, nothing on), when the street shows, then it has no second Bax
- [ ] Given large text, a narrow screen or a long line under the title, when Today opens, then the words are never over houses or Bax
- [x] Given Bax's street, when another page opens, then it has the street's colors and no picture
- [x] Given a screen reader, when Today opens with the street, then nothing of the picture is read out
- [x] Given another `MASCOT_NAME`, when Appearance opens, then the street has the new name

## Appearance page

- [x] Given an owner or a tech, when they open Me (web: Settings), then both can open Appearance and it shows what is on now
- [x] Given a screen reader or keyboard, when Look or Background is used, then each is one group of radio choices and the picked one is said
- [x] Given one person changes it, when a teammate opens the app, then theirs did not change

## Permissions

- [x] No key needed: it is a choice on the person's own device, sends nothing and reads nothing from the API

## Out of scope

- Saving it on the account, a business color, own photos as a background, new pictures, movement
- Dark for log in and customer pages; the Home Screen icon in dark
