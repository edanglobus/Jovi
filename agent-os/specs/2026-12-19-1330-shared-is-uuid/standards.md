# Standards for B292

- `global/reuse.md`: shared code moves down a level; one `isUuid` in `@jovi/shared`, not four copies
- `global/encapsulation.md`: web imports `isUuid` from the `@jovi/shared` door only
- `global/naming.md`: `isUuid` next to `isUuidV7`, simple words
- `testing/*`: Given/When/Then names, one test per acceptance line, behaviour tests stay green
