# Workflow map and open questions

From Figma page "07 Workflow Map" (2026-12-13), picture: [workflow-map.png](workflow-map.png).
Each step is marked by what existed **before** the gap review: ✅ exists, ⚠ partial, ❌ missing.
Every ⚠ and ❌ step now has screens tagged **NEW** (see `../INDEX.md`). 42 steps: 10 existed, 11
were partial, 21 were missing.

## Owner (phone + web, can also take jobs)

1. ❌ Sign up and business setup → web setup steps 1-3, trade packs
2. ⚠ Invite team and set roles → Team & roles, permissions matrix, invite modal
3. ❌ Customer calls in → Calls & numbers (ring order, hours, voicemail, missed-call text-back)
4. ✅ Create job (phone sheet, web drawer)
5. ✅ Offer or assign a tech
   - Decision: tech accepts in time? No → ❌ Offer expired alert (web + phone push)
6. ✅ Watch the job live (Today, Dispatch board, Calendar)
   - Decision: problem on the job? Yes → ❌ Reschedule, cancel, no-show, technician cancelled
7. ✅ Job closed and paid
   - Decision: paid in full? No → ❌ Unpaid invoices, partial payment, refund
8. ⚠ Settle with techs → Pay run approve, payout history
9. ⚠ Reports on phone and web → owner phone dashboard (default, loading, empty, error)
10. ❌ Customers and history → customers list, detail, merge duplicates (web + phone)

## Dispatcher (web only, no money pages)

1. ❌ Log in on web → web log in, forgot password (SMS code)
2. ✅ Dispatch board → ✅ Assign job
   - Decision: tech cancels? Yes → ❌ Reassign alert
3. ❌ Notes and activity log → job notes, activity log
4. ❌ Search anything → ⌘K command palette
   - Decision: opens payroll? → ❌ No access page
5. ❌ Session expires → re-login modal that keeps the page

## Technician (phone only, can work for several businesses)

1. ✅ Invited → joins
2. ❌ Home after login → home on a job, between jobs, offline; round + for New job
3. ✅ Gets a job offer
   - Decision: accepts in time? No → ❌ Offer expired screen
4. ✅ On the way (customer gets an SMS)
   - Decision: customer home? No → ❌ Customer not home, no-show sheet
5. ⚠ Work, estimate, notes → estimate build and waiting, notes thread
6. ✅ Parts and photos
   - Decision: paid in full? No → ❌ Partial payment, needs another visit
7. ⚠ Earnings and disputes → dispute a line, documents, expenses with receipt
8. ❌ Availability and time off
9. ⚠ Offline and sync conflict
10. ❌ Login & security → SMS only, add password, password set; forgot password done

## End customer (no app: SMS + mobile web in the business's name)

1. ⚠ Calls the business → call routing, missed-call text-back
2. ⚠ Booking confirmed by SMS → SMS thread
3. ❌ On the way + live tracking → tracking page, link expired
4. ❌ Approves an estimate → estimate approve page
   - Decision: how does he pay? Card → ❌ pay link (V2); cash stays the default
5. ⚠ Gets a receipt → receipt page + PDF
6. ⚠ Review request → rating page
   - Decision: 4-5 stars? No → ❌ private note to owner + owner alert; yes → Google review

## Summary and open product questions

Open questions are product decisions for the product owner. No screen waits on them; build with
the default in brackets and keep the rule in one place so it can change.

| Flow                           | Role                    | Platform           | Before | Screens added (NEW)                                                                                                                                                                 | Open product question                                                                                      |
| ------------------------------ | ----------------------- | ------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Home after login, fast actions | Tech, Owner             | Phone              | ❌     | Home: on a job, between jobs, offline, owner; round + on every tab screen                                                                                                           | Which 4 quick actions for an owner who also works jobs?                                                    |
| Business setup and trade packs | Owner                   | Web + phone        | ❌     | Web setup steps 1-3; trade packs                                                                                                                                                    | Free trial length; who can create a business?                                                              |
| Team, roles and permissions    | Owner                   | Web + phone        | ⚠      | Team & roles, permissions matrix, invite; Me / Owner with "Take jobs myself"                                                                                                        | Final dispatcher permissions? Can an owner who takes jobs see other techs' prices? Can a tech create jobs? |
| Account access                 | All                     | Phone + web        | ⚠      | Forgot password (email/username → SMS code → new password → done), Login & security (phone + web), permission prompts, switch business, delete account, web log in, session expired | Web session length (12 h idle?) and phone (30 days?)                                                       |
| Customer calls and routing     | Owner, Dispatcher       | Web                | ❌     | Calls & numbers                                                                                                                                                                     | Masked calling in V0 or later? Which phone provider?                                                       |
| Offer expired, tech cancels    | Owner, Dispatcher, Tech | Phone + web        | ❌     | Offer expired (tech), offer expired alert, technician cancelled alert                                                                                                               | Offer timeout (10 min?), auto-send to the next tech?                                                       |
| Reschedule, recurring, no-show | Owner, Dispatcher, Tech | Phone + web        | ❌     | Reschedule, recurring drawer, customer not home, no-show sheet, needs another visit                                                                                                 | Trip fee for a no-show: yes, how much, who sets it?                                                        |
| Estimate on site               | Tech, Customer          | Phone + mobile web | ⚠      | Estimate build, waiting, customer approve page                                                                                                                                      | Signature needed, or one-tap approve is enough?                                                            |
| Notes, activity log, search    | Owner, Dispatcher, Tech | Phone + web        | ❌     | Job notes, activity log, ⌘K palette                                                                                                                                                 | Can techs see office notes about the customer?                                                             |
| Partial, unpaid, refund        | Owner, Tech             | Phone + web        | ❌     | Partial payment, unpaid invoices, refund modal                                                                                                                                      | Who can refund (owner only?), reminder schedule for unpaid?                                                |
| Pay run, disputes, payouts     | Owner, Tech             | Phone + web        | ⚠      | Pay run approve, dispute drawer, payout history, dispute a line, expenses                                                                                                           | Pay run weekly or per job? Dispute deadline?                                                               |
| Owner reports on phone         | Owner                   | Phone              | ⚠      | Dashboard overview (4 states), by technician, by area and costs                                                                                                                     | Definition of "best technician"; who enters vehicle costs?                                                 |
| Customers table                | Owner, Dispatcher       | Web + phone        | ❌     | Customers list, detail, merge, empty, long content                                                                                                                                  | Does a tech see the customer phone after the job is closed?                                                |
| Notifications                  | All                     | Phone + web        | ❌     | Inbox and settings (phone), panel and settings grid (web)                                                                                                                           | Quiet hours default; can a tech mute job offers?                                                           |
| Technician life                | Tech                    | Phone              | ❌     | Availability, time off, documents                                                                                                                                                   | Does time off block offers for all businesses?                                                             |
| Offline and sync               | Tech                    | Phone              | ⚠      | Home offline, sync conflict                                                                                                                                                         | Which side wins when office and tech edit the same job?                                                    |
| Customer pages                 | End customer            | SMS + mobile web   | ❌     | SMS thread, live tracking, estimate, pay link, receipt, review, link expired                                                                                                        | Link lifetime (7 days?); Google review link per business                                                   |
| System pages                   | All                     | Web                | ❌     | 404, no access, session expired                                                                                                                                                     | none                                                                                                       |
