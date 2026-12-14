# 0019 Maps: Google Places API (New) only, behind one adapter

Status: accepted (Edan, 2026-12-14)
Date: 2026-12-14

## Context

New job needs address autocomplete (B82). Edan made a Google Cloud project with billing and a
$20 budget alert, and an API key restricted to Places API (New) only. It is the GitHub `dev`
environment secret `GOOGLE_MAPS_API_KEY`.

## Decision (Edan)

- Provider is Google Maps behind one port in `apps/api/src/integrations/maps`, with a fake
- Address autocomplete and place details use Places API (New). The adapter answers the address
  text and its coordinates (lat, lng) from the Places result, so no Geocoding call is needed
- Geocoding API, Maps JavaScript API and any in-app map are off for now
- Directions open Google Maps or Waze on the phone with a deep link. No key, no SDK
- The key lives in the API only (`GOOGLE_MAPS_API_KEY`). It never goes in a phone or web build
  (no `EXPO_PUBLIC_` or web `/config.json` name). The app asks the API

## Consequences

- B82 is unblocked. Missing key: the API uses the fake adapter, so dev and tests work without it
- The dev smoke check only checks the key is set (warns if not), never prints or calls with it
- A deployed API gets the key as a Secret Manager secret through Terraform `secret_env`
  (`google-maps-api-key`, commented in `prod.tfvars` until it has a value). Until then the
  deployed API uses the fake adapter
- Turning on another Maps product means a new key restriction, a budget check and an ADR update
