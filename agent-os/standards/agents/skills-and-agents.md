# Skills and Subagents

- Skills (`.claude/skills/<name>/SKILL.md`) are repeatable procedures. Subagents
  (`.claude/agents/<name>.md`) are focused helpers with their own context, for review or research
- Make a skill when the same steps happened twice. Make a subagent when a job needs a clean context
  or a narrow tool set (a reviewer should not edit)
- Frontmatter `description` says **when** to use it, in one line. That line decides if it runs
- Body: short numbered steps, links to standards with `@agent-os/standards/...`, not copies
- Keep each under 100 lines. One job per skill
- Every subagent sets `model:`. `opus` when it writes production code or guards security,
  `sonnet` for review and tests, `haiku` only to run commands and summarize (ADR 0017)
- Borrowing from outside repos: take one piece, rewrite it to our standards, credit the source and
  licence in the file. Never install a whole agent pack.
  Text kept close to its source goes in the skill's `reference/`, with `LICENSE` and `SOURCE.md` (version,
  what we cut and why); our own `SKILL.md` says that our rules win
- Do not edit `.claude/commands/agent-os/` (upstream). Extend with skills
- When you change a skill or agent, say why in the PR
