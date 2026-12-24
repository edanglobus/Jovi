# Acceptance: UI shift to design v4

Each backlog row (B337-B355) writes its own detailed acceptance in its own spec folder from the
lines here. These are the gates every row must keep.

## Gates for the whole move

- [ ] Given a performance baseline from B337, when B355 re-runs it, then the web JS bundle is not
      bigger by more than 10%, web LCP and phone cold start are not slower by more than 10%, and
      the job list scrolls at 60 fps on the test phone
- [ ] Given any file in `apps/web` or `apps/mobile`, when lint runs, then it imports no vendor UI
      package (shadcn, Base UI, Radix, RNR, Uniwind, Lucide, TanStack Table) and no primitive
      token; only `@jovi/ui`, `@jovi/ui/web` and semantic tokens
- [ ] Given the same component on web and phone (Button, Badge, Input, Checkbox, Avatar,
      Segmented, Icon), when their props are compared, then the names, variants and sizes match
      the Figma component sets on page "08 New look · v4"
- [ ] Given a moved screen, when its PR opens, then it shows a before and after screenshot next
      to the Figma frame, and the screen keeps every state it had (loading, empty, error, offline)
- [ ] Given text in a moved screen, when checked, then contrast meets WCAG AA and tap targets are
      at least 44 pt on the phone and 24 px on the web
- [ ] Given the Inter font, when the web loads, then it is self-hosted with
      `font-display: swap` and not downloaded on Apple devices (B365); when the Android app starts, then
      the font is embedded at build time
- [ ] Given business logic, when a screen moves, then no rule moves into the app (the API decides)

## Spike gate (B337)

- [ ] Given Expo SDK 58 / RN 0.88, when the free Uniwind and one shared `theme.css` are tried in
      a branch, then the spike report says pass or fail with the reason; on fail, B349-B354 use
      the `tokens.ts` + `StyleSheet` fallback and no row is blocked
