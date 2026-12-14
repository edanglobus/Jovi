# Acceptance: RTL lint flags corner radius keys (B77)

Source: PR 73 AI review (backlog B77) and `standards/global/constants-and-text.md` (styles say
start/end, never left/right). React Native has start/end corner keys
(`borderTopStartRadius`, `borderBottomEndRadius`, ...), so left/right corner keys break a Hebrew
layout like `marginLeft` does. Lines become `node:test` cases in `scripts/rtl-lint.test.mjs`.

## Rule

- [x] Given `borderTopLeftRadius`, `borderTopRightRadius`, `borderBottomLeftRadius` or `borderBottomRightRadius` in `apps/mobile` or `packages/ui`, when lint runs, then each is flagged with "use start and end"
- [x] Given `borderTopStartRadius`, `borderTopEndRadius`, `borderBottomStartRadius`, `borderBottomEndRadius`, `borderTopWidth` or `borderRadius`, when lint runs, then nothing is flagged
- [x] Given the corner keys in `apps/api`, when lint runs, then they are not flagged (rule is only on for app and UI code)

## Permissions

- No route, data or permission change (lint only)

## Out of scope

- Other left/right style keys not in React Native (none known)
