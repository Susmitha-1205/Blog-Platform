# Firestore Security Rules Specification & Test Suites

This document outlines the security invariants, rogue "Dirty Dozen" payloads, and test plans used to secure the Firebase Firestore databases for the **Blog Platform with Comments**.

---

## 1. Data Invariants

- **User Authentication**: Any write (create, update, delete) to any resource requires a valid, verified authenticated session (`request.auth != null` and `request.auth.token.email_verified == true`).
- **User Ownership / Identity Integrity**:
  - A user profile `/users/{userId}` can only be created or written to by the authenticating user (`userId == request.auth.uid`).
  - A blog post `/posts/{postId}` can only be created/modified/deleted by its original author (`authorId == request.auth.uid`).
  - A comment `/posts/{postId}/comments/{commentId}` can only be created/deleted by its original author (`authorId == request.auth.uid`).
- **Immutability Rules**:
  - `createdAt` is immutable across all collections once written.
  - `authorId` and `authorEmail` of posts and comments are completely immutable once created.
  - `postId` of a comment is completely immutable.
- **Strict Keys**:
  - Create operations must contain exactly the required fields. No unlisted or shadow fields are permitted (e.g. `isAdmin`, `isVerified`).
  - Update operations must use strict `.affectedKeys().hasOnly(...)` filtering for authorized actions.
- **Format and Range Validation**:
  - Text fields must have strict boundaries (e.g., title length <= 100, content length <= 10000, comment text <= 1000).
  - Document IDs must match standard format rules (`isValidId()`).

---

## 2. The "Dirty Dozen" Payloads

Here are twelve payloads designed to exploit update gaps, identity leaks, or privilege escalations, which the firestore security rules must catch and reject:

### P1: Create profile for another UID (Identity Spoofing)
- **Path**: `/users/victim_user_123`
- **User**: `attacker_user_999` (verified: true)
- **Payload**:
  ```json
  {
    "displayName": "Attacker",
    "email": "attacker@example.com",
    "photoURL": "",
    "createdAt": "request.time"
  }
  ```
- **Reason to Deny**: Attacker is attempting to create a user profile under a victim's document ID.

### P2: Injecting Shadow Privilege Fields during Registration (Privilege Escalation)
- **Path**: `/users/attacker_user_999`
- **User**: `attacker_user_999` (verified: true)
- **Payload**:
  ```json
  {
    "displayName": "Attacker",
    "email": "attacker@example.com",
    "photoURL": "",
    "createdAt": "request.time",
    "isAdmin": true,
    "role": "administrator"
  }
  ```
- **Reason to Deny**: The payload contains unlisted/shadow keys (`isAdmin`, `role`) not in the schema.

### P3: Anonymous / Unverified Write Attempt (Unverified Client Check)
- **Path**: `/posts/post_abc_123`
- **User**: `unverified_user_777` (verified: false)
- **Payload**:
  ```json
  {
    "title": "A Fine Post",
    "content": "Hello World",
    "authorId": "unverified_user_777",
    "authorName": "Unverified User",
    "authorEmail": "unverified@example.com",
    "createdAt": "request.time",
    "updatedAt": "request.time",
    "likesCount": 0
  }
  ```
- **Reason to Deny**: User's email is not verified, blocking authorization.

### P4: Post Creation with Spoofed Author ID (Identity Theft)
- **Path**: `/posts/post_abc_123`
- **User**: `attacker_user_999` (verified: true)
- **Payload**:
  ```json
  {
    "title": "A Malicious Post",
    "content": "I am writing this as someone else",
    "authorId": "victim_user_123",
    "authorName": "Victim User",
    "authorEmail": "victim@example.com",
    "createdAt": "request.time",
    "updatedAt": "request.time",
    "likesCount": 0
  }
  ```
- **Reason to Deny**: `authorId` does not match the authenticated user's UID (`attacker_user_999`).

### P5: Create Post with Missing Required Fields (Schema Breakage)
- **Path**: `/posts/post_abc_123`
- **User**: `attacker_user_999` (verified: true)
- **Payload**:
  ```json
  {
    "title": "Incomplete Post",
    "authorId": "attacker_user_999",
    "authorName": "Attacker User",
    "authorEmail": "attacker@example.com"
  }
  ```
- **Reason to Deny**: Missing `content`, `createdAt`, `updatedAt`, and `likesCount`.

