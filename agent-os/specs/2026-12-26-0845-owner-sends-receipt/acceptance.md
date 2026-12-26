# Acceptance: the owner sends the receipt (B717)

Each line becomes one test.

## Database

- [x] Given a job closed as done, from arrived or early, then no `JobDone` row is written; the review request is planned only from arrived
- [x] Given the owner asks for a done job, then one `JobDone` row has the job, its done event and a `sendId`, and `asked_at` is now
- [x] Given a receipt on its way or held back, when the owner asks again, then no second row is written
- [x] Given a receipt that was sent or failed, when the owner asks again, then a new row has another `sendId` and the old outcome is cleared
- [x] Given a job that is not done, one with an emailed invoice, one with no customer email, or a business with no address, then nothing is written and each has its own answer
- [x] Given a tech, the owner of another business or no caller, when they ask, then nothing is written
- [x] Given a receipt sent 8 days after the close, then its page is found; 8 days after both, it is expired
- [x] Given a corrected email, when the receipt is sent again, then only the link to the new address opens
- [x] Given a receipt on its way, when another email is given, then it is not saved

## API

- [x] Given the owner sends, then the answer is 200 with `receipt`, and the customer gets one email
- [x] Given the same Idempotency-Key twice, then one email goes out
- [x] Given `customerEmail`, then it is saved on the customer and the receipt goes there
- [x] Given a sent receipt, then no saved answer holds the address
- [x] Given each refusal, then the status and code are as in `shape.md`
- [x] Given a sixth send for a job in an hour, then the answer is 429 and nothing goes out
- [x] Given a tech, then 403 `permission_denied`; given the owner of business B, then 404
- [x] Given a receipt asked for whose email was removed before it ran, then it is marked failed
- [x] Given a done job's detail, then `receipt` is there; for a job not done, or without `customer.view`, it is null

## Web and phone

- [x] Given a done job with a saved email, then Send receipt shows with the address; pressing it sends once and says it is on its way
- [x] Given no saved email, then a field asks for it, and a wrong address is refused before a call
- [x] Given a sent receipt, then it says when, with Send again
- [x] Given it waits, then there is no button; given it failed, then it says so, with Send again
- [x] Given an emailed invoice, a job not done, or a person without the key, then there is no receipt section
- [x] Given a refused send, then the words say why and the button works again
