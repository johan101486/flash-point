# Firestore Security Specification — Flash Point Game Sessions

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document under `/users/{userId}` can only be read, queried, updated, or deleted by the verified Google user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **No Cross-User Scraping**: `allow list` on `/users/{userId}/sessions` explicitly checks `resource.data.ownerId == request.auth.uid` as well as path `userId == request.auth.uid`. Root `/users` listing is denied.
3. **Anti-Shadow Fields & Value Poisoning**: Every `create` and `update` calls a standalone `isValid[Entity]` helper verifying exact required/allowed keys, strict types, regex ID checks, enum allowlists, and numeric/string/array bounds.
4. **Immutable Identity & Timestamps**: `ownerId`, `sessionId`, `sourceRoomId`, `mode`, and `createdAt` never change after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. **Terminal State Locking**: Once a session summary reaches `phase == 'finished'`, progress updates and snapshot overwrites are blocked—only `title` rename (and `updatedAt`) or `delete` are permitted.
6. **Parent-Child Atomicity**: Snapshot writes under `/users/{userId}/sessions/{sessionId}/state/current` require `getAfter()` on the parent session confirming existence, matching `ownerId`, and (on update) non-finished phase.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-user read**: User B attempts `get /users/userA/sessions/sess-1`.
2. **Unverified email write**: User A with `email_verified: false` creates `/users/userA/sessions/sess-1`.
3. **Spoofed ownerId**: User A creates `/users/userA/sessions/sess-1` with `ownerId: "userB"`.
4. **Shadow field on create**: User A adds `isAdmin: true` to a session summary.
5. **Oversized title**: User A sets `title` to a 61+ character string.
6. **Poisoned ID variable**: User A writes `/users/userA/sessions/bad$id!!` failing `^[a-zA-Z0-9_-]+$`.
7. **Invalid enum**: User A sets `mapId: "volcano"` or `phase: "hacked"`.
8. **Forged timestamp**: User A sets `updatedAt` to a client clock timestamp instead of `request.time`.
9. **Mutating finished outcome**: User A attempts to change a `phase: 'finished'` session back to `phase: 'playing'`.
10. **Mutating finished snapshot**: User A attempts to overwrite `/state/current` when the parent session is `finished`.
11. **Unbounded array / blob**: User A writes `room.players` with 7 entries or `room.eventLog` with 120 entries.
12. **Orphan snapshot / wrong stateId**: User A writes `/state/backup` or writes `/state/current` without a parent session document.
