# Tasks: the Servlex look

Status: approved, building stage 1
Look approved by: Edan on 2026-12-28 ("Yes, plan the build"), and the finished designs the same day at 14:59 UTC
Spec approved by: Edan on 2026-12-28 ("Yes, and the designs are finished": save them and build Today and the job page, behind a setting that is off)
Second batch of designs (small questions, forms, picking, tooltips, swiping with its hint, My jobs) approved by: Edan on 2026-12-28 at 19:11 UTC ("Yes, I want that you will save them"). More designs come as their own batch

Each row is one PR into `pre-develop`, with its tests first. The rows are in `agent-os/product/backlog.md`.

- [x] 1. Pictures, rules, this spec, ADR 0028 and the rows
- [ ] 2. **Stage 1, the day**: B893 to B906, B924, B925. The switch, colors and parts, then Today, the job page and closing a job, phone and web. Ends with B906 on a
      real iPhone, and the pilot gets `choice`
- [ ] 3. **Stage 2, jobs**: B907 to B911. New job with smart fields, Jobs, Calendar, Find
- [ ] 4. **Stage 3, the rest**: B912 to B919 and B926 to B931. Money, customers, team, insights, Me, log in, customer pages, empty and error pages
- [ ] 5. **Stage 4, finish**: B920. On for everyone, old pages deleted
- [ ] 6. **Stage 5, waits**: new sections. No rows until Edan answers the card about them

The API rows (B897, B898, B901) and the parts (B894 to B896) do not touch today's pages, so they can be built while the pilot gets fixes.
