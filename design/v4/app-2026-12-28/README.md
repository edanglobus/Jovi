# The whole app, as released 2026-12-28

The design pass over every page, web and phone. Approved by the product owner group by group on
2026-12-27 and 28, built in #1110, #1112, #1114, #1116, #1117, #1119, #1120 and #1121. These are the real screens
(78), copied from the app into Figma page "10 The app · release 2026-12-28" (471:36). Where an older folder
in `v4/` shows the same screen, **this one wins**. Older folders still hold states that are not here.

| Picture                               | Figma                                                                               | Shows                                                                          |
| ------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `1-calendar-and-jobs.png`             | [475:36](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=475-36)   | Calendar, Jobs list                                                            |
| `2-today-and-job-pages.png`           | [475:43](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=475-43)   | Today with every job under the step it is at, job pages                        |
| `3-money.png`                         | [475:55](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=475-55)   | Money and settling up                                                          |
| `4-customers-team-my-time.png`        | [475:66](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=475-66)   | Customers, Team, my week, month and schedule                                   |
| `5-insights-and-history.png`          | [475:79](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=475-79)   | Insights, one tech, compare months, history                                    |
| `6-notifications-and-settings.png`    | [477:36](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=477-36)   | The bell, notification switches, settings, help                                |
| `7-joining-import-customer-pages.png` | [475:100](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=475-100) | Log in, create account, join, import, and the emails and pages a customer gets |
| `8-small-sheets.png`                  | [475:116](https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=475-116) | Small sheets on the phone                                                      |

- Pictures are made by hand from whole sections, smaller than real size. Read Figma for exact values
- The layers are plain text and shapes, not linked to the file's components. For a component, read `packages/ui`
- Names, numbers and addresses are made up

Rules from this pass:

- Today lists every job once, under the step it is at. Web and phone use the same words
- No colored lines beside jobs in a list, and no pastel circles behind icons
- One blue main button on a page
- The app never says a tech's day is over
