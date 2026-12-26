# Invitation by QR from a waiting room

**Product surface** · Web lobby in Classic Speed and Reaction. Local candidate, 2026-12-26.

## Player outcomes

1. A host waiting for the first opponent can show a QR code to someone nearby without signing up, granting camera access, using the clipboard or uploading the room URL.
2. A second player can scan it with a device camera and follow the same guest or account flow as a normal room visit. A locked room asks for its password. A QR image never contains a password.
3. The host can switch back to sharing a link, close the prompt, reopen the code and change settings. Once a second player joins, the prompt disappears and play can start immediately.

## Acceptance

- Opening a room alone does not download a QR encoder or display an advertisement. Only a request to show the code loads the encoder.
- The displayed code is readable at 320 CSS pixels, on a short landscape screen and on desktop in either theme. It uses a high-contrast square and a clear margin.
- An unavailable encoder offers a retry and a working link action. Keyboard and assistive technology users can use all alternatives. UI strings ship in English, Spanish and Portuguese.
- The code identifies the current room, does not inherit query strings or fragments, grants no special rights and cannot bypass the password prompt.
- A QR display is distinct from a successful join. Local diagnostics and aggregate measurement do not include the URL, player, room ID or credentials.

## Success measure

Compare shows, completed entries attributed to QR and first two-player rooms by mode after release. An entry is counted only after the normal membership write succeeds. With current volume, report counts and date ranges. Do not infer a causal uplift from a short run.
