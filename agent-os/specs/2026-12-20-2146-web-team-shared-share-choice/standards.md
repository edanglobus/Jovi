# Standards for this spec

- `global/encapsulation`: team takes the share choice through the `features/ui` door only
- `global/reuse`: one copy; shared code moves down, never sideways (no import from team in jobs
  or the other way)
- `web/app`: pure logic in plain `.ts`, tested in node; no behaviour change in the drawer
- `testing/tdd`: the no-copy test fails first; existing tests keep their names and expectations
