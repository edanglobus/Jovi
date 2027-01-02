# Shape: addresses of the business's country (B884)

Edan, 2026-12-27: "does the address complete working good? because when itype sometime it doesnt", with
the text "kefar tavor". Markets are the US and Israel; the search was fixed to the US.

## Decisions

- The country comes from the business's time zone. The saved address country can't say it: the apps write `US` for every business
- Israel's zone: Israel only. Every other zone, and one that can't be read: the US, as before
- The check stands where every paid search goes through (`createCountedMaps`), so New job, a customer's address, the settings and the Google review search all follow it
- The maps port takes a list, `countries`, so a business near a border or a third market is one line
- A search near the tech's place is another piece of work ("Make tech location optional")

Replaced on 2027-01-02 by `2027-01-02-0230-addresses-both-countries`: both countries are searched, this one is preferred.
