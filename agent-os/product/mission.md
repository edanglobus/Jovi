# Product Mission

## Problem

Small locksmith businesses in the US run on WhatsApp, phone calls and cash. Jobs go out with
partial details, nobody knows who is where, and the money split with each technician is worked
out by hand at the end of the week. Mistakes and lost jobs cost money and trust.

## Target Users

- **Owner** of a locksmith business with 2-3 subcontractor technicians (pilot: Edan's brother).
- **Technician** who gets jobs from the owner, often a subcontractor, often paid in cash.
- **Customer** who gets email updates (receipt, review request, on the way) when they give an email;
  SMS later (ADR 0020). No app for them.

## Solution

One phone app (Expo) with an owner view and a technician view. The app is where the work happens:
create a job, send it to a tech, the tech accepts, updates status, closes it with the price and
parts. The split and the running balance are worked out automatically in an append-only ledger.

What makes it different: simple enough for a busy owner, built for subcontractor money splits and
cash, and later lets businesses pass jobs to each other for a commission.

Full spec in English: `reference/product-spec.md` (source: Hebrew Claude Doc linked there).
The product is trade-neutral (Trade Packs); locksmiths are the first trade and the marketing focus.
