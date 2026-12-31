# Security Specification — The Hollow Confession Book

## 1. Data Invariants
1. **Default-Deny Baseline**: Every path not explicitly matched is denied for both reads and writes.
2. **Immutable Confessions**: Once created, a confession in `/confessions/{confessionId}` can never be updated by any user, including admins.
3. **Public Submission, Private Reading**: Anyone may `create` a valid confession document (so players can leave feedback without logging in), but only verified admins (`isAdmin()`) may `get`, `list`, or `delete` confessions.
4. **Strict Schema Enforcement**: Every field in `/confessions/{confessionId}` is strictly required, typed, size-bounded, and verified with `hasAll` + `hasOnly`. Shadow fields are rejected.
5. **Rating Integrity**: `rating` must be an integer `1..5` and `ratingLabel` must exactly match the canonical label for that rating.
6. **Temporal Integrity**: `submittedAt` and `createdAt` must strictly equal `request.time`.
7. **ID Poisoning Guard**: Single-document operations validate `isValidId(id)` (`<= 128` chars, `^[a-zA-Z0-9_\-]+$`).
8. **Email Spoofing Guard**: Admin email checks strictly require `request.auth.token.email_verified == true`.
9. **Admin Allowlist Integrity**: Non-admins cannot read, create, update, or delete `/admins/{userId}` documents (except reading their own doc to check status).

## 2. Dirty Dozen Adversarial Payloads
1. **Shadow field on confession create**: Add `isAdmin: true` alongside valid fields -> DENIED by `hasOnly`.
2. **Oversized name**: `name` of 81+ chars -> DENIED by `name.size() <= 80`.
3. **Blank/empty name**: `name: ""` -> DENIED by `name.size() >= 1`.
4. **Invalid rating float/out-of-range**: `rating: 6` or `rating: 3.5` -> DENIED by `rating is int && rating >= 1 && rating <= 5`.
5. **Mismatched rating & ratingLabel**: `rating: 1, ratingLabel: "I'm never sleeping again"` -> DENIED by exact pair helper.
6. **Oversized feedback**: `feedback` of 2001+ chars -> DENIED by `feedback.size() <= 2000`.
7. **Client-spoofed timestamp**: `submittedAt: Timestamp(2020-01-01)` -> DENIED by `submittedAt == request.time`.
8. **Poisoned document ID**: 1500-char ID or ID with spaces/symbols -> DENIED by `isValidId(confessionId)`.
9. **Unauthenticated read/list scrape**: Anonymous `get`/`list` on `/confessions` -> DENIED by `isAdmin()`.
10. **Non-admin authenticated read/delete**: Random signed-in user reading or deleting `/confessions/{id}` -> DENIED by `isAdmin()`.
11. **Unverified admin email spoof**: Token with matching email string but `email_verified: false` -> DENIED by `email_verified == true`.
12. **Self-assigned admin escalation**: Regular signed-in user creating `/admins/{theirUid}` -> DENIED by `isAdmin()`.
