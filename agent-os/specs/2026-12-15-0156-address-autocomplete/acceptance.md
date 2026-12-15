# Acceptance: New job address autocomplete (B82)

Each line becomes one test with the same words. Tests are written before code. No test reaches
the real Google API: adapter tests pass a fake `fetch`.

## Maps port and picker

- [ ] Given no GOOGLE_MAPS_API_KEY, when createMapsProvider is used, then it gives the fake provider
- [ ] Given GOOGLE_MAPS_API_KEY set and an injected fetch, when createMapsProvider is used, then calls go through that fetch with the key in X-Goog-Api-Key
- [ ] Given APP_ENV staging or prod and no GOOGLE_MAPS_API_KEY, when the config loads, then it fails naming GOOGLE_MAPS_API_KEY; local, dev or unset still start with the fake
- [ ] Given the fake provider, when "7th ave" is suggested, then it answers the fixed addresses that contain those words and records the call
- [ ] Given the fake provider, when a fake suggestion's placeId is resolved, then it answers its text, lat and lng; an unknown placeId answers null

## Google adapter (fake fetch)

- [ ] Given text and a session token, when suggest runs, then it POSTs https://places.googleapis.com/v1/places:autocomplete with input, sessionToken and includedRegionCodes ["us"]
- [ ] Given Google answers place predictions, when suggest runs, then it answers placeId, mainText and secondaryText for at most 5, and drops query predictions
- [ ] Given a prediction with no secondary text, when suggest runs, then secondaryText is null
- [ ] Given a placeId, when resolve runs, then it GETs places/<placeId> with the session token and field mask formattedAddress,location, and answers text, lat and lng
- [ ] Given Google answers 404 for the place, when resolve runs, then it answers null
- [ ] Given Google answers 403, when a call runs, then it throws MapsUnavailable with reason not_allowed
- [ ] Given Google answers 429 or 500, or fetch throws or times out, when a call runs, then it throws MapsUnavailable with reason unavailable
- [ ] Given Google answers 200 without a location, when resolve runs, then it throws MapsUnavailable with reason unavailable
- [ ] Given any failed call, when the error is read, then its message has no key, typed text or answer body

## Routes

- [ ] Given an owner of business A, when they POST /v1/addresses/suggest with "412 7th", then they get 200 with the provider's suggestions (at most 5)
- [ ] Given text under 3 characters after trim, when suggest is called, then it is 400 validation_failed and the provider is not called
- [ ] Given an owner, when they POST /v1/addresses/resolve with a suggested placeId, then they get 200 with address text, lat and lng
- [ ] Given a placeId the provider does not know, when resolve is called, then it is 404 not_found
- [ ] Given a placeId with a slash or a dot, when resolve is called, then it is 400 validation_failed and the provider is not called
- [ ] Given the provider throws MapsUnavailable, when suggest or resolve is called, then it is 503 maps_unavailable with no key or vendor text in the body
- [ ] Given a caller who made 60 address calls in the last minute, when they call again, then it is 429 rate_limited and the provider is not called
- [ ] Given the contract, when suggestAddresses and resolveAddress are read, then they are POST, access job.create, and list 404 not_found, 429 rate_limited and 503 maps_unavailable

## App (new job address field)

- [ ] Given a known customer with a last address, when the address field shows suggestions, then the last address is the first row marked "Used on her last job"
- [ ] Given a suggestion with the same text as the last address, when rows are built, then it shows once, as the past row
- [ ] Given fewer than 3 typed characters, when rows are built, then no suggestion is asked and only the past row can show
- [ ] Given the owner types, when 300 ms pass with no new key, then suggestAddresses is asked once with the latest text and the search's session token
- [ ] Given an answer for older text comes after a newer one, when it arrives, then it is dropped
- [ ] Given the owner picks a suggestion, when resolveAddress answers, then the street field holds its text and the next search uses a new session token
- [ ] Given the owner picks the past row, when it is picked, then the street field holds the last address and no API call is made
- [ ] Given suggestAddresses answers 503, 429 or the network fails, when the owner types, then no list shows and the typed text stays (the job can be sent as typed)
- [ ] Given resolveAddress fails, when a suggestion is picked, then the street field holds the suggestion's main and secondary text

## Permissions

- [ ] Given a tech without job.create, when they call suggest or resolve, then it is 403 permission_denied and the provider is not called
- [ ] Given an owner of business A, when they call suggest or resolve with business B's id, then it is 404 not_found and the provider is not called
- [ ] Given no sign-in, when suggest is called, then it is 401
- [ ] Given a token that still says job.create but the live check (`jobs.check_job_create`, `platform.can`) says no, when suggest or resolve is called, then it is 403 permission_denied and the provider is not called (B29)

## Out of scope

- Saving lat, lng on the job; more past addresses than the last one; location bias; map view;
  Geocoding; deployed key value; web form
