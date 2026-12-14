# Business model (English copy)

Source: Hebrew Claude Doc (https://claude.ai/artifact/M9YmsPSLMKdgPskjmcutGJ), 2026-12-11.
Status: **proposal, not yet confirmed by Edan.** Code must not hard-code prices: plans and prices
live in Stripe config (spec F13).

## Pricing

| Plan            | Price                             | For                                  |
| --------------- | --------------------------------- | ------------------------------------ |
| Solo            | $29 / month                       | owner only                           |
| Team            | $29 + $15 per active tech / month | owner with techs                     |
| Pro (from V1.0) | $49 + $15 per active tech / month | adds job transfer between businesses |

- Active tech = a tech with at least one job that month. Techs never pay.
- Annual = 2 months free. 500 SMS a month included, then $0.02 each (from V1;
  V0 customer messages are email, free at pilot volume, ADR 0020).
- The pilot business is free.

## Paywall

- App is free; 14-day trial, no card. Payment only on the web via Stripe.
- After the trial without payment: read-only. The owner sees all data; techs see their own history
  and balance for that business; no new jobs. Failed payment: 7 grace days.
- Data kept 12 months after the account stops paying.
- A tech who works for several owners is blocked only for the owner who did not pay.

## App store rules (checked 2026-12-11)

- Apple US storefront allows buttons and links to web purchase (3.1.1(a)). Outside the US no links:
  the Israel version shows no price and no link.
- Google Play US: external links program; its fee is not assessed yet.
- Risk: rejection under 3.1.1 for web-only SaaS; fallback is in-app purchase at a higher price.

## Market and numbers

- Competitors (Dec 2026): Jobber Connect Team (5 users) $149 annual / $199 monthly; Housecall Pro
  Essentials $149 / $189; Workiz Standard $275 (5 users).
- About 29,300 US locksmith businesses (IBISWorld 2025).
- Variable cost about $8.5 per Team account (Stripe + SMS), about 89% margin.
- Base projection: 50 accounts at 12 months, 150 at 24 months, ARPA $60.
- Later revenue: +0.5% card processing through Stripe Connect (V2), $2 per completed job
  transferred between businesses (Pro).
