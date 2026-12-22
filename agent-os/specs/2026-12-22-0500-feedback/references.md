# References for B327

- Backlog row B327 (`agent-os/product/backlog.md`); screens that use it: B328
- `agent-os/product/roadmap.md` V0 "Release basics (Edan 2026-12-22)": help and feedback
- `design/v4/v0-release/README.md`: `phone-help`, `web-help` (Send feedback, app version)
- Email port: `apps/api/src/integrations/email`, spec `2026-12-14-2200-email-port`, ADR 0020
- After-commit send through the outbox: `modules/messaging/application/on-the-way.ts` (B128),
  spec `2026-12-15-0450-event-outbox`
- Rate limits: `apps/api/src/platform/rate-limit.ts`, spec `2026-12-15-1948-shared-rate-limits`
- Config: `apps/api/src/platform/config.ts`, spec `2026-12-13-2330-env-config`
- `signed_in` plus `assertMember`: notification settings (`contract/messaging.ts`, B21)
