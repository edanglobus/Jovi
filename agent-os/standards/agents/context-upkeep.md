# Context Upkeep

The repo teaches the next agent. Leave it smarter than you found it.

- Hit a surprise (a tool quirk, a wrong doc, a rule nobody wrote down)? Add one line to
  `agent-os/learnings.md` in the same PR
- Same learning seen twice? Promote it to a standard and delete it from learnings
- A doc or standard is wrong? Fix it in the same PR. Wrong docs are bugs
- Repeated mistake that a machine can catch? Propose a lint rule, boundary rule or hook
- Big choice that is hard to undo? Write an ADR in `agent-os/decisions/`
- Keep every file short. Delete what is no longer true
- Run the `retro` skill at the end of each task
