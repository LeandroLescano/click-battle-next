# First opponent

## Goal

A host needs to know that an invitation worked. An operator should be able to tell whether a live lobby found its second player quickly, without counting every round or sending the room link, player or room name to analytics.

## Acceptance

Measure a single wait, from confirmed creation until the host first sees two players, in a tab with a continuous observation. Carry it to existing saved-room history on the next successful round or recorded exit. Replays, rematches, lease refreshes and reloads must not restart the clock. A missing measurement is different from a zero-second wait. Show the size of the timed sample and the fraction that reached two within two minutes. Distinguish saved rooms from all creations.
