# Move every account to the company (before production)

Edan, 2026-12-27: before production opens, every account sits under a company email. This is the
plan only, nothing has moved. Rows B881 to B883 in `backlog.md`, part of the gate in `roadmap.md`.

This repo is public: never write an email, account number or key here. Edan keeps the private list
(who logs in, who pays, where the recovery codes are) in a password manager.

## Rules for every move

- **Change the owner, not the thing.** Where a service has members, add the company login as owner,
  check it works, then remove the old one. Project ids, keys and addresses stay as they are
- One service at a time, then a test deploy to dev (or a test email, or a phone build) before the next
- The pilot runs on dev with real customers: a backup first, and not during the working day
- 2-step login on each, two owners or saved recovery codes, so one lost phone can't lock us out
- New things for production (B880) are opened under the company from the start, never moved later

## The order

1. **Final name and domain** (Edan). Everything below hangs on it; the servlex.app name may change
2. **Company mailbox** on that domain with 2-step login. A real mailbox, not only forwarding: resets and
   codes land there. Keep its own reset path outside the domain. One Google Workspace seat gives the
   mailbox and the Google organization of step 3 together; Cloud Identity Free has no mailbox
3. **Google Cloud** organization on the domain, then move the projects (B883)
4. **Cloudflare**, then **Resend**
5. **Supabase**, then **Expo**, **Sentry**, **Vantage** and **Figma**
6. **GitHub** to a company organization on the Team plan, and private, together (B882)
7. **Apple** and **Google Play**: the login email now, the company as the seller once it is registered

## Each account

"Not known" means Edan checks it as the first step of B881.

| Account        | Today                                                                                 | Move                                                                                              | What can break                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google Cloud   | Project Gmail. Dev, staging, prod in no organization; the Maps key project in another | New organization, then dev first, prod last. Going back needs Google support                      | A new organization blocks sharing outside it by default: `allUsers` on Cloud Run (the public API and web) needs an exception **before** the move, or an apply fails |
| Google billing | Project Gmail, paid in ILS                                                            | Add the company login as billing admin, then the company card                                     | An unlinked billing account stops dev. Budgets and the Vantage cost export                                                                                          |
| Search Console | The Google login that verified the domain                                             | Add the company login as owner                                                                    | Only a verified owner can make a web address mapping                                                                                                                |
| Cloudflare     | Bought by Edan, login not known                                                       | Add the company login to the account. Avoid moving the domain to another account                  | A move takes the domain only: DNS, support forwarding and settings are made again, and it is then locked for 30 days                                                |
| Resend         | Not known                                                                             | Company login as owner                                                                            | The sender records and the key: log in codes stop. Send a test code after                                                                                           |
| Supabase       | Not known. Dev on Pro                                                                 | Company login as owner of the same organization                                                   | Access tokens in GitHub belong to a person: make new ones first. A project moved to another organization keeps its address and keys, but it can't be undone         |
| Expo           | Account `jovi.app`, project `jovi-app`                                                | Company login as owner                                                                            | `owner` in `app.json`, the robot token in GitHub, phone signing keys and push                                                                                       |
| Sentry         | Not opened yet (B860)                                                                 | Open it with the company email if that exists by then                                             | Nothing                                                                                                                                                             |
| Vantage, Figma | Not known                                                                             | Company login as owner                                                                            | The cost export; the Figma file link and Claude's access                                                                                                            |
| GitHub         | Edan's personal account, public repo                                                  | Company organization (B882)                                                                       | See below                                                                                                                                                           |
| Apple          | Edan's own membership, as an individual                                               | Email now. To the company through Apple's form: needs a registered company and its D-U-N-S number | The seller name, and builds while Apple checks. Ask Apple in writing that the team id, app and push key stay                                                        |
| Google Play    | None                                                                                  | Open it as the company, if Android is wanted                                                      | Nothing. Also needs the D-U-N-S number                                                                                                                              |
| Claude         | Edan's account                                                                        | Decide apart: this project, its history and the scheduled work live in it                         | The token of the AI review, access to the new GitHub organization                                                                                                   |

## GitHub (B882)

Edan's own account stays: a person's account joins the company organization, only the repo moves.

- **Before**: Google trusts this repo's owner by number (`infra/terraform/bootstrap`). Let it accept the
  new owner id and name first, or every deploy is refused
- **With it**: names written in the code (`CODEOWNERS`, `code_repository` in `envs/`, the autopilot
  skill); the Claude GitHub App and Expo on the new organization; secrets, environments, required checks
- **Private turns off two things**:
  - On Team, a private repo has no "required reviewer" on an environment, so the approval before a
    prod deploy is gone. Then only Edan may merge into `main`, by a rule, or we decide on another lock
  - `backup-code` reads the repo without a login. It needs a read-only token first (`infra/README.md`)
- **Cost**: Actions is free on a public repo and has a monthly allowance on a private one. Measure our
  use first: we run many checks
- Before going private nothing is safer than now: whatever was public may have been copied

## Only Edan can do

1. Choose the final name and buy the domain
2. Open the mailbox, turn on 2-step login, keep the recovery codes, and approve its price
3. Log in to each account above, say who owns it, and accept each owner change
4. Approve GitHub Team and the price of Actions on a private repo; create the organization; press Transfer
5. Register the company (with the accountant) and get the D-U-N-S number, for Apple and Google Play

A registered company is not needed for steps 1 to 4. Apple and Play can stay as they are until it
exists, unless Edan wants the company as the seller from the first day.

Sources, checked 2026-12-27:
[GitHub environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments),
[GitHub transfer](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository),
[Google moves](https://docs.cloud.google.com/resource-manager/docs/handle-special-cases),
[Google organization defaults](https://docs.cloud.google.com/resource-manager/docs/secure-by-default-organizations),
[Supabase](https://supabase.com/docs/guides/platform/project-transfer),
[Cloudflare](https://developers.cloudflare.com/registrar/account-options/inter-account-transfer/),
[Apple](https://developer.apple.com/help/account/membership/updating-your-account-information/).
