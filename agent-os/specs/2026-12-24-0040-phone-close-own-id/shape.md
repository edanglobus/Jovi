# Phone close own id

Backlog: B572: phone close sends the caller's own id as techId, also in closes saved offline, so an owner who works as a tech can't close a job that went to someone else (#863). B573: the phone reads its saved closes one by one and keeps a broken one aside, so one bad entry never drops the others (#847).
