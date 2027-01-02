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

## Blue (B1051, Edan 2027-01-02)

Edan: "i prefer the blue screen that you did in the new design when open the app", and "You can do it dynamic". The
only blue opening in the approved pictures is the welcome page (`design/v4/servlex-look/10-log-in-and-customer-pages.webp`):
blue, the white logo, "Your day, sorted". So that one replaces Bax, on the phone's own start screen and on the opening
page, the same in Light and Dark and in both looks.

- The logo's line draws itself to its dot in 0.8 s, then the words come. Still loading: the dot beats slowly
- It never holds Today: when the day is there, the page fades in 0.2 s, also in the middle of the line
- The phone's start screen can't move, so it is the first frame: flat blue and the faint logo, in the same size and place
- Motion turned off on the phone: the whole logo stands still
- To check on an iPhone: the clock may be black for a moment, before the first page is there to ask for a white one
