# References

- Push port and fake: `apps/api/src/integrations/push`, spec `2026-12-14-0900-notifications`
- HTTP adapter with fake `fetch` to copy: `apps/api/src/integrations/email/resend.ts`
- Callers of the port: `apps/api/src/modules/messaging/application/send.ts` (`pushAll`, `pushSaved`)
- No-business tables and definer-only access: `audit.login_events` (B229), `identity.user_logins` (B132)
- Expo push API: `POST https://exp.host/--/api/v2/push/send` (array of messages, tickets back
  in the same order; `DeviceNotRegistered` in `details.error`)
