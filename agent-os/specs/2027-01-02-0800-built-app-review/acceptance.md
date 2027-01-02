# Acceptance: before and after review of the built app

New look only. The old look stays as it is until it goes (B920), but for small things both share: Compare's first
month, the range of a job type, the Invoice page with no invoice and the height of two Insights cards.

## B1013 Giving a job, phone (61)

- [x] Given a job nobody has, then the sheet's title is "Who takes Kevin Brooks?" ("Who takes this job?" with no name), the line under it has the work, the street, the time and the length, and an X closes it
- [x] Given two or more people, then the first who is free is green and says "Free first", until their next job when they have one
- [x] Given the person is a tech too, then their row is "I'll take it", last, with Take
- [x] Given any row, then its button is light blue "Give", in the sheet and on the job's page
- [x] Given one tech who can get an offer, then the note says "With an offer, Carlos can say no."
- [x] Given a job someone holds, then the sheet still says Change the tech and Move

## B1014 Offer page, phone (62)

- [x] Given an open offer, then the page says "Can you take this?", who it is from, job, time, area, price told and what the tech keeps, with "I can't" and "Take it"
- [x] Given no price or no area, then that row is not there
- [x] Given another job at that time, then the page says so; else "It fits your day."
- [x] Given no street, phone or customer in the offer, then the page says they come after Take it

## B1015 First steps, phone (60)

- [x] Given a day with a job, then First steps is one line with how many are done and what is next, and Open goes there
- [x] Given the first day, then the whole list shows as before

## B1016 Notifications, web and phone (63)

- [x] Given a new job or an offer, then the title names the work, the line under it says only when the job is
- [x] Given a job with no time, then the line says "As soon as you can"
- [x] Given a notification of today, then when it came stands at the end of the row; an older one is under its day

## B1017 An owner who works alone: Jobs and Calendar (64)

- [x] Given a job nobody has, then its button says "Take it" and no "no tech yet" shows
- [x] Given Calendar, then it says "Not taken" in place of "No tech", web and phone
- [x] Given a team, then nothing changes
- [x] Given the person takes a job while they have another, then it says "You're busy then" and "Take it anyway", never their own name; who works alone gets "Not now" in place of "Pick another tech" on the web
- [x] Given who works alone, then the sheet has no words about offers and techs, and a free day says "You have no jobs."

## B1018 An owner who works alone: Money, web and phone (65, 66)

- [x] Given nobody to settle with, then the first tab is "Now", the blue bar has no settle-up day, and the numbers are Paid today, Not paid and This month
- [x] Given paid jobs, then "Paid lately" lists the last five of the newest 20 done jobs with the work, how they paid, the day and the amount
- [x] Given what customers owe or paid is not read, then nothing says "Everyone has paid" or that there is nothing; a failed read has Try again
- [x] Given a tech, or a tech who left with an open balance, then Money is as before

## B1019 First day and History, web (67, 68)

- [x] Given Get started is open, then the "Ready for the next call" card is as tall as its content
- [x] Given History with no year in the address, then All time is pressed, and the export has every year

## B1020 Small fixes

- [x] "Nice work" is light blue, web and phone
- [x] Compare months starts with last month
- [x] Insights cards of returning customers are as tall as they need
- [x] Phone light buttons are all light blue or gray, none white with an outline
- [x] Phone loading pages show gray shapes; job types say "$95 to $180"
- [x] Web Invoice with no invoice looks as Estimate with no estimate
