# Security Specification — SangbadSutra News Portal

## 1. Data Invariants
1. Only a verified admin (`mehedi.relyn@gmail.com` with `email_verified == true` or UID present in `/admins/{uid}`) may create, edit, pin, or delete stories, RSS sources, and sponsor banners.
2. Public readers may read `/stories`, `/sources`, and `/banners` (no PII is stored in these collections).
3. `/userPrefs/{uid}` and `/storyVotes/{voteId}` contain no email/phone PII and are strictly readable/writable only by their owning verified user (`request.auth.uid == uid`).
4. Every reaction or poll vote increment on `/stories/{storyId}` by a non-admin verified user must strictly modify only `reactions` or `pollCounts` and atomically create a corresponding `/storyVotes/{voteId}` document in the same batch (`existsAfter`).
5. Sponsor banner metric increments by non-admin verified users may strictly increment only `views` or `clicks` by `+1`.
6. Every document ID and foreign key matches `^[a-zA-Z0-9_\-]+$` and length `<= 128`. Every string and list has explicit bounded size constraints.
7. All `createdAt` / `updatedAt` timestamps must equal `request.time`.

## 2. Dirty Dozen Test Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Admin Spoof**: `auth = { email: "mehedi.relyn@gmail.com", email_verified: false }` creating `/stories/s1`.
2. **Non-Admin Story Creation**: Standard user posting to `/stories/s2`.
3. **Shadow Field Injection on Story**: Admin creating `/stories/s3` with extra field `isSuperVerified: true`.
4. **Oversized ID Poisoning**: Creating `/stories/` with a 150-char document ID or invalid characters `a/b$c`.
5. **Client Timestamp Forgery**: Creating `/stories/s4` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
6. **Non-Admin Banner Creation**: Standard user creating `/banners/b1`.
7. **Bulk Metric Manipulation on Banner**: Standard user setting `banners/b1.clicks = 999999` instead of `+1`.
8. **Cross-User Preferences Read**: User A reading `/userPrefs/userB`.
9. **Identity Spoofing on UserPrefs**: User A writing `/userPrefs/userA` with `{ uid: "userB" }`.
10. **Self-Assigned Admin Escalation**: Standard user creating `/admins/{theirUid}` with `{ role: "admin" }`.
11. **Unpaired Reaction Inflation**: Standard user updating `stories/s1.reactions.like` without creating `/storyVotes/s1_{uid}_reaction`.
12. **Arbitrary Field Overwrite on Story Update**: Standard user modifying `stories/s1.title` or `isPinned` during a reaction update.
