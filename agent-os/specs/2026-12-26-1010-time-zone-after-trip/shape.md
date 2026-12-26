# Shape: phone pages follow the phone's time zone after a trip (B706)

Four phone files read the phone's own time zone once, when the app starts. A tech who flies from Chicago to Denver sees the old
zone's times and day there until the app is started again. The job page and Today's offers were fixed in B556. This does the rest, as
the learning of #928 says: read the zone when the words are made. No route, table or new word.

## Where

| Page                                                     | Change                                                                        |
| -------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Today's line under the title (`features/today`)          | Reads the zone when it draws. It already draws again when the app comes up    |
| A canceled job (`features/tech-job/components`)          | Uses `phoneZone()` of `tech-job/when.ts` when it draws; its page draws again  |
| An offer (`features/tech-job/screens`)                   | The same, and it draws again when the app comes to the front                  |
| The lines behind a balance (`features/money/components`) | Reads the zone when it draws, and draws again when the app comes to the front |

An open page only shows a new zone if it draws again. A trip always has the app in the back at some point, so `useAppActive` of the
shell is enough: no timer, no listener for the zone itself.

## Not changed

- Which zone a page uses. Pages in the business's time zone stay in it
- The other places that read the phone's zone (Inbox, invites, a customer, the calendar, "Saved 2:10 PM"): they read it when they
  draw or act already
