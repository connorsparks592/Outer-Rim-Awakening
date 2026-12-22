# Outer Rim: Awakening — Firestore Security Specification

## 1. Data Invariants
- A `CharacterProfile` at `/users/{userId}` can only be read, created, updated, or deleted by the verified authenticated user whose `request.auth.uid == userId`.
- `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
- Zero PII (`email`, `displayName`) is stored on `/users/{userId}`; PII lives exclusively in `/users/{userId}/private/account`.
- All arrays (`playerPos`, `discoveredDistricts`, `inventory`, `defeatedEnemies`, `lootedCrates`) are strictly size-bounded (`<= 64`).
- No blanket collection listing (`allow list`) is permitted on `/users` or `/users/{userId}/private`.

## 2. Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/userA`.
2. Unverified email user (`email_verified == false`) creating `/users/userA`.
3. Cross-user read: `userB` attempting `get` on `/users/userA`.
4. Cross-user write: `userB` attempting `update` on `/users/userA`.
5. Collection scrape: `userA` attempting `list` on `/users`.
6. Identity spoofing: `userA` creating `/users/userA` with `ownerId: "userB"`.
7. Ghost/shadow field injection: `userA` updating `/users/userA` with `{ isAdmin: true }`.
8. Oversized callsign poisoning: `userA` writing `callsign` with 200 characters (`> 16`).
9. Client timestamp tampering: `userA` writing `updatedAt` with a forged past timestamp (`!= request.time`).
10. Immutable field overwrite: `userA` attempting to alter `ownerId` or `createdAt` during update.
11. Unbounded array Denial-of-Wallet: `userA` writing 500 entries into `inventory`.
12. Cross-user PII snooping: `userB` reading `/users/userA/private/account`.
