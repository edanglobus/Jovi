# Shape: close the job in the web side panel (B321)

The B321 part of `../2026-12-22-2300-web-side-panel/` (approved by Edan 2026-12-22). Picture:
`design/v4/side-panel/web-close-job.png`. Rules come from the phone
(`../2026-12-14-1620-close-job-screens/`, `../2026-12-14-2105-close-split-preview/`,
`../2026-12-21-0230-close-photo/`). No new route, contract field, table or migration.

## Closing before Arrived: Edan said yes (2026-12-23, issue 770)

The parent's table had Close the job on accepted, on the way and arrived. When B321 was built, the API
closed a job as done, and answered its split preview, **only from `arrived`** (`jobs.close_check`,
`jobs.close_peek`; V0 acceptance F3: "An illegal jump is rejected by the server"). Else 409.

- **Built in B321**: the button on `arrived` only. `closeShown` is the one place that says when
- **Not done**: moving the job through On the way and Arrived for the owner. It saves times that
  never happened, and the first move queues the customer's "on the way" email
- **Decided, built in B508 (API) and B521 (web)**: someone with `job.view_all` may close from accepted or on the way. The
  API and preview allow it, History goes straight to Done with no made-up times, no customer message
  goes out for the skipped steps, and a tech still needs Arrived. Touches SQL, both routes' error
  words and V0 acceptance F3

## Routes used, unchanged

| Route                                                | For                                  | Access              |
| ---------------------------------------------------- | ------------------------------------ | ------------------- |
| `previewJobClose` `POST /v1/jobs/{id}/close-preview` | The split. Writes nothing            | `job.close`         |
| `closeJob` `POST /v1/jobs/{id}/close`, `done` only   | The close, with an `Idempotency-Key` | `job.close`         |
| `getJobMoney` `GET /v1/jobs/{id}/money`              | A done job the list has dropped      | `job.view_all`      |
| `startAttachmentUpload`, `finishAttachmentUpload`    | The photo, before the close          | `job.update_status` |

Someone else's job: the database lets `job.view_all` close it; the closer is the caller, the ledger
move is the tech's. Without it, 404. The web shows the button with `job.close` (display only).

## The form (same panel, `Drawer` `modal`, `back` to the job)

- **Customer paid**: starts as the job's quote with "Same as the quote" while it is equal; no quote,
  empty. Until it is typed in it follows the quote, also after Edit job. Read with `correctionCents` ("1,250.50" works). $0 is allowed, blank is not
- **How**: Cash, Card, Zelle, Other; Other opens Check and Venmo. Nothing is picked at the start, as
  on the phone (the picture shows a filled form)
- **Who has the money?**: shows once a method is picked. `defaultPaidTo`: card is the business, the
  rest the tech. A pick by hand stays when the method changes
  "{name} has it" (no name: "The tech has it"), "{business} has it" with the name from
  `listMyBusinesses`; not loaded or failed: "The business has it"
- **Parts**: "1 part · $12.00" with Edit, which opens the lines in place: name, price for one, count,
  who paid (starts on the business, as on the phone). The label is "Parts {name} paid for" when the
  tech paid all of them, else "Parts"
- **Photo of the finished work**: optional, one; Add, then Change and Remove
- **The split**, from `previewJobClose` 300 ms after the last change; only the newest answer counts
- **Footer**: Cancel (same as Back) and "Close job · $130.00". Off with no amount, no method, a photo
  being prepared or a send in flight. A split that failed does not block it (as on the phone)

### The split in words, no sums in the app

| Who has it   | Lines                                                                    |
| ------------ | ------------------------------------------------------------------------ |
| The tech     | "{name} keeps" `techShareCents`, "{name} gives you" `businessShareCents` |
| The business | "You give {name}" `techShareCents`, "You keep" `businessShareCents`      |

- `businessShareCents` includes the parts the business paid; a done job's "You keep" does not
  (`businessKeepsCents`). So with business parts the last line is "Your share with your parts back"
- Below zero the words turn around, never a minus: "You give {name}" for a business share the tech can't
  cover, "{name} gives you", else "{name} pays on top" or "You pay on top"
- Note: "{name} gets {techPartsCents} back for parts, plus {techPercent}%: {techCutCents}". The
  picture's "of $118.00" is not in the answer, so it is left out. No tech parts: only the percent

## Sending

1. Parts cost more than the amount: "Are you sure? The parts cost more than the job." Close anyway
   sends `confirmPartsAboveAmount`; a 409 `parts_above_amount_not_confirmed` asks the same
