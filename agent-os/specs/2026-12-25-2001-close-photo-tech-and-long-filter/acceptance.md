# Acceptance: the close photo sends whose job it was, a long tech name still saves a filter (B648, B649)

Each line becomes one test with the same words. Olive owns the business, Dani and Mike are techs.

## Web: the photo of a close (B648)

- [ ] Given a close form opened on Dani's job with a photo, when the job is closed, then the photo's start and `closeJob` both have Dani's id as `techId`
- [ ] Given Olive's own job, when she closes it with a photo, then the photo's start has her id as `techId`
- [ ] Given the web still shows Dani, when the photo's start answers 409 `job_tech_changed`, then nothing is uploaded, `closeJob` is not sent and the job is read again
- [ ] Given that answer, when the job reads as Mike's, then the form says the job changed and "Mike has this job now.", what was typed stays, the button is off and it does not say the photo failed
- [ ] Given that answer after the panel closed, then the page's banner names the job and says it changed
- [ ] Given that answer, when the form is opened again for Mike and sent, then the same photo starts with Mike's id and the job closes
- [ ] Given a photo that had landed (`attachment_id_taken`), when `closeJob` answers 409 `job_tech_changed`, then the form says the job changed and the photo is not sent again

## Phone: the name of a saved filter (B649)

- [ ] Given a tech with a name of 80 characters and one pick of every other group, when the filters are saved, then the name sent has at most 60 characters, the contract accepts it, and it ends with the other picks in full
- [ ] Given the same tech and no other pick, when the filters are saved, then the name is the start of the tech's name and "…", 60 characters at most
- [ ] Given a name of exactly 60 characters, when it is saved, then it is not cut; given 61, then it is
- [ ] Given a long name with an emoji or a space where it is cut, when it is saved, then no half emoji is sent and no space stands before the "…"
- [ ] Given a long name, when the toggle shows, then its label has the same name that is sent, from the filter sheet and from Saved sets
- [ ] Given a set saved with a cut name, when the same picks are made again, then the toggle reads as saved
- [ ] Given the longest name the phone allows, when `saveFilters` is parsed, then it passes, and one more character fails

## Permissions

No rule changes. These existing tests stay green:

- [ ] Given a tech without `job.view_all` and another tech's job, when they start a photo with any `techId`, then 404
- [ ] Given a job of another business, when a photo is started with a `techId`, then 404
- [ ] Given a caller who is not in the business, when they save filters, then 404

## Out of scope

- Requiring `techId` (waits on the minimum app version, B498)
- Typing or changing a set's name, a longer limit, and two techs whose sets get the same name
- Odd characters in the contract's `name` (B595, #909)
