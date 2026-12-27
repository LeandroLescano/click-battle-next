# Page views across internal navigation

A player can open the guide, try the speed test, enter the lobby and join a room without reloading the document. Count each visited screen once so a navigation report still makes sense when a session starts on a public page.

## Acceptance

- Emit one page view when the site is opened. Count subsequent pathname changes, including history navigation, and skip repeated renders, changes of language, hash fragments and query-only updates.
- A move from one room to another counts twice even though both locations are reported as `/game`. Never include a room key, invitation query, account, fragment or chosen name in view parameters. The previous reported screen is the next referrer. For an external referrer use only its origin.
- Preserve campaign attribution on entry and count the first page view before site interaction events even if a child component mounts first.
- Keep the existing production-only check. Local and preview tests must work without a network call to an analytics provider. A blocked SDK cannot prevent a visit or a game.
- Keep browser-history measurement in the Google property disabled when these views are deployed. Document the check for any change of property.
