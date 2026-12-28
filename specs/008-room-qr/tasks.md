# Implementation checks · invitation by QR

- [x] Build and test a URL that discloses only the room path and the fixed attribution code.
- [x] Add the lazy-loaded local encoder and the test-only decoder. Validate both lock files.
- [x] Add the localized dialog controls, loading and recovery states. Keep link sharing and settings accessible.
- [x] Carry the fixed attribution value through the normal entry flow. Count only confirmed membership.
- [x] Decode the displayed code in a browser test and open it as an independent guest. Test locked rooms, cancellation, failure, keyboard access and small screens.
- [x] Verify the type check, lint, translation coverage, unit tests and browser matrix. Check that the initial public bundle excludes the encoder.
- [ ] After release approval, confirm scans with two physical devices in an isolated deployment.
