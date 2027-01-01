# Acceptance: change the tech, pick a map app, copy the details (B786 to B789)

## Change the tech, phone (B786)

- [x] Given a job a tech holds, then Owner job has a Tech row with the tech's name and Change, which opens the sheet to change it
- [x] Given a job with no tech, then the Tech row says "No tech yet" and has no Change; Assign stays the main button
- [x] Given the sheet on a held job, then it is titled "Change the tech", the holder is first with no button, the others have Move, and there is no offer
- [x] Given an accepted job, when Move is pressed, then `takeBackJob` is sent once with that tech, the sheet closes and says who has it
- [x] Given a job on the way or arrived, when Move is pressed, then it asks first; Keep sends nothing, Move sends it
- [x] Given the tech left for the job, or lost it, after the sheet was read, when Move is pressed, then it asks first, or says the job changed and sends nothing
- [x] Given Take back, when pressed, then it asks first, then `takeBackJob` is sent with no tech
- [x] Given a question is open, on the phone or the web, and the tech went on meanwhile, when the person says yes, then it asks again and sends nothing; given another tech has the job by then, then it says the job changed and sends nothing (B789)
- [x] Given the new tech is busy, then the overlap question shows, and Assign anyway sends the move with `allowOverlap`
- [x] Given the job lost its tech meanwhile, then the sheet is the assign list; given it was closed, then it says so
- [x] Given a move that failed, then its words show and the list stays; Try again sends the same move
- [x] Given the sheet opened with Assign and the job was taken meanwhile, then it says who has it, as before
- [x] Given a tap on a taken job in Today opens Job actions, then it has Change tech between Open the job and Cancel job, which opens the list of techs; given a job with no tech, a closed job or a person who may not assign, then not
- [x] Given a person who may assign has the job, then the tech's job page has Change tech; given a tech who may not, or a move that waits, then not

## Pick a map app, phone (B787)

- [x] Given an iPhone, when Directions is pressed, then it asks: Apple Maps, Google Maps, Waze when it is installed, Copy address, Cancel
- [x] Given a pick, then that app opens with the address; given Cancel, then nothing opens
- [x] Given Android, then the phone's own question opens as before
- [x] Given no app opens, then the page says so, as before
- [x] Given On my way on Today with the location question just closed, then the map question waits until it is gone

## Copy, phone (B788)

- [x] Given a job, then its phone and address are rows that copy when pressed, and say Copied for 2 seconds
- [x] Given Copy all, then the job's type, number, time, name, phone and address are copied, one per line, with no notes and no price; what is missing gives no line
- [x] Given an app built before the clipboard, then the rows show with no copy and nothing breaks
- [x] Given Owner job, then the customer shows with Directions, Call and Text, each only when there is something to open

## Web (B789)

- [x] Given a job a tech holds, then the panel names the tech with Change, which lists the others with Move, and Take back
- [x] Given Move on an accepted job, then `takeBackJob` is sent once; on the way, arrived and Take back ask first
- [x] Given Map, then a menu has Google Maps, Apple Maps and Waze, each a link with the address
- [x] Given Details, then the phone, the address and all of it can be copied, and Copied is read out; given the browser refuses, then it says so

## Permissions

- [x] Given someone without `job.assign` or `job.view_all`, then there is no Change, on the phone and on the web, and the sheet reads nothing
- [x] Given someone without `customer.view`, then no contact shows and nothing of it can be copied

## Out of scope

- Past job (a closed job): "Fix error opening closed jobs" changes that page now
- A remembered map app; moving a job from the lists of Today and Jobs
