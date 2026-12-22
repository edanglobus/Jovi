# Acceptance: Emailed code before Delete my account (B391)

Each line becomes one test with the same words. Tests are written before code. Sources: Edan's
answer on #623 (point 4), B323 and B132 / B37 acceptance. People as in B323: Avi sole owner of
Bright Home, Dani and Mike techs there. Route lines `account.routes.test.ts`, application lines
`delete-account.test.ts`, lines on saved rows or two calls at once `account.routes.db.test.ts`,
function lines pgTAP `supabase/tests/delete_my_account.sql`.

## Ask for the code

- [ ] Given Dani is logged in, when she asks for an account deletion code, then she gets 202 with resendAfterSeconds 30 and expiresInSeconds 600 and one email with a 6-digit code goes to her login email
- [ ] Given the account deletion email, when it is read, then it says the code deletes the account and what to do if she did not ask, and the subject has no code
- [ ] Given Dani asked for a code, when the database is read, then the row has purpose account_delete, her user id and only HMACs of the address, IP and code
- [ ] Given Dani asked for a code less than 30 seconds ago, when she asks again, then she gets 429 resend_too_soon and no email goes out
- [ ] Given 5 codes of any purpose went to Dani's address in the last hour, when she asks for an account deletion code, then she gets 429 rate_limited and no email goes out
- [ ] Given the email vendor fails, when Dani asks for a code, then she gets 503 email_unavailable
- [ ] Given Dani owes $40, when she asks for an account deletion code, then she still gets 202

## Delete with the code

- [ ] Given Dani got a code, when she deletes her account with it, then she gets 200 with deletedAt, her account is deleted and her code rows are gone
- [ ] Given Dani sends no code or one that is not 6 digits, when she deletes her account, then she gets 400 and nothing changes
- [ ] Given Dani never asked for a code, when she deletes her account with any 6 digits, then she gets 422 code_invalid and nothing changes
- [ ] Given Dani got a code, when she deletes her account with a wrong one, then she gets 422 code_invalid, one wrong try is saved and her account stays
- [ ] Given 5 wrong tries on Dani's code, when she sends the right one, then she gets 422 code_invalid
- [ ] Given Dani's code is 10 minutes old, when she deletes her account with it, then she gets 422 code_invalid
- [ ] Given Dani asked for a second code, when she deletes her account with the first one, then she gets 422 code_invalid
- [ ] Given Dani's code row is marked used, when she deletes her account with it, then she gets 422 code_invalid
- [ ] Given Dani has a password reset code and an email change code, when she deletes her account with either, then she gets 422 code_invalid
- [ ] Given Dani got an account deletion code, when it is used to reset her password, then it is refused as code_invalid
- [ ] Given Dani got a code and then changed her login email, when she deletes her account with it, then she gets 422 code_invalid
- [ ] Given 20 verify calls from this IP in 15 minutes, when Dani deletes her account with the right code, then she gets 429 rate_limited and nothing changes

## Refusals, repeats and races

- [ ] Given Dani is owed $85 and has the right code, when she deletes her account, then she gets 409 open_balance, nothing changes and the same code still works after the balance is settled
- [ ] Given Dani has a job arrived and the right code, when she deletes her account, then she gets 409 started_job and the code is not spent
- [ ] Given Dani is owed $85, when she deletes her account with a wrong code, then she gets 422 code_invalid
- [ ] Given Dani deleted her account and her token is still valid, when she sends the same delete again, then she gets 200 with the same deletedAt and no closed businesses
- [ ] Given Dani sends the same right code twice at once, when both finish, then both get 200 with the same deletedAt and one account.delete audit row per business
- [ ] Given the delete fails halfway, when the database is read, then the account and the code are both as before

## No login email

- [ ] Given a person with no login email, when they ask for an account deletion code, then they get 409 no_login_email and nothing is counted or sent
- [ ] Given a person with no login email, when they delete their account with any code, then they get 409 no_login_email and nothing changes

## Permissions

- [ ] Given a request with no token, when it asks for an account deletion code, then it gets 401
- [ ] Given Mike got an account deletion code, when Dani deletes her account with it, then she gets 422 code_invalid, both accounts stay and Mike's code still works for him
- [ ] Given Avi is the sole owner of Bright Home, when he deletes his account with a wrong code, then Bright Home stays open
- [ ] Given delete_my_account(code_ok), when it runs with false or null for a live person, then it answers code_invalid and writes nothing
- [ ] Given the functions, when anon, authenticated or service_role run delete_my_account(code_ok), or jovi_api runs delete_my_account() with no argument, then they are refused
- [ ] Given both routes, when they answer, then the answer is no-store and no log line holds the email or the code

## Out of scope

- Screens (B324); a second device (Edan: not required)
- A code by SMS for a phone-only account: comes with SMS login (B31)
- A code for `eraseMember` or closing a business in another way
