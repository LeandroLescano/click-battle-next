# Entry implementation plan

Use the existing local logo, Tiny5 and Handjet, design tokens and controls. Server render the first-visit view in the existing home route. Disable actions that depend on authentication until Firebase resolves. Keep public navigation reachable even if scripts never load. Preserve the lobby layout for returning players.

Use a shared form for guest entry from home and from an invitation, and the same provider buttons for optional sign-in from the profile and ranking. Keep authentication, account switching and profile persistence inside the existing web adapters. Save guest names on the Firebase identity. Treat the browser cache as optional. Do not migrate accounts or change Firebase rules to release this UI.

Cover keyboard and touch targets, viewport changes, language switching, reduced motion, anonymous retries, existing provider accounts, fresh and cancelled invitations and sign-out. Verify aggregate-only event parameters in the local environment. Repeat release checks on isolated preview before develop.
