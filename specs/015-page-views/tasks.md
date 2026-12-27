# Verification checklist

- [x] Add navigation deduplication, referrer handling and tests with synthetic invitations.
- [x] Send one view per screen in the analytics adapter. Keep event order when a child starts measurement early.
- [x] Cover client transitions, reloads, history and the solo challenge in Playwright.
- [x] Check off-site blocking and a simulated production queue, then document the Analytics property setting.
- [ ] Confirm the published tag and property using a debug session after rollout.
