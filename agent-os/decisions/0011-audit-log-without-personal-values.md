# 0011 The audit log keeps who changed what, not personal values

Status: accepted
Date: 2026-12-12

## Context

The audit log is append-only, so nothing in it can be removed. Keeping full rows would keep
customer phones, addresses and names forever, which clashes with deleting customer data on
request (CCPA). Issue #21.

## Decision (Edan)

- Each audit row keeps who, when, which table and record, the action, and the names of the
  changed columns
- Values are kept for non-personal fields (amounts, statuses, percents, dates), so money changes
  still show before and after
- Personal fields (phone, address, name, email, free-text notes about a person) are written as
  the marker `"changed"`, never the value. Each audited table lists every column as personal or not personal in one place. A test fails
  when a column is in neither list, and an unlisted column is written as `"changed"` (safe default)
- The personal values live only in their own tables, where a deletion request can erase them

## Consequences

Investigations show who changed a phone and when, but not the old number. A person's own login
change (B37: password, login email, username) belongs to no business, so its row has
`business_id` null and no values at all. A new column must be
added to one of the two lists, or the test fails.
