# Navigation measurement plan

Use the existing analytics service and the pathname observed at the root session boundary. Let the application own page views and disable the page-load event in the Firebase Analytics configuration. All page metadata passes through the same URL and route filter as gameplay events.

Retain only the current pathname in memory for comparison. Do not send this key to a provider or persist it. For each committed screen keep the sanitized location and the previous location. Use the public route vocabulary for titles so slow metadata, alerts in a background tab and user names cannot corrupt the view.

Keep ad mount diagnostics in Sentry. For analytics, retain the size guard, delivery attempts and outcomes so a component mount alone does not generate a product event.

Exercise this with pure unit tests and Playwright on local Firebase emulators. Check the production bundle separately using intercepted Firebase configuration and the command queue before the Google tag. Confirm real delivery in DebugView after a coordinated deployment.
