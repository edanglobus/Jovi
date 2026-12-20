# Acceptance: tech balance title while balances load (B289)

Olivia is Key Pro's owner. Mike has a name; Dani was erased (null name, B283). Each line is one
node test of the money view-model (`owner-balances.ts`).

## Title

- [x] Given balances still loading, when Olivia opens Mike's balance, then there is no title (the loading state card shows) and nothing says "Removed person"
- [x] Given balances failed or offline with nothing read, when Olivia opens Mike's balance, then there is no title and nothing says "Removed person"
- [x] Given balances loaded with Mike's row at -$180.00, when Olivia opens Mike's balance, then the title reads "Mike owes you"
- [x] Given balances loaded with Dani's row (null name) at -$416.50, when Olivia opens Dani's balance, then the title reads "Removed person owes you"
- [x] Given balances loaded with no row for Mike, when Olivia opens Mike's balance, then the title is empty, not "All settled with Removed person"

## Permissions

- No change: only someone with `balance.view_all` opens another tech's balance (`techScreenAsk`);
  business A's rows never show on B. No route, access or data change

## Money edge cases

- [x] Given balances loaded with no row for Mike, when Olivia opens Mike's balance, then the amount is $0 and Close week does not show
- Loaded rows keep their cents and sign; Close week still shows only for `settlement.manage` and a balance not 0

## Out of scope

- A name for a tech with no row (needs a contract change)
- Loading words on other screens
