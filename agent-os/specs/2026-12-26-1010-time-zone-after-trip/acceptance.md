# Acceptance: phone pages follow the phone's time zone after a trip (B706)

Sources: `reference/product-spec.md` F2 (an offer shows its time) and F5 (the lines behind a balance), and the approved line of
`2026-12-24-0643-phone-estimates` (B556): the phone's time zone is read when a page draws, not once when the app opens.

- [x] Given Today is open, when the phone moves to another time zone and the app comes to the front, then the day under the title is the new zone's
- [x] Given an open offer, when the phone moves to another time zone and the app comes to the front, then its time is in the new zone
- [x] Given a canceled job, when the phone moves to another time zone and the page draws again, then its times are in the new zone
- [x] Given the lines behind a balance, when the phone moves to another time zone and the app comes to the front, then their dates are in the new zone
- [x] Given an open offer or the lines behind a balance, when the app comes to the front, then the page draws again by itself

## Out of scope

- The lines behind a balance in the business's time zone: today they use the phone's, and that is a product choice
- A test on a real phone: that iOS and Android give a running app the new zone is their part
