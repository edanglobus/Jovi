# Standards for this spec

- `api/http-contract.md`: contract first, `pnpm contract`; installed apps must still read every answer
- `security/input-and-data.md`: check input at the door
- `global/reuse.md`: `cleanLine` in `contract/text-inputs.ts`, `oneLine` in `control-characters.ts`
- `mobile/features.md`, `web/app.md`: thin screens, logic in plain files
- `testing/tdd.md`: Given/When/Then names
- Learning #847, #883: when an input rule gets stricter, clean saved entries and saved answers an app sends again
- Learning #883: in `apps/api/src` and `packages/shared/src/contract` add to the test file that is there
- Learning #904: test a shared form rule against the route's contract over a table of odd values
