# Implementation

Keep the monotonic deadlines and the three-second countdown. Track tab visibility and page exit only for this standalone test. Clear active deadlines before changing the phase so delayed callbacks cannot finish the abandoned attempt. Use the existing anonymous analytics adapter and fixed action values.

Keep the control in the tab order during preparation. Handle activation explicitly while announcing that it is disabled. Preserve the normal focus order in the result view. Use the existing clock tests and isolated Playwright pages, including short screens in all three languages. No changes to multiplayer timing, database writes or scores.
