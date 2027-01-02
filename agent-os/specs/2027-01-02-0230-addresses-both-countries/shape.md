# Shape: addresses in both countries, and a search that says when it fails (B1005)

Edan, 2027-01-02, with a picture of New job holding "110 Covina avenue long beach" and no list: "see why
typing addresses doesnt suggest addresses like google maps and fix it".

## Why it happened

- B884 looked in one country, the one of the business's time zone. A business set up in Israel's zone never found an address in the US
- Each failure but "off" (Google down, no network, too many at once) looked like an empty list
- An address kept in a draft was not searched until the next key

## Decisions

- Every search looks in the US and Israel, the two markets, in one call: the cost does not change. This replaces B884's "Israel only" and "US only"
- The business's own area comes first: Google is asked to prefer places near its usual area (B626). With none, a business in Israel's zone prefers Israel; else Google prefers the US by itself, from where our server is
- A failed search says so under the field, and so does one that found nothing. The typed address can always be saved. This replaces B678's "no hint" for these
- A plan without address search stays silent, as B678 decided
- A field that holds an address typed by hand searches it when the field is pressed, in New job. A saved or picked one does not
- A picked street with a typed house number has no place, so in a reopened draft it counts as typed by hand
- On the web the list floats over the form, so nothing under the field moves (B1001)
