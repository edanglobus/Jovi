# Standards for this spec

- `standards/testing/tdd.md`, `standards/mobile/features.md`, `standards/security/input-and-data.md`
- `standards/global/encapsulation.md` (features reach the files only through the shell's door), `reuse.md`
  (`onPersonLeaves`, `onSignOut`, `onAccountWipe`; the index idea of `my-schedule/saved-reads.ts`)
- `standards/global/errors.md`, `logging.md` (error name only: no file name, uri or link)
- `apps/mobile/AGENTS.md`: a plain `.ts` file loads no screen and no native module in vitest
