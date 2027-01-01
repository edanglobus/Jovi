# Shape: address suggestions that feel like other sites (B991)

Edan, 2027-01-01: "try to make the location auto complete better, i feel that it is working bad and not
like other sites". Read from the code, web and phone; no live Google call was made.

| What was wrong                                                                            | Now                                                                                     |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Rows were sorted again by distance, so the place that fits best could come last (B626)    | Google's best match is first, then those within 50 km, then the rest, in Google's order |
| On the web the list went away at every letter and came back                               | It stays until the next answer                                                          |
| On the web no arrow keys or Enter, and the list stayed open after the field was left      | Arrows, Enter, Escape; it closes when the field is left                                 |
| One long gray line per row                                                                | The street in strong text, the city after or under it                                   |
| `412 7th Ave Apt 4B` was searched with the apt, and a pick lost it                        | The apt is left out of the search and put back after the pick                           |
| Google often knows the street only: a pick lost the typed house number                    | The number stays. No place is sent then: the point would be the middle of the street    |
| A letter after a picked address (`, Apt 4`) forgot the place and searched again           | New job keeps the place while the picked text is still the start                        |
| Hebrew letters got English answers                                                        | Answers are in the language typed                                                       |
| The web never read the full address and used one Google session for many picks            | A pick reads the full address with the ZIP, as the phone does, and ends the session     |
| A new business could wait 1.5 s for the point to search near; the zone was read in a line | At most 0.5 s, and the zone is read beside the count                                    |
| The same letters were asked, and paid, again after a delete                               | Answers are kept while the form is open                                                 |

## Decisions

- Cost: the web now reads the full address at a pick, as the phone does ($5 per 1,000 after 10,000 free a month). For a job it replaces the read at the save; new are a customer's edited address and a form closed after a pick. Repeated letters cost less than before. The wait after the last key stays (250 ms web, 300 ms phone), since a shorter one means more paid calls
- "Near the business first" (B626) is kept by Google's own bias and the 50 km rule; only a better match may stand before it
- US only or Israel only by the business's zone stays (B884)

- Google says if a row is a street alone (`types` has `route`), so the apps don't guess it from words
- A pick typed in Hebrew keeps its city in Hebrew, as its address is

## Out of scope

Near the tech's own place (B890, waits for its PR). Keeping the place while an apt is added in Edit job.
Typing mistakes are Google's work; nothing of ours hides its answers.
