# Implementation plan

Use a local calendar module for validation, inclusive bounds and adjacent windows. Use calendar days, including in time zones with a daylight saving transition. Replace the old chart series that averaged two different totals with separate room, game and rematch series. Limit dense charts to one year. Keep player density blank where there is no positive player count. Separate successful, pending and failed reads in the UI.

Verify the Firebase ID token on the server, including revocation and disabled accounts, before mounting the dashboard. Accept a project-issued clickBattleAdmin claim or, during migration, a verified email explicitly configured in the server environment. Keep addresses out of source and client chunks. This controls the dashboard only. Data access still requires separate Firestore rules for installed clients.

Test with deterministic local date inputs and anonymized in-memory rooms. Use Firebase emulators for access, filter changes and synthetic cohorts. Label the data source and denominators directly in the dashboard. Neither client counts nor saved rooms are all unique visitors.
