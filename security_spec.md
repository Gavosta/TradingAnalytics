# Firestore Security Specification & Red-Team Audit

## 1. Data Invariants
1. **Strict Ownership (`/users/{userId}`)**: Only the authenticated user whose `request.auth.uid == userId` may `get`, `create`, `update`, or `delete` `/users/{userId}`.
2. **Zero Collection Listing**: `list` operations on `/users` are strictly denied (`allow list: if false`) so no user can enumerate other users or scrape trading data.
3. **Default Deny & No Wildcard Subcollections**: All unmatched paths and subcollections are denied by the global catch-all `match /{document=**} { allow read, write: if false; }`. Only `/test/connection` allows single-document `get` for startup connectivity checks.
4. **Schema Allowlist & Anti-Update-Gap**: All writes validate against `isValidUserSavedData(incoming(), userId)` enforcing `hasAll(['userId', 'updatedAt'])`, `hasOnly(...)` allowlisted fields, enum checks, list `.size()` bounds, string `.size()` bounds, numeric range bounds, and `affectedKeys().hasOnly(...)` on updates.
5. **Identity & Temporal Integrity**:
   - `userId` must match both the path `{userId}` and `request.auth.uid`, and cannot change once set.
   - `createdAt` must equal `request.time` on document creation and remain immutable on update.
   - `updatedAt` must equal `request.time` on every write (`create` and `update`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with `PERMISSION_DENIED`)
1. **Cross-Tenant Read**: User `alice` tries `get(/users/bob)` -> Denied (`isOwner(userId)` fails).
2. **Collection Enumeration**: Signed-in user runs `getDocs(collection(db, 'users'))` -> Denied (`allow list: if false`).
3. **Cross-Tenant Write / Spoofed `userId`**: User `alice` creates `/users/alice` with `userId: "bob"` -> Denied (`data.userId == userId` fails).
4. **Shadow / Ghost Field Injection**: User `alice` writes `/users/alice` with extra field `isAdmin: true` -> Denied (`hasOnly(...)` and `affectedKeys().hasOnly(...)` fail).
5. **Path ID Poisoning**: Request to `/users/invalid$id..1500chars` -> Denied (`isValidId(userId)` regex & size limit fail).
6. **Client-Spoofed Timestamp**: Client writes `updatedAt: "2099-01-01T00:00:00Z"` instead of `serverTimestamp()` -> Denied (`data.updatedAt == request.time` fails).
7. **Immutable Field Tampering**: On update, user alters `createdAt` or `userId` -> Denied (`incoming().createdAt == existing().createdAt` / `incoming().userId == existing().userId` fails).
8. **Invalid Enum Injection**: User writes `activeTab: "admin_panel"` or `language: "xx"` -> Denied (`in [...]` enum guard fails).
9. **Array Exhaustion (Denial of Wallet)**: User sends `journalEntries` with >1000 items or `shortcutSymbols` with >100 items -> Denied (`.size() <= MAX` fails).
10. **Type Poisoning**: User sends `utcOffsetHours: "99"` or `taxChecklist: "not-a-map"` -> Denied (`is number` / `is map` fails).
11. **Malformed Month Pattern**: User sends `macroSelectedMonth: "2026-13-99-extra"` -> Denied (`.matches('^[0-9]{4}-[0-9]{2}$')` fails).
12. **Unprotected Subcollection Write**: User attempts write to `/users/alice/secret/doc` -> Denied (default-deny catch-all applies).
