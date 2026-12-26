# Acceptance: what each job type asks

Each line becomes one test with the same words.

## New job (B750)

- [x] Given a picked type, then all its questions show under Job type, then the description, and none in the open part (phone, web)
- [x] Given an optional question, then its label says "(optional)"; given a required one, then it does not (phone, web)
- [x] Given optional questions left empty, when the job is sent, then it is made without them (web)
- [x] Given a required question left empty, when the main button is pressed, then "Required" shows and nothing is sent (web, as before)
- [x] Given a problem on the description, then it shows beside it and the open part stays closed (web)
- [x] Given the locksmith pack, when a job type is picked, then no question but Other's stops the job from being made
- [x] Given a business made before, when the migration has run, then its vehicle and lock questions are optional, and Other's is still required (pgTAP)

## The owner's questions: API (B751)

- [x] Given a job type, when its questions are changed, then the answer has them in the order sent, a saved one with its key and a new one with a key made from its words
- [x] Given two new questions whose words make the same key, then the second key gets `_2`
- [x] Given a key the job type doesn't have, when it is sent, then it is refused with `validation_failed` at that question
- [x] Given more than 10 questions, no words, more than 60 characters or the same words twice, then it is refused
- [x] Given a job uses the type, when its questions are changed, then a new version is made and the job still shows its old questions and answers
- [x] Given no job uses it yet, then a new version is made too, so a job on its way with the old questions is refused; given the same questions, then nothing is written
- [x] Given a new job type with questions, when it is added, then they are saved with it
- [x] Given a tech, when they change questions, then it is refused

## The owner's questions: phone and web (B751)

- [x] Given a job type, when its sheet opens, then each question shows its words, answer kind and Required
- [x] Given Add question, words and Save, then `editJobType` gets the whole list, and the sheet closes
- [x] Given Required is turned off or a question is removed, when saved, then the list says so
- [x] Given a question with no words or the same words twice, when Save is pressed, then its line says so and nothing is sent
- [x] Given no question was touched, when a name is saved, then `fields` is not sent
- [x] Given 10 questions, then Add question is off
- [x] Given a new job type with questions, when it is saved, then `addJobType` gets them