### P6: Create Post with Massive Title/Content (Denial of Wallet / Resource Poisoning)
- **Path**: `/posts/post_abc_123`
- **User**: `attacker_user_999` (verified: true)
- **Payload**:
  ```json
  {
    "title": "A very long title... [10,000 characters]",
    "content": "Excessive content",
    "authorId": "attacker_user_999",
    "authorName": "Attacker User",
    "authorEmail": "attacker@example.com",
    "createdAt": "request.time",
    "updatedAt": "request.time",
    "likesCount": 0
  }
  ```
- **Reason to Deny**: Title size exceeds the 100-character boundary limit.

### P7: Update Post to Hijack Ownership (Ownership Escalation)
- **Path**: `/posts/post_abc_123` (owned by `victim_user_123`)
- **User**: `attacker_user_999` (verified: true)
- **Payload**:
  ```json
  {
    "title": "Hijacked Title",
    "content": "Hijacked content",
    "authorId": "attacker_user_999",
    "authorName": "Attacker User",
    "authorEmail": "attacker@example.com",
    "createdAt": "old_timestamp",
    "updatedAt": "request.time",
    "likesCount": 0
  }
  ```
- **Reason to Deny**: The attacker is not the original post author, so write is denied.

### P8: Edit Immutable Author ID (Identity Poisoning)
- **Path**: `/posts/post_abc_123` (owned by `attacker_user_999`)
- **User**: `attacker_user_999` (verified: true)
- **Payload**:
  ```json
  {
    "title": "Updated Title",
    "content": "Updated content",
    "authorId": "victim_user_123",
    "authorName": "Attacker User",
    "authorEmail": "attacker@example.com",
    "createdAt": "old_timestamp",
    "updatedAt": "request.time",
    "likesCount": 0
  }
  ```
- **Reason to Deny**: Attacker is attempting to change the immutable `authorId` from their own ID to a victim's ID during an update.

### P9: Create Comment with Fake Commenter Identity (Identity Theft)
- **Path**: `/posts/post_abc_123/comments/comment_777`
- **User**: `attacker_user_999` (verified: true)
- **Payload**:
  ```json
  {
    "postId": "post_abc_123",
    "content": "This is a comment",
    "authorId": "victim_user_123",
    "authorName": "Victim Commenter",
    "authorEmail": "victim@example.com",
    "createdAt": "request.time"
  }
  ```
- **Reason to Deny**: Comment's `authorId` does not match the active auth session.

### P10: Add Comment with Mismatched Post ID (Relational Inconsistency)
- **Path**: `/posts/post_abc_123/comments/comment_777`
- **User**: `attacker_user_999` (verified: true)
- **Payload**:
  ```json
  {
    "postId": "different_post_999",
    "content": "Rogue Comment",
    "authorId": "attacker_user_999",
    "authorName": "Attacker User",
    "authorEmail": "attacker@example.com",
    "createdAt": "request.time"
  }
  ```
- **Reason to Deny**: The subcollection parent path parameter (`post_abc_123`) must match the payload's `postId` field (`different_post_999`).

### P11: Update Comment Content (Unauthorized Modification / Write Gap)
- **Path**: `/posts/post_abc_123/comments/comment_777` (owned by `attacker_user_999`)
- **User**: `attacker_user_999` (verified: true)
- **Payload**:
  ```json
  {
    "postId": "post_abc_123",
    "content": "Malicious updated comment",
    "authorId": "attacker_user_999",
    "authorName": "Attacker User",
    "authorEmail": "attacker@example.com",
    "createdAt": "old_timestamp"
  }
  ```
- **Reason to Deny**: Comments are designed to be immutable once submitted (no updates allowed).

### P12: Injecting Malicious Document ID (Path Variable Poisoning)
- **Path**: `/posts/post_abc_123/comments/very_long_junk_character_id_exceeding_128_bytes_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`
- **User**: `attacker_user_999` (verified: true)
- **Payload**:
  ```json
  {
    "postId": "post_abc_123",
    "content": "A simple comment",
    "authorId": "attacker_user_999",
    "authorName": "Attacker User",
    "authorEmail": "attacker@example.com",
    "createdAt": "request.time"
  }
  ```
- **Reason to Deny**: Document ID fails validation (`isValidId()`) due to excessive size.

---

## 3. The Test Runner Reference

The test runner matches each rogue payload and verifies that permissions are securely denied. The rules will enforce:
1. `isValidId` checks on paths.
2. `isValidUser`, `isValidPost`, and `isValidComment` structures on both creating and modifying actions.
3. Strict check on matching path parameters (e.g. `postId == request.resource.data.postId`).
4. Strict `.affectedKeys()` limits on update actions.
