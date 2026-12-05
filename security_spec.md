# LearnMate Firestore Security Specification (Phase 0)

## 1. Data Invariants

1. **Identity & PII Isolation**: A `/users/{userId}` document contains PII (`email`) and may only be read, created, updated, or deleted by the verified authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`). No blanket `isSignedIn()` reads or collection-level listing of `/users` are allowed.
2. **Master Gate**: Every subcollection document under `/users/{userId}/practiceSessions/{sessionId}`, `/users/{userId}/codingSubmissions/{submissionId}`, and `/users/{userId}/topicMastery/{topicId}` requires the parent `/users/{userId}` document to exist (`exists(...)`) and belong to the verified caller.
3. **Immutable Historical Records (Terminal State Locking)**: Completed `practiceSessions` (`status == 'completed'`) and `codingSubmissions` are append-only evidence records; updates are unconditionally denied (`allow update: if false;`).
4. **Immutable Ownership & Temporal Integrity**: `uid`, `userId`, `topicId`, `subjectId`, and `createdAt` cannot be modified after creation. All `createdAt` and `updatedAt` fields MUST equal `request.time`.
5. **Bounded Volumetric Limits**: All strings enforce explicit `.size()` ceilings matching `firebase-blueprint.json` (e.g., `code <= 8000`, `displayName <= 120`, `email <= 254`, `reviewSummary <= 500`), all IDs match `^[a-zA-Z0-9_\-]+$` with `<= 128` chars, and all arrays are strictly bounded to `<= 10` string items.
6. **Zero Shadow Fields / Strict Key Allowlisting**: Every `create` verifies `keys().hasAll(...) && keys().hasOnly(...)`. Every `update` wraps the entire block in `isValid[Entity](incoming())` and explicitly allowlists mutated keys with `incoming().diff(existing()).affectedKeys().hasOnly(...)`.
7. **Secure List Queries**: Every `allow list` validates `resource.data.userId == request.auth.uid` on the server side rather than trusting client-side filters.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **PII Cross-User Read**: Authenticated User B attempts `get` on `/users/userA`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts `create` on `/users/userA`.
3. **Identity Spoofing on Create**: User A attempts `create` on `/users/userA/practiceSessions/s1` with `userId: "userB"`.
4. **Shadow Field Injection (Create)**: User A sends valid `LearnerProfile` plus ghost field `role: "admin"` or `isAdmin: true`.
5. **Shadow Field Injection (Update)**: User A updates `/users/userA` with `affectedKeys` including `uid` or `createdAt` or ghost field `credits: 999`.
6. **Orphaned Subcollection Write (Master Gate)**: User A attempts `create` on `/users/userA/practiceSessions/s1` when `/users/userA` does not exist.
7. **Terminal State Mutation**: User A attempts `update` on `/users/userA/practiceSessions/s1` to inflate `assessmentLevel` from `"Getting Started"` to `"Demonstrated Understanding"`.
8. **Coding Submission Tampering**: User A attempts `update` on `/users/userA/codingSubmissions/c1` to change `allPassed` from `false` to `true`.
9. **Resource Poisoning (Oversized ID)**: User A attempts `create` with a 200-character or punctuation-poisoned document ID (`../../admin`).
10. **Value Poisoning (Oversized Code / Mastery Score Out of Bounds)**: User A sends `masteryScore: 999` or `code` > 8,000 characters on update/create.
11. **Array Poisoning**: User A sends `activeMisconceptions` with 15 items or non-string first element `[123]`.
12. **Client Timestamp Forgery**: User A attempts `create` or `update` with a backdated client timestamp (`createdAt != request.time` or `updatedAt != request.time`).
