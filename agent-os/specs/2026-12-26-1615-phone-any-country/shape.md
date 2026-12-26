# Shape: invite a phone in any country

Asked by Edan on 2026-12-26: "i want that the whatsupp invite will work for any phone not just
americans", and after looking at an invite with no number: "so lets do it that we insert the number
on the app but we support all not just americans".

A number was read as a US one unless `+` and the country were typed. An iPhone's phone keypad hides
`+`, and `050-123-4567` was refused.

## What changes

- **Country code in the phone field**: `+1` with a small arrow sits before the number. The phone app
  opens a list of all countries with a search; the web opens the browser's own list
- **Numbers as people write them at home**: with Israel picked, `050-123-4567` is `+972501234567`
- **A whole number pasted** (`+972…`, `00972…`) picks its country by itself
- **Where**: the invite (phone, web, setup), for WhatsApp and text, and Create account, where an
  invited tech abroad types their own phone

## The invite's phone is not the tech's phone

Edan, the same day: "the whatapp link that where the tech get the invite can be a different phone from
the one the tech is working with".

- Joining never compared numbers and still does not: the link alone lets a person in, once, for 7
  days, on any device
- Until now a tech with no phone got the invite's one as their own. No more
- The Join sheet shows the person's own phone to confirm, or an empty field to give it (optional).
  It is one phone per person, so all their businesses see the change
- Turning a tech off closed open invites to the tech's phone. Now it also closes those to the phone
  or email their own invite went to, so a second link can't let them back in.
  When two people share that phone, the other one's open invite closes too: the one who left can read
  it. The owner sends a new link

## Choices (Claude's, easy to change)

- It starts at `+1`: the pilot is in the US
- The field still gives one text (`+972 50-123-4567`; a US number stays `718-555-0142`), so forms and
  the API change nothing. Any other phone field gets the list with one prop
- Country names are in English, like the rest of the app
- A number abroad is checked for its length only (8 to 15 digits with the country)

## Out of scope

The phone of a customer or of the business: they still take another country with a typed `+`. Deleting an account
still clears every invite to a phone that person's invites went to, also one waiting for somebody else.

## App size

The country list, its sheet and the joining field add about 15 KB, and that night's other screens had
used up the room: `bundle-limit.json` goes from 5,930,000 to 6,000,000 bytes, the documented way.
