# Tasks: Offer push text carries the general area (B208)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

- [x] 1. Save spec documentation (`shape.md`, `acceptance.md`, `standards.md`)
- [ ] 2. Red: pgTAP `supabase/tests/offer_push_words.sql`; vitest for `offer-push-text`, `send`,
      the repo and the fake push
- [ ] 3. Green: migration `20261219030000_offer_push_words.sql` (`messaging.notify_offers` answers
      `words`); repo parses it; `offerPushText`; `PushMessage.text`; `notifyOffers` passes it,
      `pushSaved` passes null
- [ ] 4. `pnpm verify` and `pnpm test:db` green, retro done, PR ready
