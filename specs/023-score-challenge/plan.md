# Plan

Use the five-second test already in the web app. Keep the duration and the score calculation unchanged. Use a short numeric fragment on the current site's test path and read it after hydration. Ignore unrelated fragments and avoid putting the link into a measurement. Keep the target for the lifetime of this visit so it cannot change during a round. A recipient can open another challenge in a fresh visit.

Keep all control state inside the result view. Place sharing outside the fast tapping area during play. Disable sharing through the existing lock and guard against duplicate requests. Record only the method and outcome for the action. Distinguish a visit arriving through a score link from a regular visit. Keep the sanitized route, page titles and canonical URL.

Check serialization, parsing, translation, focus, dimensions, guest access, share cancellation and fallback with local fixtures and stubbed platform APIs. Test one complete round from another browser context using a recorded challenge link. No real messages, remote players, clipboard or advertising services are needed.
