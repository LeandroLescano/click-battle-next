# Room analytics

## Goal

An operator needs to see whether a saved room got as far as a completed game, how many got a rematch and how much history lacks a recorded exit. Individual client events count players and cannot answer those questions.

## Stories and acceptance

- Compare rooms with at least one finished game to all saved rooms. Compare rooms with at least two games to rooms with at least one game. Show the base counts, show an em dash for an empty denominator and separate missing exits from duration.
- Group data by local room creation day. Include a zero for dates with no saved rooms in short periods. Use the same boundaries as the date fields, support inclusive one-day, 7, 28 and 30 day windows, and make the previous equivalent window easy to select. Never issue a full-history query to recover from a malformed date.
- Long history must avoid quadratic grouping. Keep historical rows with missing counts out of statistics that require those counts. A delayed or failed read must never be presented as a successful zero, nor replace a newer selection.
- Retain current authorization, current live count, historical breakdowns and the table. Avoid extra reads of live rooms or design feedback on each filter change. Use only the data already saved.

- Keep the operator list out of source control. The default must accept only the verified administrator claim. During migration the server may grant access to explicitly configured verified addresses. Disabling an account must invalidate access on the next check, even before its ID token expires.
