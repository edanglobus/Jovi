# Acceptance

## Emails

- Given any customer email, then its html has the business's logo (or its initials) and name first, one heading, and the
  address, the reason and Unsubscribe after the card, Unsubscribe the last link
- Given a business with a logo, then the logo is the only picture and the text part is the same as without one
- Given a receipt, an invoice, an "on the way" and a review request, then the html says the same words as the text
- Given an email with a link, then it is one button with words that say what opens
- Given a code email, then the html shows the code once, alone in its element, and the subject never holds it
- Given names with < > & ", then they are escaped

## Pages customers open

- Given a receipt, then the total and when it was paid come first, then the lines, the tax and how it was paid
- Given the unsubscribe page, then it looks like the other customer pages and posts to its own path

## Joining on the phone

- Given an invite opened while logged out, then the page says who invites, what the person gets, and has Join with my
  account and Create an account
- Given a person who is logged in, then Join asks once, shows the role, and Not now closes it
- Given an invite that no longer works, no connection or a failed read, then the page says so and offers the way on

## Everywhere

- Given a name with a word that holds no letter or digit ("Hale & Sons"), then its initials skip it, in both apps, the
  pages and the emails
- Given Import past jobs, then what is promised stands once, by the button, and only true checks have a tick
