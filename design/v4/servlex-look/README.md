# The Servlex look, every screen (approved 2026-12-28)

**The look to build from.** The product owner approved it for the whole app on 2026-12-28. It wins over every other folder in `design/`
where they show the same screen. Until a page is rebuilt, the app still looks like `../app-2026-12-28/`.
Plan and rows: `agent-os/specs/2026-12-28-1400-servlex-look`.

The designs were finished the same day: 26 more screens and the colors on the other pages.

Figma page 11, about 150 frames. Read Figma for exact values; the pictures here are smaller. Names, numbers and addresses are made up.
Where a screen is in two sections, the later one in this list wins:

- [523:36](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=523-36): the first set
- [535:36](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=535-36): the 26 screens added later
- [544:36](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=544-36): the colors of Today on the other pages, and two offers
- 541:36 was refused: blue cards, numbers and tiles on every page. Don't build from it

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
| `15-web-owner-alone.webp`           | The web for an owner with no techs                                           |
| `16-web-techs.webp`                 | The web for techs                                                            |
| `17-import.webp`                    | Import jobs from a file, step by step                                        |
| `18-compare-months.webp`            | Two months side by side on the web                                           |
| `19-compare-phone-and-browser.webp` | The same on the phone, and the web in a phone's window                       |
| `20-emails.webp`                    | What a customer gets by email                                                |
| `21-today-colors-phone.webp`        | Jobs, Money, Customers, Team, Inventory, Me and the tech's pages, in color   |
| `22-today-colors-web.webp`          | The same pages on the web                                                    |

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
- **Other pages keep their layout and take only the colors.** A section title has the color of what it holds: blue is coming up, teal is happening
  now, green is done or fine, orange needs you, red is late or not paid, gray waits. A pressed filter takes its color too. The icons in Me are
  white in a round color. No blue card, day numbers or color tiles outside Today: the product owner refused that ("You took it too far")
- **Offers**: one card each, side by side, the soonest first. A clash is said before the press. A job someone else took says "Taken" and
  leaves after 3 seconds, not while a finger is on it. With no price yet it says the percent and the usual range
- **The owner does jobs too**: "I'll take it" is last in every list of who can go, and the owner's own job has no split
- **Web is not a wide phone**: it shows two things together (jobs and the team, the form and the day). The phone asks one thing at a time
- **Customer pages** carry the business's name and a black button, no Servlex blue
- Pictures in empty and error pages, one main button, and what still works

## Where the build differs from the picture

- **Before a tech accepts they see the town and the distance**, never the street or the customer (`v0-acceptance.md`)
- **Appearance keeps everything it has** (Edan, 2026-12-28): Light, Dark, Same as phone and every background of `../backgrounds/`, on phone and web. A
  picked background stays behind the cards. The pictures show the default, Clean, whose page color is new (`servlex` in `@jovi/tokens`)
- **Dark** keeps its light blue main button with dark words, as every background has it. A few colors are a little darker or lighter than drawn, to pass AA
- **Log in** has the full blue page and no Bax. This replaces `../bax/` web log in
- "What a customer said" needs reviews in the app, and there are none. It is left out until they exist
- Inventory, Invoices, Price list, Expenses, My van and stock parts show the look only. They are not approved to build

Not drawn yet: the first day of Inventory.
Not seen yet: a real iPhone, large text, right to left.
