# Acceptance: Count the emailed code limits per purpose (B411)

Each line becomes one test with the same words. Tests are written before code. Source: backlog
B411, B132 choices 2 and 3, B391. Dani has an account with a login email and a username. "Another
IP" keeps the IP cap out of the way. Files: public routes `email-codes.routes.test.ts`, delete
code `account.routes.test.ts`, email change `password-logins.routes.test.ts`, real database
`account.routes.db.test.ts`, function lines pgTAP
`supabase/tests/login_without_sms.sql`.

## Hourly cap per purpose

- [ ] Given a stranger asked for 5 password resets and 5 sign up codes for Dani's email in the last hour, when Dani asks for an account deletion code, then she gets 202 and the code goes to her login email
- [ ] Given Dani asked for 5 account deletion codes in the last hour, when she asks for a 6th, then she gets 429 rate_limited and no email goes out
- [ ] Given Dani asked for 5 account deletion codes in the last hour, when she asks for a password reset, then she gets 202 and the reset code goes out
- [ ] Given a stranger asked for 5 sign up codes for Dani's email in the last hour, when Dani asks for a password reset, then she gets 202 and the reset code goes out
- [ ] Given 5 password resets for Dani's email in the last hour, when a 6th is asked from another IP, then the answer is 429 rate_limited and no email goes out
- [ ] Given 5 sign up codes went to a free address in the last hour, when Dani asks to change her login email to it, then she gets 202 and the code goes out
- [ ] Given 5 email change codes went to one address in the last hour, when a 6th is asked, then the answer is 429 rate_limited and no email goes out

## Resend wait per purpose

- [ ] Given a password reset for Dani's email less than 30 seconds ago, when Dani asks for an account deletion code, then she gets 202 and the code goes out
- [ ] Given Dani asked for an account deletion code less than 30 seconds ago, when she asks for a password reset, then she gets 202 and the reset code goes out

## Ceilings that stay shared

- [ ] Given 20 code requests of different purposes from one IP in the last hour, when that IP asks for one more of any purpose, then the answer is 429 rate_limited
- [ ] Given 50 code requests of different purposes today (UTC), when Dani asks for an account deletion code, then she gets 429 rate_limited and no email goes out
- [ ] Given one email with an account, when sign up codes and resets for it are asked from many IPs for one hour, then at most 10 emails go to it

## Codes still work only for their own purpose

- [ ] Given Dani has a live account deletion code, when a stranger asks for a password reset for her email, then her deletion code still deletes her account
- [ ] Given 5 wrong tries on Dani's password reset code, when she deletes her account with her right deletion code, then she gets 200

## Nothing tells a stranger that an account exists

- [ ] Given Dani's email and an unknown email, when 6 resets are asked for each, then both get the same answers: five 202, then 429 rate_limited
- [ ] Given Dani's email and a free email, when 6 sign up codes are asked for each, then both get the same answers: five 202, then 429 rate_limited
- [ ] Given Dani asked for 5 account deletion codes, the last one just now, when a stranger asks for a sign up code and a reset for her email, then both answers are 202, the same as for an email with no account

## Real database

- [ ] Given 5 password reset rows for an address in the real database, when the next account deletion code and the next reset are asked, then the first gets 202 and the second 429
- [ ] Given 4 account deletion codes for Dani's address in the last hour, when two more are asked at once, then only one passes

## Permissions

- [ ] Given rows of two purposes for one address and IP, when email_send_counts runs with a purpose, then by_address and last_to_address_at read only that purpose, and by_ip and today read both
- [ ] Given email_send_counts with a purpose, when anon, authenticated or service_role runs it, then it is refused, and jovi_api may run it
- [ ] Given the email_send_counts without a purpose, when jovi_api runs it, then it still answers, for the version that runs during a deploy

## Out of scope

- A reserved share of the 50 a day for delete codes or resets (a security choice for Edan)
- A code by SMS to delete a phone-only account (B31)
- A stranger using up the resets of an email: the cap inside one purpose stays, as today
