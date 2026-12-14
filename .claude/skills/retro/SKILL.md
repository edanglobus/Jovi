---

name: retro
description: Use at the end of every task, before the PR. Turns what you learned into better context - learnings, standards, docs, hooks.
---

# Retro: leave the repo smarter

Answer each question. Make the change in this same branch.

1. **Surprise?** Something cost time or broke an assumption -> add one line at the top of the Log
   in `agent-os/learnings.md` (`- YYYY-MM-DD [area] what happened -> what to do`). In an
   autopilot item PR, put the line under `## Learnings` in the PR body instead (the run moves it)
2. **Seen before?** The same learning is already there -> turn it into a standard
   (`/agent-os:discover-standards` or edit the file), add it to `agent-os/standards/index.yml`,
   delete the learning
3. **Wrong doc?** Any AGENTS.md, standard, product doc or skill said something untrue -> fix it
4. **Machine-checkable?** A mistake a tool could catch -> propose a Biome rule, a
   `.dependency-cruiser.cjs` rule, or a hook in `.claude/hooks/`, and say so in the PR
5. **New word?** A new domain term -> add it to `agent-os/product/glossary.md`
6. **Hard-to-undo choice?** -> write an ADR in `agent-os/decisions/`
7. **Repeated steps?** You did the same procedure twice -> propose a new skill

Keep every file short. Delete what is no longer true. List what you changed in the PR under
"Context updates".

Standards: @agent-os/standards/agents/context-upkeep.md
