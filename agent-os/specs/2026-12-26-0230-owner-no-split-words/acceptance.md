# Acceptance: screens say an owner has no split (B690)

Olive is an owner who takes jobs; Dani is a tech. The rule is B641's (`2026-12-25-2300-owner-no-split`).

## Web: the job's tech share

- [x] Given an open job Olive has, when its panel shows, then Tech share reads "No split, the owner does it" with no
      percent and no Change, also when a percent is saved on the job
- [x] Given that job is given to Dani, when the panel reads again, then his percent and Change are back
- [x] Given Change is open and the job goes to Olive, when the panel reads again, then the change card and Save share are gone
- [x] Given a job of a tech at 0%, then it reads "0%" with Change; given a job with no tech, then as today
- [x] Given the preview says 0% and the team is still being read, then no percent shows; given that read fails, then
      "0%" and Change show as today
- [x] Given a percent above 0, then the team is not asked

## Web: Team

- [x] Given Olive's row, in the table and as a card, then Share reads "No split", also while she is turned off or has a
      set percent; a tech's row stays as it is

## Web: Settings, Tech share

- [x] Given the row is open, then it says "When an owner does the job, there is no split.", also when the team can't be read
- [x] Given every active tech has a set share and an owner takes jobs on the default, then it says the default counts
      for new invites only, never "jobs the owner does"

## Web: Insights of one tech

- [x] Given Olive at 35%, then the line reads "No split (owner), only jobs for Bright Home", or "No split (owner)" with no
      business name; given Dani, then "35% share, only jobs for Bright Home" as today
- [x] Given the team is still being read or that read failed, then no percent and no "No split" shows, only the business

## Phone: Insights of one tech

- [x] Given Olive at 35%, then the line reads "December, no split (owner)"; given Dani, then "December, 35% share"
- [x] Given the team is still being read or that read failed, then only the month shows

## Permissions

- [x] Given Insights without `team.manage`, then the team is not asked and the percent shows as today (web and phone)
- [x] Given the job panel without `team.manage`, then there is no tech share and the team is not asked
- [x] Given Olive owns business A and is a tech in B, when B's screens show her, then her percent shows as any tech's

## Out of scope

- **Web, New job** (`new-job`, `components/MorePart.tsx`): "Tech share 35% (business default)" still shows when the
  owner is picked. Needs its own row
- **Phone, the owner's job page and its Tech share sheet** (`owner-job`): the row and the sheet show and set a percent for
  an owner's job. PR #955 holds the folder. They need this spec's job lines
- **Phone, Business settings** (`business-settings`): "jobs the owner does" in the Tech share text, and an owner's percent
  in the job type sheet's list of techs. Not in this item's folders. After it, `ownerFollows` of `shareFacts` can go
- **Phone, Past job** (`past-job`, #955): an owner's job still reads "Olive's share (0%)" and "$0". Closed jobs are a
  record, so nothing there is wrong, only wordy
- **Help, "How is the money split worked out?"** (web and phone): it doesn't name the owner's case. Both apps say the same
  words, so they change together
- **Phone, Team**: its list has no owner, so no percent of one shows and no tap opens their page
- **Phone, My week and My month**: people who see the whole business don't have these pages
- Any change to the API, the split, saved percents or closed jobs
