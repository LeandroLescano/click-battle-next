# Guest-first entry

## Situation

A first visit presents a blocking sign-in dialog over the home page. It hides instructions, the public ranking and the solo test. The player cannot switch languages without getting past the dialog. A visitor following a game invitation also needs to know whether a permanent account is necessary. There is no clean measurement of attempts or completed guest entries today.

## Outcomes

- A visitor should understand both games, choose a name to play as a guest, use an existing provider, change language or try a solo test. Reading public pages requires no Firebase write or account.
- A returning player should land in the existing lobby, with the saved theme and their own profile. They should not have to re-enter their name.
- A room invitation must keep its destination while the visitor signs in. Joining a protected room still requires the normal password check.
- Errors preserve the entered name. Closing or blocking a popup must not lock out guest play. Identity changes must not reuse a name or scores belonging to another account.

## Acceptance

Render real headings and public links in the initial document. Keep a single primary guest action and an optional provider row. Make the form operable via Enter, properly labeled, narrow-screen friendly and readable in dark mode. Support English, Spanish and Portuguese. Keep analytics free of names, URLs containing room identifiers, raw errors and identity data.

Compare initial load and guest entry time locally. Compare starts, successful and failed entries by origin and method over equivalent date ranges after release. A measured increase in button clicks alone does not demonstrate more multiplayer games.
