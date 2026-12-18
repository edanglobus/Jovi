# References for B100

- Design (wins): `design/web/01-dashboard-owner-and-dispatcher/` (Figma `130:2894`): Default, Empty, Loading, Error, Offline, Long content
- Earlier draft (card names only): `design/web/dashboard/dashboard-dashboard-default.png` (Figma `70:1553`)
- Board route: `packages/shared/src/contract/jobs.ts` `getBoard`, spec `agent-os/specs/2026-12-14-1720-owner-board`
- Balances route: `packages/shared/src/contract/ledger.ts` `listBalances`, spec `agent-os/specs/2026-12-14-0600-ledger-balance`
- Phone board logic to mirror (not import): `apps/mobile/src/features/board/board.ts`
- Web shell and components: `agent-os/specs/2026-12-14-2230-web-layout`, `apps/web/src/features/ui/index.ts`