2. A photo goes first: start, PUT, finish, then the close. It fails: nothing is closed, the
   form says so, and the owner tries again or removes it. A finished photo is not sent again
3. The close. Same body, same key (`closeKey`); a changed body gets a new key

| Answer                              | The panel                                                                    |
| ----------------------------------- | ---------------------------------------------------------------------------- |
| 200                                 | Back on the job, "Job closed", Money first, all `["jobs"]` read again        |
| 409 `illegal_status_change`, 404    | "This job changed. Nothing was saved from here." Back to the job, read again |
| No answer, 5xx, 429, 403, any other | Its reason; everything typed stays. Try again only when it can help          |

- One send at a time (a ref, set before React knows). While it runs, fields, Back and Cancel are
  off. X or another row: a late failure shows on the page (`useLateFailures`), as for Assign
- **The open job stays** while its panel is open, also when a view or filter drops it from the list
  (`hooks/use-open-job.ts`): its detail and `getJobMoney` keep it current. This holds for every form of
  the panel, so an assign that fails after its row left says so in the panel. A list that can no longer be
  read still hides it
- Its detail answers 403 or 404: the customer's name leaves the title and the Back label, as the phone
  and address do
- Try again repeats "Close anyway" only for the same amount and parts; when the quote changed the
  amount meanwhile, it asks again
- A try with no answer or a 5xx is kept by business and job until a close is sure (`use-lost-closes.ts`)
- The job's detail says it can no longer be closed (`closeShown`) while the form is open: same "changed" words
- Typed values, the photo and the last key stay per job through Back and a failure (another tech: see
  `../2026-12-23-0951-owner-close-early/`). They go on a
  close, another job, another business or closing the panel. Nothing is stored in the browser

## The photo in a browser

`<input type="file" accept="image/*">`. Drawn on a canvas at the phone's size (1600 px, JPEG 0.7,
`fitLongEdge`), so no EXIF or GPS leaves the browser; the original file is never sent. Checked against
the `job-media` limit, SHA-256 from `crypto.subtle`. A file the browser can't draw (HEIC in Chrome):
"This photo can't be read. Pick a JPG or PNG." After the PUT, `sessionRun` is checked (B390).
Once uploaded it can be changed (the newest shows) but not removed: no route deletes it.

## Shared with the phone

New `packages/shared/src/close-job.ts`, moved from `apps/mobile/src/features/tech-job`; both apps use it:

- From `close-form.ts`: `PartDraft`, `addPart`, `removePart`, `changeCount`, `partsTotals`,
  `needsPartsConfirm`, `pickMethod`, `pickPaidTo`, `closeKey`, and `doneCloseBody` taking **cents**
- From `close-preview.ts`: the wait, `startPreview`, `askPreview`, `previewAnswered`, `PreviewView`
- From `close-send.ts`: `closeOutcome`
- From `features/photos/photo-size.ts`: the photo size rules

Phone files re-export them, so no phone test, screen or saved outbox entry changes. Number pad, email,
customer canceled, `checkLines` and the outbox stay on the phone. `amountCents` stays too: it reads
number pad text, and "1,250" there is `NaN`, so the web must never use it.

## Risks (money)

- **Closed twice**: same key per body, one send at a time, the job row lock and
  `entries_one_job_move`. A changed amount after a lost answer gets 409, never a second move
- **Lost answer, then a changed amount**: the first amount stands. The 409 reads the job again and
  shows what was saved; Correct the amount fixes it
- **Quote sent without a look**: the amount is on the button; a quote never picks a method
- **Wrong side owes**: who has the money and both split lines are on screen before the button
- **Old split on screen**: every change drops it at once; a late answer for an old body is ignored
- **Percent changed in between**: the close splits again; the panel then shows the saved money
- **Phone regression**: the shared move touches the phone's close, so its tests stay as they are
- **Private data**: the amount, parts and the signed link are never logged or put in a URL

## Differences from the picture and the phone

- Customer email (phone, B133) is not drawn and the job answer has no saved email: not asked here, and
  not sent, so the saved one stays
- Customer canceled is already Cancel job in the panel
- A part typed but not added stops the close: "A part isn't added yet". It would be lost, and the split wrong
- After a try with no answer, a job read as done says "Your last try may have closed it: check the
  amount", never "Nothing was saved from here"
- Unpicked options are darker than in the picture, so they read well on the gray track
