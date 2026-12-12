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
  the marker `"changed"`, never the value. Each table lists its personal columns in one place
- The personal values live only in their own tables, where a deletion request can erase them

## Consequences

Investigations show who changed a phone and when, but not the old number. Adding a new personal
column means adding it to that table's list, checked by a test.
