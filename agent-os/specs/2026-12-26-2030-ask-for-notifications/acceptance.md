# Acceptance: ask for notifications after joining (B790)

## When Today asks

- [ ] Given a person in a business whose phone was never asked, when Today opens, then "Don't miss a job" opens, and the phone itself is not asked yet
- [ ] Given a person in no business, then nothing opens; when they are in one, then it opens
- [ ] Given a person asked to join a team, then nothing opens over the join sheet; when it closes, then it opens
- [ ] Given a phone that said yes or no before, or that can't tell, then nothing opens
- [ ] Given Today is not in front, then nothing opens; when it comes to the front, then it opens

## Only once

- [ ] Given it was shown and not answered, or "Not now", when Today opens again, also after a restart, then nothing opens
- [ ] Given "Turn on notifications" was pressed, when the same person has a new phone that was never asked, then it opens there
- [ ] Given another person signs in on the phone, then they are asked too
- [ ] Given the phone's storage can't be read or written, then nothing opens and Today works

## The page

- [ ] Given a tech, then the page has the words it had
- [ ] Given someone who sends jobs, then it says what they hear about, and nothing about the first tech to accept
- [ ] Given the page, then its title has room for the phone's clock

## Out of scope

- The web, and asking again after a "Not now" (Me > Notifications keeps its row)
