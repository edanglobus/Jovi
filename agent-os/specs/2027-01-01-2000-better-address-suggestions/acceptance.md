# Acceptance: address suggestions that feel like other sites

## API

- [x] Given a point to be near, then Google's first answer stays first, then those within 50 km, then the rest, each in Google's order
- [x] Given Hebrew letters, then Google is asked for Hebrew; else English; a pick is read in the language sent
- [x] Given a search, then the business's zone is read beside the count, and a refused search still asks Google nothing

## Both apps

- [x] Given an apt or unit in the typed text, then it is left out of the search and comes back after the picked address
- [x] Given a state such as `FL 33101`, or a street with no unit, then nothing is left out
- [x] Given a pick of a street alone after a typed house number, then the number stays and no place is sent
- [x] Given text added after a picked address, then the place is kept and nothing is searched; given the picked text itself changes, then it is not
- [x] Given the same text again, then it is not asked again

## Web

- [x] Given the next letter, then the list stays until the new answer
- [x] Given the arrows and Enter, then a row is picked and the form is not sent; Escape closes the list and not the panel
- [x] Given the next answer changes the rows, then the chosen row is still the same place, or none
- [x] Given the field is left, then the list closes
- [x] Given a pick, then the full address comes in, unless the text was changed or the form closed since; the next search has a new session token

## Phone

- [x] Given suggestions, then each row has the street, and the city under it
