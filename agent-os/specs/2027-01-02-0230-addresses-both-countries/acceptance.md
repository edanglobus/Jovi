# Acceptance: addresses in both countries

## API

- [x] Given any business, when an address or a Google business is searched, then Google is asked for the US and Israel in one call
- [x] Given a business in Israel's zone with no area to be near, then places in Israel are preferred, not required
- [x] Given a point to be near, then that point is preferred, in either zone
- [x] Given a business in Israel's zone, when a US address is typed, then it is found
- [x] Given the zone can't be read, then both countries are still searched, and the log has no typed text

## Both apps

- [x] Given maps are down, too many searches or no network, then the field says the lookup failed and the job can still be saved
- [x] Given an answer with no address, then the field says none was found
- [x] Given a plan without address search, then nothing is said
- [x] Given suggestions come again, a pick, or a text too short, then the line is gone
- [x] Given New job holds an address typed by hand, when the field is pressed, then it is searched; a picked or saved one is not
- [x] Given suggestions on the web, then the list is over the form and the fields under it stay in place
