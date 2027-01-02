# Tasks: send a job by link

Status: approved
Spec approved by: Edan, on 2026-12-25

1. **B662** Split accept, status, hand back, close and who sees the customer into core and door, no change in the app. db-reviewer
2. **B652** Outside techs: a person with no login (ADR 0024), list, edit, remove. db-migration skill, security review (details: `b652.md`)
3. **B653** Links API: send, list, new link, stop (after 1, 2). db-migration skill, security review (details: `b653.md`)
4. **B654** The page: offer, digits, accept, no, the four ended states (after 3). Security review (details: `b654.md`)
5. **B655** The page: details, statuses, give back (after 4) (details: `b655.md`)
6. **B656** The page: close, check, done, corrected amounts (after 5) (details: `b656.md`). Done, PR 1021
7. **B657** Phone: Send by link, waiting, who has it, Money and Team rows (after 6)
8. **B658** Web: the same in the job panel and Team (after 6)
9. **B659** Fixed amount in the split, on the send form and the page (after 6). Until then the form has only a percent
10. **B660** Ask for an invite, and jobs and balance move on joining (after 6)
11. **B661** A business passes the job to its own tech with a commission. Its own spec, later
12. **B663** Open link, API and page (after 5). Security review (details: `b663.md`). Done: the link, its page and a list of who asked. **B849** then changes it to the first yes wins (Edan, 2027-01-02, details: `b849.md`)
13. **B664** Open link, phone and web: the WhatsApp button beside Create in New job, and Send by link on a job (after 7, 8, 12 and Edan's yes to the New job pictures)
14. **B665** Agree later, API and page: close with no split, set pay, Insights note (after 6). db-reviewer
15. **B666** Agree later, phone and web: the choice, Pay to set, the Set pay panel (after 7, 8, 14 and B670)
16. **B667** An SMS code to the phone instead of the 4 digits. With SMS in V1
17. **B668** The door: preview and its picture, the invitations, `/send-jobs`, sign-up source (after 6). Ship with the page, before the pilot sends links

Nothing shows in the apps before 1 to 6 are done: a sent link must be able to finish.
