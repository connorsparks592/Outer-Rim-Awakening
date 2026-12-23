# Outer Rim: Awakening — Firestore Security Specification

## 1. Data Invariants
- A `CharacterProfile` at `/users/{userId}` can only be read, created, updated, or deleted by the verified authenticated user whose `request.auth.uid == userId`.
- `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
- Zero PII (`email`, `displayName`) is stored on `/users/{userId}` or `/timeTrialRuns/{runId}`; PII lives exclusively in `/users/{userId}/private/account`.
- All arrays (`playerPos`, `discoveredDistricts`, `inventory`, `defeatedEnemies`, `lootedCrates`) are strictly size-bounded (`<= 64`).
- No blanket collection listing (`allow list`) is permitted on `/users` or `/users/{userId}/private`.
- Each `/timeTrialLandspeeder/{userId}` and `/timeTrialSwoop/{userId}` record must match `request.auth.uid`, enforce `timeMs` between `15000` and `600000`, enforce `isPublic == true`, and only allow updates that preserve or improve `timeMs` (`incoming().timeMs <= existing().timeMs`).
- Public leaderboard list queries on `/timeTrialLandspeeder` and `/timeTrialSwoop` require `resource.data.timeMs >= 15000 && resource.data.timeMs <= 600000` and `request.query.limit <= 25` (single-field indexed on `timeMs`).

## 2. Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/userA`.
2. Unverified email user (`email_verified == false`) creating `/users/userA` or `/timeTrialSwoop/userA`.
3. Cross-user read: `userB` attempting `get` on `/users/userA`.
4. Cross-user write: `userB` attempting `update` on `/users/userA` or `/timeTrialSwoop/userA`.
5. Collection scrape: `userA` attempting `list` on `/users` or unbounded `list` on `/timeTrialSwoop` (`limit > 25`).
6. Identity spoofing: `userA` creating `/timeTrialSwoop/userB` or setting `ownerId: "userB"`.
7. Ghost/shadow field injection: `userA` updating `/users/userA` or `/timeTrialSwoop/userA` with `{ isAdmin: true }`.
8. Oversized callsign poisoning: `userA` writing `callsign` with 200 characters (`> 16`).
9. Client timestamp tampering: `userA` writing `updatedAt` with a forged past timestamp (`!= request.time`).
10. Immutable field overwrite: `userA` attempting to alter `ownerId`, `vehicleKind`, or `createdAt` during update.
11. Impossible speedrun / range tampering: `userA` submitting `timeMs: 500` (`< 15000`) or overwriting a better record with a slower `timeMs`.
12. Cross-user PII snooping: `userB` reading `/users/userA/private/account`.
