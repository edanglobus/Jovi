# Acceptance: what Edan's iPhone showed

- [x] Given a board without `unpaid` (an older API), when the client reads it, then the board is there and `unpaid` is null
- [x] Given `PeekOver` or the Welcome picture, then the picture's width and height both come from its box
- [x] Given the frames of the closed job, then each is at least 560 px
- [x] Given `SheetPage`, then the title, its state and its action don't scroll, and a drag closes the keyboard
- [x] Given New job or Add a job, then Close is beside the title and off while the job is sent
- [x] Given a full sheet on an iPhone, then it is a `modal`, so the footer is not over the last rows
- [x] Given an address suggestion, when it is pressed, then the field keeps the focus and no hint moves the list
- [x] Given `StateCard` with an action, then its button is the v4 `Button`
- [x] Given `1324569865` in New job's Phone, then a hint says what a US number is; given `132456` or `7185550142`, then not
- [x] Given `Holly Hill, SC 29059, USA` picked or left in Address, then a hint asks for the street and number, and the job can be sent
- [x] Given `412 7th Ave, Brooklyn` or an address still being typed, then no hint

## Permissions

No change: no route, no right.
