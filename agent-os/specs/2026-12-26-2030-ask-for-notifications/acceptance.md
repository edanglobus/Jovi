# Acceptance: ask for notifications after joining (B790)

## When Today asks

- [x] Given a person in a business whose phone was never asked, when Today opens, then "Don't miss a job" opens, and the phone itself is not asked yet
- [x] Given a person in no business, then nothing opens; when they are in one, then it opens
- [x] Given a person asked to join a team, then nothing opens over the join sheet; when it closes, then it opens
- [x] Given a phone that said yes or no before, or that can't tell, then nothing opens
- [x] Given another page opens while the note is saved, then nothing opens; when Today is back, then it opens
- [x] Given a person in a business that sends them nothing, then nothing opens
- [x] Given an Android phone that says "denied" but can still be asked, then it counts as never asked; given one that can't, or an iPhone, then as no
- [x] Given Today is not in front, then nothing opens; when it comes to the front, then it opens
- [x] Given Today leaves the front before the phone has answered, then nothing opens; when it is back, then it opens

## Only once

- [x] Given it was shown and not answered, or "Not now", when Today opens again, also after a restart, then nothing opens
- [x] Given the person said yes, when they have a new phone that was never asked, then it opens there
- [x] Given the page was answered from Me, also with a no that Android would ask again after, then Today does not open it
- [x] Given an Android phone that said yes, when its notifications are turned off later, then nothing opens
- [x] Given another person signs in on the phone, then they are asked too
- [x] Given the phone's storage can't be read or written, then nothing opens and Today works

## The page

- [x] Given a tech, then the page has the words it had
- [x] Given someone who sends jobs, then it says what they hear about, and nothing about the first tech to accept
- [x] Given the page, then its title has room for the phone's clock

## Out of scope

- The web, and asking again after a "Not now" (Me > Notifications keeps its row)
