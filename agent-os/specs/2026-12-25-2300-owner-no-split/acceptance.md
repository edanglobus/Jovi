# Acceptance: no split when the owner does the job

- [x] Given Olive (owner) on a $200 job, cash to her, a $40 part she paid, when she closes it, then the business share is
      $200, hers is $0, the percent is 0, the money and the part count as the business's, and the balance doesn't move
- [x] Given a job percent, a job type percent or her own percent, then the same
- [x] Given a tech on the job and the owner closes it for them, then the split is as before
- [x] Given the split preview, then it says the same as the close; given the tech share preview, then 0% at any typed percent
- [x] Given an owner on booked work, then Insights expects the whole price for the business, and their own month says 0%
- [x] Given the phone's preview or closed job with no split, then "Customer paid" and "Goes to the business" show, never
      "You keep" or "You give the business", and the title is "Job closed"
- [x] Given the web's preview with no split, then one line "Goes to your business" and "No split: all of it goes to the business."
- [x] Given the web's Money of a done job with no split, then no share and no "You give" line shows
- [x] Given an owner of another business who is a tech here, then the split is as before

## Permissions

No change: the close needs `job.close` as before. `tech_owns` is not in any answer of the API.
