# Acceptance: a notice says which job it is about

- [x] Given a job taken or handed back, when the owner's notice is read, then it has the job's type, town, planned time, urgent and the first name of the tech who did it, also after the job moved to another tech
- [x] Given a tech's own notice, when it is read, then it names no tech
- [x] Given a tech who may not see the job now, or a notice about no job, then its job facts are null
- [x] Given any notice, then its facts never hold the customer, the street or an amount
- [x] Given another person's notice, when its facts are asked, then nothing is answered
- [x] Given a saved notice about a job, when its push goes out, then its text is the usual title and one line of facts, with the time in the business's time zone
- [x] Given facts that can't be read, when the push goes out, then it has its title alone and the failure is reported
- [x] Given an API from before this, when the page is read, then `job` is left out and the apps still work
