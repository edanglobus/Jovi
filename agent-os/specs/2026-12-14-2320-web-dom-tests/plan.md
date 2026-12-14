# Plan: Web DOM tests (B120)

B99 left a gap: the Drawer moves focus into itself on open and back to the opener on close
(`Drawer.tsx`, `useEffect`), but web tests run in node with `renderToString`, so no test sees
focus move. B120 adds a browser-like test env for `apps/web`, opt-in per file, and the Drawer
focus tests. No product code changes unless a test shows a bug.

1. Save spec documentation
2. Red: `Drawer.dom.test.tsx`, env checks, structure script test
3. Green: `happy-dom` dev dependency, vitest projects (node + dom), structure script accepts
   `*.dom.test.tsx`
4. Docs: `standards/web/app.md`, `apps/web/AGENTS.md`, `testing/test-types.md`
5. `pnpm verify`, PR
