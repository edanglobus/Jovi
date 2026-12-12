# Reference docs

English copies of the project documents, so agents have full context inside the repo. The
originals (mostly Hebrew) stay where they are and **win** if anything differs: fix the copy in the
same PR and note the date.

| File                | What                                                      | Source                                              | As of      |
| ------------------- | --------------------------------------------------------- | --------------------------------------------------- | ---------- |
| `product-spec.md`   | Jovi Lite spec: versions, features F1-F18, data, security | https://claude.ai/artifact/FMVYZHByWXbLzJ483TDCV3   | 2026-12-12 |
| `v0-acceptance.md`  | V0 acceptance criteria, ready to turn into tests          | same spec, section 9.5                              | 2026-12-12 |
| `infrastructure.md` | DevOps plan: stages, costs, cloud, data model, backups    | https://claude.ai/artifact/3sgovsHFdHLTUHU7fRHEgm   | 2026-12-11 |
| `business-model.md` | Pricing, paywall, store rules, market (proposal)          | https://claude.ai/artifact/M9YmsPSLMKdgPskjmcutGJ   | 2026-12-11 |
| `design.md`         | Figma summary: direction, tokens, IA, pages, components   | https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk | 2026-12-12 |

The first full spec ("Specify Jovi product and versions",
https://claude.ai/artifact/AfLZSASfFgEFBoeTv6sQh9) is superseded by Jovi Lite. Read it only for
background on later ideas such as job transfer between businesses.

How to use: start from `../mission.md` and `../roadmap.md`; open the feature's section here when
writing its spec in `agent-os/specs/`. Copy acceptance lines from `v0-acceptance.md`.

## Open conflicts (waiting for Edan)

Do not guess: if your work touches one of these, ask the person.

1. **Design**: spec 6.5 says Inter or SF and a cream or warm gray background; Figma v3 uses Geist,
   `#F2F2F4` and accent `#2F5BEA`. Assumed: Figma wins.
2. **Plans**: spec F13 has Solo / Team (up to 5 techs) / Pro (unlimited, partner and dispatcher
   roles); the business model has Solo $29 / Team $29 + $15 per tech / Pro $49 + $15 with job
   transfer. Assumed: prices stay in Stripe config, no plan names in code yet.
3. **WhatsApp at 60 seconds**: spec F2 and the section 8 queue still describe the WhatsApp
   fallback, while the integration rule moves WhatsApp to V1. Assumed: V1.
4. **Repo visibility**: the DevOps plan says a private repo; `edanglobus/jovi` is public.
5. **Modules**: spec 8.5 lists 7 modules, but F12-F16 and Trade Packs add Import, Billing,
   Inventory, Documents and Trade Packs. Assumed: they become modules when their feature starts.
