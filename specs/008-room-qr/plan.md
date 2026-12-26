# Plan · invitation by QR

Use the current Headless UI dialog and the existing invite button. Offer a small secondary QR action in the waiting prompt and while the host is waiting alone. Keep the primary invite action unchanged. Use explicit parent state for the dialog view so it is reset on dismissal or room changes.

The browser builds a fresh same-origin URL from the room path and a fixed source value. The QR carries no temporary authorization. For a password-protected room the host shares the password separately. Use the current verification, navigation cleanup, room membership and telemetry code. Existing invitations remain compatible. The shared game rules, Firebase schema, iOS and Android apps do not change.

Render [qrcode.react](https://github.com/zpao/qrcode.react) locally only on demand. Show a load failure and retry button if the local chunk cannot be loaded. Use [jsQR](https://github.com/cozmo/jsQR) only in tests to decode actual rendered pixels. Do not log payloads. Analytics may use a fixed source value and outcome. Preserve the existing restriction to production for analytics delivery.

## Release

Use demo Firebase and two independent clients to exercise open and locked rooms. Verify light and dark, keyboard focus, narrow portrait and landscape, locale changes, repeated entry and closure on join. Before publishing, repeat on the branch preview with a separate Firebase project and use physical cameras on two phones. A public preview can share the production database. If needed, revert the QR commit. No migration or remote cleanup is needed.
