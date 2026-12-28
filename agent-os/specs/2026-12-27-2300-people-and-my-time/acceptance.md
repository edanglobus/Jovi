# Acceptance

- Given jobs today, when My schedule opens, then the line under the title says how many are to do today and when the next
  one starts; none today, "Nothing booked today"; nothing read, no line;
  with one business picked, it counts that one only
- Given an accepted job, then its row starts with the time, then the type, and under it the address without state and
  zip; the status shows only once the tech is on the way or there
- Given two businesses and none picked, then the row names its business; with one, or one picked, it does not
- Given accepted jobs with a time and the reminder on, then one line under the days says a reminder comes 30 minutes
  before; given only some businesses send it, then it names them; given none, no line
- Given a customer, then one card has their address and phone (copied by a press) with Directions, Call and Text; under it
  what they spent, their jobs and last job, and company, email and properties; New job is at the bottom of the page
- Given no `job.create`, then there is no bottom bar
- Given a tech with a phone, when an owner opens them, then Call and Text open the phone's own app; with no phone there are
  none; "Money with Dani" opens their balance, only for someone who sees every balance
- Given days off or none, then they are in one card with "Add"
- Given Team, then the card of techs says that the numbers at the end are their share
- Given Me, then Customers is under the businesses, and Help is with the account's rows; a tech has no Customers
- Given fewer than 10 jobs ever, then My month's total has its cents
- Given the web's Customers, then someone who paid nothing yet has "—"; its Team has a Status column only when someone is off or
  disabled, and Balance says "Owes you" or "You owe" under the amount, "Settled" for 0
- Given customers with a job today or later, then they are one card, "Today and coming up", and the rest another,
  "Lately"; a row says how many jobs only for more than one. A customer with no job yet is among
  the coming ones only when one of those follows (the API's order stays)
- Given a customer's done job, then its row has the amount and not the word "Done"; another status is said;
  a done job without an amount says "Done"
- Given how a job's pay is counted in words ("$260 less $55 parts, your 35%"), then there is no ".00"
- Given a company's whole name as a page's title, then it is smaller than a usual title
- Given fewer than 10 jobs ever, then the line under them reads "Your charts show here after 7 more jobs"
- Given the web's customer panel, then the phone is in it once
