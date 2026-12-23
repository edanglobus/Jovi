# Acceptance: photo Try again after a lost answer (B500)

Duplicate = HTTP 400 with body `{"statusCode":"409","error":"Duplicate"}`.

## Shared rule

- [ ] Given HTTP 409, or a Duplicate (`statusCode` as text or number), when the answer is read, then the file is already stored
- [ ] Given HTTP 400 with another `error` (also with `statusCode` 409), an expired link, an empty body or a body that is not JSON, then it is not; nor is a 200, 403 or 500 whose body says Duplicate

## API

- [ ] Given Storage answers a Duplicate to the link request, when an upload link is signed, then the failure says `already_there`, and no body, path or token is in it
- [ ] Given a pending photo whose file is in Storage, when the same person starts it again, then the answer is 409 `attachment_id_taken`, and finish then answers it as ready
- [ ] Given Storage refuses the link for any other reason, when a photo is started, then the answer is still 404 `not_found`
- [ ] Given a logo whose file is in Storage, when its id is started again, then the answer is still 404 `not_found`

## Phone

- [ ] Given Storage answers a Duplicate to the PUT, then it is `already_there`
- [ ] Given any other 400 (expired link, empty or broken body), then it is still `unreachable` and the next round asks a fresh link

## Web

- [ ] Given Storage answers a Duplicate to the PUT, when the job is closed with a photo, then finish and `closeJob` are sent
- [ ] Given the PUT got no answer, when Try again is pressed and start answers `attachment_id_taken`, then the same photo is finished with no second PUT and the job closes
- [ ] Given any other 400 to the PUT, then the form says the photo failed and `closeJob` is not sent

## Permissions

- [ ] Given another person, or a person of business B, when they start a photo id whose file is in Storage, then they get what they get today (409 `attachment_id_taken` or 404) and can't finish it (404)
