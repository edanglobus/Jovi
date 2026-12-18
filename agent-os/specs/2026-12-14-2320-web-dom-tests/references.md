# References for B120

- B99 spec: `agent-os/specs/2026-12-14-2230-web-layout/shape.md` (item 5, Drawer focus line),
  `acceptance.md` (Tab wrap line)
- Code: `apps/web/src/features/ui/Drawer.tsx` (focus `useEffect`), `drawer.ts` (`FOCUSABLE`,
  `drawerKeyDown`), `components.test.tsx` (node Drawer tests), `apps/web/vitest.config.ts`
- `scripts/check-structure.mjs` (test-to-source pairing)
- vitest 5.1.2 peer list in `pnpm-lock.yaml` (`happy-dom`, `jsdom` optional)
