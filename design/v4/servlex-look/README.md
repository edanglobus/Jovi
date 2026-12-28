# The Servlex look, every screen (approved 2026-12-28)

**The look to build from.** The product owner approved it for the whole app on 2026-12-28. It wins over every other folder in `design/`
where they show the same screen. Until a page is rebuilt, the app still looks like `../app-2026-12-28/`.
Plan and rows: `agent-os/specs/2026-12-28-1400-servlex-look`.

Figma page 11, section [523:36](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=523-36), about 100 frames. Read Figma for exact
values; the pictures here are smaller. Names, numbers and addresses are made up.

| Picture                             | Shows                                                                        |
| ----------------------------------- | ---------------------------------------------------------------------------- |
| `1-smart-fields.webp`               | New job, Find and Add an expense: fields that finish themselves              |
| `2-web-uses-its-width.webp`         | Web Today with the team, New job beside the day, Find                        |
| `3-owner-does-jobs.webp`            | The owner takes a job, an offer from another business, a business of one     |
| `4-day-that-feels-alive.webp`       | Morning, swipe a job, no jobs ahead, a night job, midnight                   |
| `5-offers.webp`                     | Offers to a tech and what goes wrong; the owner on a busy day                |
| `6-jobs.webp`                       | Jobs, calendar and the job page of the owner                                 |
| `7-money.webp`                      | Money, settle up, expenses, invoices, estimates, insights                    |
| `8-the-business.webp`               | Me, customers, team, inventory, price list, settings, notifications, help    |
| `9-tech.webp`                       | The tech's jobs, job page, close, parts, money, van, Me                      |
| `10-log-in-and-customer-pages.webp` | Welcome, log in, join; estimate, invoice and receipt as the customer sees it |
| `11-empty-and-error.webp`           | First day, nothing here, no connection, not found, did not load              |
| `12-empty-and-error-web.webp`       | The same on the web                                                          |
| `13-dark.webp`                      | Four phone screens in Dark                                                   |
| `14-web.webp`                       | The other web pages                                                          |

## Rules

- **Phone**: a 34 px bold title, grouped lists with 16 px corners on `#F2F3F7`, bottom sheets, light blue pills, a floating tab bar with four
  tabs and a round blue plus
- **One color per step, the same everywhere**: Needs a tech orange, Waiting gray, Accepted blue, On the way purple, Arrived teal, Done green,
  late red. The word is always there too. On the web a step is a solid cell
- **The Servlex touch**: one slim blue card on Today. The logo in it is the day's progress, and it says the one most urgent thing. A job's steps
  are a thick line whose dot is the next step. A full blue page only for a closed job, welcome and log in
- **Today**: urgent first, done last, each job once. Three jobs a step, then "Show N more". No colored lines beside jobs
- **The day ends at 00:00** in the business's time zone. Bax is on Today only when no jobs are ahead. A job that comes in at night takes his
  place, and at midnight the next day starts. He is also on First day, Help and Page not found, nowhere else
- **Offers**: one card each, side by side, the soonest first. A clash is said before the press
- **The owner does jobs too**: "I'll take it" is last in every list of who can go, and the owner's own job has no split
- **Web is not a wide phone**: it shows two things together (jobs and the team, the form and the day). The phone asks one thing at a time
- **Customer pages** carry the business's name and a black button, no Servlex blue
- Pictures in empty and error pages, one main button, and what still works

## Where the build differs from the picture

- **Before a tech accepts they see the town and the distance**, never the street or the customer (`v0-acceptance.md`)
- **A background a person picked** (`../backgrounds/`) stays behind the cards. The pictures show the default, Clean
- **Log in** has the full blue page and no Bax. This replaces `../bax/` web log in
- "What a customer said" needs reviews in the app, and there are none. It is left out until they exist
- Inventory, Invoices, Price list, Expenses, My van and stock parts show the look only. They are not approved to build

Not drawn yet: import, compare months, the web for techs, the web in a phone's window, emails, the web for an owner with no techs.
Not seen yet: a real iPhone, large text, right to left.
