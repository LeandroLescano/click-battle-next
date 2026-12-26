# Implementation plan

Use a monotonic clock and the local browser session, keeping room keys within the client and existing storage. Start only after a successful database write. Track the delay as a nonnegative number when ready, with a flag for 120 seconds, and allow these two numeric parameters in the analytics filter. Avoid adding any remote writes. Store the elapsed value with room history when available. Legacy history stays valid. Define missing and invalid values explicitly. No browser storage or analytics availability should be required for a round to start.
