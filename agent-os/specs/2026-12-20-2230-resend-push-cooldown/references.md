# References

- Backlog B309 (row from PR #524's security review nit, follow-up of B297): "a resend within 1
  minute of the last one sends no new push to the same tech"
- product-spec, Security, "Dev security": per-user rate limits
- B297 spec `2026-12-20-2033-resend-pick-techs`: a listed tech with an open offer gets a new
  `sent_at`, so `messaging.notify_offers` pushes again; its Out of scope left "any limit on how
  often a tech can be pushed again" for later
- B115 hand-back spec: one offer notification per sending (`notify_offers` skips a tech when a
  `job_offer` row exists at or after the open offer's `sent_at`)
- SQL: `dispatch.send_offers` latest in `20261220203300_resend_picked_offers.sql`
