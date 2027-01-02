# Shape: addresses come while typing (B1023)

Edan, 2027-01-02: "make sure the auto location completion working in live typing like in google maps".

## Why it was not like Google Maps

- Both apps asked only after a pause (250 ms on the web, 300 ms on the phone). Who types without a pause saw nothing until they stopped
- An answer that came after the next letter was thrown away

## Decisions

- From the third letter the first ask goes at once, then at a pace while typing: 4 asks 250 ms apart, 4 more 500 ms apart, then one a second. A pause is answered 300 ms after the last key. Fewer letters find nothing useful, and Google itself advises three or four
- Rows for fewer letters show while the person types on. They never replace newer ones. On the phone only the answer for the newest text may say that none was found or that the search failed
- Google's cost: of a search that ends in a pick, Google bills at most 12 asks (USD 2.83 per 1,000 after 10,000 free a month) and the pick (USD 5 per 1,000 after 10,000 free). So at most about 4 cents an address, and nothing in the free part: some 830 addresses a month at 12 asks each. An unpicked search bills each ask. Prices read on 2027-01-02
- The limit per person goes from 60 to 120 calls a minute, so a few long addresses in a row are not refused. The limits of searches per day and month stay as they are, and 12 calls on one session token are one search (`billing.features.calls_per_unit`). The pace keeps a whole address within that; a very slowly typed one can count as two
