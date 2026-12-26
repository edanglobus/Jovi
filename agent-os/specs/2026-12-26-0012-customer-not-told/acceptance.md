# Acceptance: the customer got no message (B686)

Each line becomes one test with the same words. Parent: `agent-os/specs/2026-12-25-2350-paid-features`.

## Saved with the move (database)

- [x] Given a customer with no email, when the job moves on the way, then the job is on the way and the move is marked untold in the same transaction
- [x] Given an unsubscribed customer, or a business with no postal address, when the job moves on the way, then the move is marked untold
- [x] Given a customer with an email who can get it, when the job moves on the way, then no mark is saved
- [x] Given the check for the mark fails, when the job moves on the way, then the move and its `JobMovedOnTheWay` row are saved all the same
- [x] Given `settle_on_the_way` with told false twice for one move, then one row is saved; with told true after it, then the move is not untold any more, also when a later told false comes
- [x] Given told true for a move with no mark, then it is saved as told, and a later told false does not make it untold
- [x] Given an event of another job or business, or one that is not a move on the way, then nothing is written, told true or false

## The email listener

- [x] Given no email, an unsubscribed customer or no postal address, when the listener runs, then the move is marked untold and nothing is sent
- [x] Given the day's limit (ours or the provider's), or the provider refused the email, then the move is marked untold and it is not tried again
- [x] Given the provider is down, then the move is marked untold and the first error is thrown, so the outbox tries again; also when the mark fails
- [x] Given a try that gets through, then the move is marked told
- [x] Given a job that is gone or not on the way any more, then nothing is marked
- [x] Given any of these, then no log line has the customer's name, email or phone

## What the API answers

- [x] Given an untold move, when the tech reads their job (`getJobWork`), then `customerNotTold` is true; told, waiting for its first try, or accepted: false
- [x] Given an untold move, when the owner reads the job (`getJobDetail`), then `customerNotTold` is true; on an arrived, done or canceled job it is false
- [x] Given an untold move, then taken back and on the way again with the email sent, then it is false
- [x] Given an untold move and an email typed after it, then it stays true
- [x] Given a saved answer without the field, when it is read, then it is valid

## Permissions

- [x] Given a job the tech added themselves, when they read it, then `customerNotTold` is false whether or not the customer has a saved email; the owner reads true
- [x] Given an owner who added the job and works it, when they read it, then it is true
- [x] Given `job.view_all` without `customer.view`, when they read the job, then it is false and `customer` is null
- [x] Given a tech, when they ask for another tech's job, or business A's owner for a job of business B, then they get 404
- [x] Given `messaging.untold_moves`, then no role reads or writes it, and `settle_on_the_way` runs only as `jovi_api` with no caller

## Phone: the tech's job page

- [x] Given `customerNotTold` and the job on the way, then a card says "Tell Kevin you're on the way" and "Kevin got no message from us." with Text and Call, under the head card
- [x] Given a customer with no name, then it says "Tell the customer you're on the way" and "The customer got no message from us."
- [x] Given Text is pressed, then `sms:` opens with the customer's number and "Hi Kevin, this is Lock Pros. I'm on the way to you."; Call opens `tel:` with it
- [x] Given no app for the link, then the page says it couldn't open it
- [x] Given `customerNotTold` false or missing, or the job accepted or arrived, then there is no card
- [x] Given a saved "I've arrived" that waits for the network, then there is no card; the same for a saved close or "Customer canceled"
- [x] Given On my way was sent from the page, then the job is read again at once and once more 15 seconds later while the page is open, and when the app comes back to the front

## Web: the job panel

- [x] Given `customerNotTold` on a job of Dani's, then the panel says "Kevin doesn't know Dani is on the way" and "Kevin got no message from us.", with Text and Call
- [x] Given Text, then its link is `sms:` with the customer's number and "Hi Kevin, this is Lock Pros. Dani is on the way to you."; Call is `tel:`
- [x] Given the owner is the job's tech, then it says "Tell Kevin you're on the way" and the text says "I'm on the way to you."
- [x] Given a customer or tech with no name, then the words still read right ("The customer doesn't know the tech is on the way", "Your technician is on the way to you.")
- [x] Given `customerNotTold` false or missing, or `customer` null, then the part is not there
- [x] Given a screen reader, then the links are named "Text Kevin that Dani is on the way" and "Call Kevin", apart from the head's Text and Call

## The words of the text (shared)

- [x] Given a customer's name or none, and a business name or none, then the text has no empty place, no double space and only the first name
- [x] Given a name with an emoji, Hebrew or `&`, then the `sms:` link carries the text whole

## Out of scope

- Sending texts, the card on the phone's Today and on the owner's phone page, receipts, cancels, new times
