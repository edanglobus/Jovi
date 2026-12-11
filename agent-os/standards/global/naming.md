# Naming

- Simple English words. `closeJob`, not `finalizeServiceEngagement`
- Use the glossary (`agent-os/product/glossary.md`). One word per idea, everywhere
- Functions are verbs: `createJob`, `sendOffer`. Booleans read as yes/no: `isActive`, `hasParts`
- Money fields end in `Cents`. Times end in `At` and are UTC ISO strings: `closedAt`
- Files: kebab-case (`job-status.ts`). React components: PascalCase (`JobCard.tsx`)
- UI components use the exact Figma library name: `StatusBadge`, `BottomSheet`, `StatTile`
- No abbreviations except `id`, `url`, `sms`, `api`. `technician` may be `tech` in UI text only
- DB: snake_case tables and columns, plural tables (`job_offers`)
