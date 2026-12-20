# References

- Edan's answer on #397 (2026-12-20): "Resend should let the owner pick which techs get it, and
  the picked techs get the push again (also those who already hold an open offer)." Backlog B297
- Design: `design/web/new-job-edit-money-fixes-erase-and-setup-web/jobs-resend-pick-techs.png`
  (Figma `223:12143`, approved 2026-12-20): "Owner picks who gets it. Only picked techs get a
  push. Busy techs can still be picked."
- product-spec F2: owner picks one tech, several, or all; push shows job type and area
- B255 spec `2026-12-18-1932-web-job-drawer-extras` (banner, Resend with no `techIds`,
  `openOffers`, Choose a tech); B263 shared assign helpers in `features/ui/assign.ts`
- B115 hand-back spec `2026-12-15-1025-hand-back`: "one offer notification per sending";
  `messaging.notify_offers` (`20261219030000_offer_push_words.sql`) skips a tech only when a
  `job_offer` row exists at or after the open offer's `sent_at`
- SQL: `dispatch.send_offers` (`20261215102500_hand_back.sql`), `jobs.free_techs`
  (`20261219190000_per_job_length.sql`), `messaging.alert_unanswered_offers` (newest `sent_at`)
