# Acceptance: invite a phone in any country

- [ ] Given a country and a number as written at home, then it is saved with the country code and
      without the leading 0; where the 0 is a part of the number (Italy) it stays
- [ ] Given a US number, then nothing changes: `718-555-0142`, saved as `+17185550142`
- [ ] Given a pasted `+972…` or `00972…`, then the field shows +972 and the rest of the number
- [ ] Given the phone app, when the code is pressed, then a list opens; "isr" and "972" both find
      Israel, and a press picks it and closes the list
- [ ] Given the web, then the code is a list the keyboard can use, named "Country code"
- [ ] Given a number typed first, when another country is picked, then the number stays
- [ ] Given an Israeli number in the invite, when it is sent by WhatsApp, then the API gets
      `+972501234567` and `wa.me/972501234567` opens
- [ ] Given a waiting invite to an Israeli phone, when it is opened, then the field shows +972 and
      the number
- [ ] Given Create account with a country picked and no number, then the phone counts as left empty
- [ ] Given a tech with no phone, when they join, then the team shows no phone, never the invite's
- [ ] Given the Join sheet, then it shows the person's own phone; the one they give or confirm is
      saved, an empty field changes nothing, and a bad one is said on the field
- [ ] Given a second open link to where the tech's invite went, when the tech is turned off, then it
      stops working
