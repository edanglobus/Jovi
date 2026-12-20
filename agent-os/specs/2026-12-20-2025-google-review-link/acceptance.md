# Acceptance: Google review link (B295)

Each line becomes one test with the same words. Tests are written before code.

## Search (suggestBusinessPlaces)

- [ ] Given an owner, when they search "Bright Home" for their business, then they get at most 5 suggestions, each with placeId, name and address
- [ ] Given the Google adapter, when it searches for a business, then it calls Places Autocomplete (New) with includedPrimaryTypes ["establishment"], region US and the session token
- [ ] Given the Google adapter, when it searches for an address (no kind), then the request is the same as before (no includedPrimaryTypes)
- [ ] Given text shorter than 3 characters after trimming, when the owner searches, then they get 400 validation_failed and Places is not called
- [ ] Given Places answers 403, when the owner searches, then they get 503 maps_unavailable and an error is logged with reason not_allowed only
- [ ] Given Places is down, when the owner searches, then they get 503 maps_unavailable and a warning is logged with reason unavailable only
- [ ] Given a caller who used 60 Places calls this minute (address search included), when they search for the business, then they get 429 rate_limited and Places is not called
- [ ] Given any search, when it is logged, then the log holds no typed text, Place ID, name or address

## Save and read (updateBusinessDetails, getBusinessDetails)

- [ ] Given an owner, when they save googlePlace {placeId, name, address}, then the answer and a new read show it, and identity.businesses.google_place_id holds the placeId
- [ ] Given a saved Google place, when the owner saves googlePlace null, then the answer shows googlePlace null and the Place ID, name and address are null
- [ ] Given a saved Google place, when the owner changes only the phone, then the Google place is kept
- [ ] Given a business with no Google place, when the owner reads business details, then googlePlace is null
- [ ] Given a placeId with a character outside A-Z, a-z, 0-9, _ and -, or longer than 255, when the owner saves it, then they get 400 validation_failed and nothing is saved
- [ ] Given a name that is blank or longer than 200, or an address longer than 300, when the owner saves it, then they get 400 validation_failed
- [ ] Given a body with only googlePlace, when the owner saves it, then it is accepted as a field to change
- [ ] Given the same Google place saved again, when the owner saves it, then nothing changes and no audit row is written
- [ ] Given a Google place change, when it is saved, then one audit row records the old and new Place ID

## Database

- [ ] Given identity.businesses, when a row has google_place_name without google_place_id (or the other way), then the check refuses it
- [ ] Given identity.update_business, when a caller without business.manage in that business calls it directly, then it refuses and nothing changes
- [ ] Given the new columns, when audit.columns is read, then both are listed, not personal
- [ ] Given rows from B127 with a Place ID and no name, when the migration runs, then they get the business name and the both-or-none check is valid
- [ ] Given identity.check_business_manage, when the owner calls it, then it passes; when a tech calls it, then it is 42501

## Review email (B127, end to end)

- [ ] Given a business whose owner saved a Google place, when a done job's review request item runs, then the email links to https://search.google.com/local/writereview?placeid=<that Place ID>
- [ ] Given the owner cleared the Google place, when a done job's review request item runs, then no email is sent (reason no_place_id)

## Web: Business details drawer

- [ ] Given an owner on Settings, when the page shows, then it shows "Settings", "Your business, team access and log in" and a Business details button
- [ ] Given the owner opens Business details, when the drawer shows, then it shows the business name, main phone and address (read only) and the Google review link card with "The review email sends customers straight to this Google page"
- [ ] Given the owner types at least 3 characters in "Find your business on Google", when 300 ms pass with no typing, then up to 5 places show as radio cards with name and address
- [ ] Given the owner picks a place and presses Save, when the save works, then one PATCH sends only the changed fields with googlePlace and the drawer closes
- [ ] Given a saved Google place, when the drawer opens, then the saved place shows picked with its name and address
- [ ] Given a saved Google place, when the owner presses Remove and Save, then the PATCH sends googlePlace null
- [ ] Given the drawer, when it shows, then the info line reads "No star page first. A Yelp link comes later."
- [ ] Given the search answers 503 maps_unavailable, when the drawer shows, then it says the search is not available now and the rest of the form still saves
- [ ] Given the save answers 400 validation_failed, when the drawer shows, then the field's error shows and the drawer stays open
- [ ] Given the owner presses Cancel, when the drawer closes, then nothing is sent

## Permissions

- [ ] Given a tech (no business.manage), when they search business places, then they get 403 permission_denied and Places is not called
- [ ] Given a token that still says business.manage but the live check says no, when they search business places, then they get 403 permission_denied and Places is not called
- [ ] Given a tech, when they save googlePlace, then they get 403 permission_denied
- [ ] Given the owner of business A, when they search or save for business B, then they get 404 not_found, Places is not called and B is unchanged
- [ ] Given a signed-out caller, when they search business places, then they get 401
- [ ] Given a person without business.manage, when the web sidebar shows, then Settings is hidden (as today)

## Out of scope

- Phone screen (no design), star page (Edan #428: no), Yelp link (later version)
- Editing the six-part address and time zone on web (no web design)
- A Place Details check of the saved Place ID, rating or review count
- The rest of the Settings page
