# Shape: invite a tech by text, WhatsApp or email

Asked by Edan on 2026-12-22: "invite the first tech use SMS can we support couple of ways Email
SMS, whatsup in the future? and make sure we have a section to invite tech from the app".
Screens approved by
Edan the same day. Pictures: `design/v4/invite-tech/`, Figma page 08, section 392:6360.

## What changes

- **Three ways, one form** (setup, web Team, phone Team): Name, Send it by (Text, WhatsApp,
  Email), one field that follows the choice (mobile phone or email), Tech share, one button
- **Email** is sent by the API in the business's name. **Text and WhatsApp** open the owner's own
  app with the message ready (`sms:`, `https://wa.me/<digits>?text=`); the owner presses send. No
  provider, no 10DLC (ADR 0020 point 7, which now names the email too). Automatic sending is V1 (B119)
- **https link**: `<web address>/join#t=<token>`, not `jovi://`. Chat and mail apps may not make a
  custom scheme tappable. The page names the business and opens the app with `jovi://join#t=`
- **Phone Team screen** under Me: waiting invites, then techs. It takes the place of the
  "Invite a tech" row

## API and database

- `identity.invites`: `phone` may be null, new `email` (lower case) and `channel`
  (`text`, `whatsapp`, `email`). A check: phone or email is there, and email when channel is
  `email`. One open invite per phone and per email in a business: a new one replaces the old.
  `email` is personal in `audit.columns`; every erase and restore function that clears the
  invite's phone clears its email too
- `POST /v1/invites` takes `channel` and `phone` or `email`. The answer adds `link` and, for email,
  `emailSent`. Without `channel` it works as today, so installed apps keep working
- `POST /v1/invites/{inviteId}/resend` may take `channel` with its `phone` or `email`. Every
  resend makes a new token, and the old link stops. Without `channel` (an installed app) the
  contact stays and nothing is sent, so an email goes out only when the call says so
- An invite has one contact: a phone or an email, never both. A resend by the other way leaves the
  old contact behind (it may be the typo)
- `POST /auth/invites/preview` adds `expiresAt`, for the join page
- `GET /v1/invites` adds `email` and `channel`
- The link's address is config (the public web address), never hardcoded. The API builds it, so
  web and phone can't differ. `inviteTokenFrom` reads both link forms

## Security

- Join proof does not change: the one-time token, 7 days, first account that uses it (B130
  choice 1). The invited email is where we send, not a proof
- The email goes out in the request, because the raw token is never stored (no outbox row, no
  log). If sending fails the invite stays, `emailSent` is false, and the app offers another way
- Limits, so a business can't use us to spam: 20 invite emails per business per day and 3 per
  address per day, over all businesses; only invites that are saved count, and the total cap is
  B467. Fixed words only; names are escaped and can't turn into a link
- "Already a member" on email shows only that business's own members
- No inviter name and no percent in the message, email or page (#539)
- The join page sends the token in a request body only, has `Referrer-Policy: no-referrer`,
  `noindex` and no third-party scripts

## Small choices (Claude's, easy to change)

- We say "Waiting to join", never "Sent", for text and WhatsApp: we can't know the owner pressed send
- "Copy link or use another app" keeps the share sheet
- While the ready screen is open, text, WhatsApp and copy reuse the same link; email makes a new one
- Store buttons show only when their address is set in config

## Out of scope

Automatic SMS or WhatsApp (V1), import from contacts, QR code, joining in the browser (B430),
Contractor or Employee (B429), the setup step around the form (onboarding redesign).
