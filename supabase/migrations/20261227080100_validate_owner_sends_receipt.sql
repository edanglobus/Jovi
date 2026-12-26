-- Validates the check of 20261227080000 in its own transaction, so it takes no long lock (B717).
alter table messaging.receipt_sends validate constraint receipt_sends_asked_or_outcome;
