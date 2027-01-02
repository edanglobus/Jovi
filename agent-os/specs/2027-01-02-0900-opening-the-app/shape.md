# Shape: opening the app (B1030)

Edan on 2027-01-02: "check the app rendering in general and when first open, also i dont see the screen in the app
opening like you said you will do", with a picture of Today as gray boxes.

## What was wrong

- The opening page (Bax, approved 2026-12-23, `design/v4/bax/phone-start.png`) left as soon as the saved log in was
  read, a fraction of a second. Then Today was gray until the server answered
- The server on dev sleeps when nobody uses it: 4.9 s for the first answer, 0.3 to 0.5 s after that (measured)
- The phone waited for a new token before it showed anything, and an hour after the last use the token is always
  old. With no connection it showed the log in page to someone who is logged in
- The first steps and the offers came before the day and were pushed down by it

## What we build

- **Opening page**: stays over the app until Today has something to show, 3 seconds at most, then fades. The app
  works under it from the first moment, so it never adds time. A notice or a link opens its page at once
- **Last saved day**: the last answers of the board, the first steps and the person's name are put in secure
  storage when the app leaves the front, and shown at the next opening while the fresh ones come. Own jobs come
  from the copy that was there already (B94)
- **Log in**: the app opens with the log in the phone holds, and gets a new token behind it
- **Server**: the health check asks every second, not every two
- **Color**: the phone's own start screen has the page color of the Servlex look

## Choices (Claude's, easy to change)

- A copy shows only on the day it was saved, as yesterday's would name the wrong jobs. Then Bax waits
- The copy is for the person who is logged in, and goes at log out, as all data on the phone (8.6). Over 60,000
  characters nothing is saved
- Someone logged out from elsewhere sees their own last day until the server answers, under a second
- The web keeps no copy of customers in the browser
