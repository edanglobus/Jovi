# Acceptance: an old estimate link stops after the email is corrected (B533)

Each line becomes one test with the same words. Source: backlog B533 (review of #816). Rules: `shape.md`.
"Closed": 410 with the business's name and phone, and no price, line, note or customer name. The same page as an expired estimate, so it does not say why.

## The link

- [x] Given a sent estimate, when the owner corrects the customer's email, then the old link is closed on GET and on Approve and Decline, and the estimate, the job's price, the outbox and the notices do not change
- [x] Given a sent estimate, when a new email is saved on the job instead, or the saved one is cleared, or goes with the undo of a job a tech added, then the old link is closed
- [x] Given a closed link, when it is compared with the link of an expired estimate of that business, then status and page are the same
- [x] Given a corrected email, when a new version is sent, then its link in the email to the new address opens and approves, and the old link stays closed
- [x] Given an email corrected after the send but before the listener runs, when it runs, then the new address gets the email and its link opens
- [x] Given an estimate approved or declined by link, when the email is corrected, then the link is closed, also for the same press again, and the decision and the job's price stay
- [x] Given an email saved again in other case or with spaces, or an edit of only name, phone or address, when the link is opened, then it still shows Approve and Decline
- [x] Given an email corrected and then set back to the first address, when the first link is opened, then it works again
- [x] Given two jobs of one customer with a sent estimate each, when the email is corrected, then both old links are closed; another customer's link still works
- [x] Given a job a tech added with an email that was not saved, when the link sent to the saved address is opened, then it works
- [x] Given an erased customer, when their link is opened, then it answers 404 as before

## Races

- [x] Given a page that was read as open, when the email is corrected before the decision is saved, then `jobs.decide_estimate` answers email_changed, nothing changes and the page is closed
- [x] Given an estimate approved by link and then a corrected email, when the same press comes again from a page read before, then `jobs.decide_estimate` answers email_changed and nothing changes
- [x] Given a correction that is not committed yet, when Approve is pressed, then it waits and is refused; given an Approve that is not committed yet, when the email is corrected, then the correction waits and the approval stands

## Token and deploy

- [x] Given the same version and address, when two links are made, then they are the same; another address gives another link, and neither the address nor its hash shows in it or in a log line
- [x] Given a link with no address in it (mailed before this change), when the email is corrected, then it works as before
- [x] Given the API version before this one, when it calls `estimate_page` with two arguments and `decide_estimate` with three, then both answer as before

## Permissions

- [x] Given a signed-in caller, when they call `estimate_page` or `decide_estimate` with an address hash, then 42501; only `jovi_api` may run them, and no role may run `still_sent_to`
- [x] Given a link of business A, when business B saves the same or another email on its own customer, then A's link does not change

## Out of scope

- Telling the owner to send again, Resend (B532), receipt links and invoice emails
