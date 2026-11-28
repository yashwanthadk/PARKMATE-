# PARKMATE Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Role Isolation & No Self-Admin Escalation**: A user creating or updating `users/{userId}` can only set `role` to `'driver'` or `'host'`, never `'admin'`. Admin status is bound strictly to verified runtime admin email (`k31847513@gmail.com` with `email_verified == true`) or `admins/{uid}`.
2. **PII Isolation**: Email, phone, vehicle registration, and business details reside in `users/{userId}/private/info` and are readable/writable only by the owning user or an admin.
3. **Listing Ownership & Approval Integrity**: Only an authenticated verified owner (`ownerId == request.auth.uid`) can create a listing, and client creation must start in `'pending'` status (unless created by an Admin for seeding). Only the Admin can transition a listing to `'approved'` or `'rejected'`.
4. **Booking Integrity & Terminal State Locking**: A booking must specify `customerId == request.auth.uid`, valid positive pricing and duration, and cannot mutate once `'completed'` or `'cancelled'` (except by Admin).
5. **Zero Unbounded Arrays & Strict Keys**: Every document creation enforces `keys().hasAll(...) && keys().hasOnly(...)`, string `.size()` limits, bounded list limits (`<= 10`), and server-verified timestamps (`request.time`).
6. **Zero Client Query Trust**: Every `allow list` rule evaluates `resource.data` directly without `get()`/`exists()` calls.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Admin Role Escalation**: `POST users/u1` with `{ role: "admin", ... }` by non-admin -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Listing**: `POST listings/l1` with `{ ..., isVerifiedOverride: true }` -> `PERMISSION_DENIED`.
3. **PII Blanket Read**: `GET users/otherUid/private/info` by non-owner non-admin -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: Any write where `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
5. **Listing Self-Approval**: Owner updates `listings/l1` setting `status: "approved"` directly -> `PERMISSION_DENIED`.
6. **Booking Identity Spoof**: User A creates `bookings/b1` with `customerId: "userB"` -> `PERMISSION_DENIED`.
7. **Post-Completion Booking Tampering**: User updates `bookings/b1` after `status == "completed"` -> `PERMISSION_DENIED`.
8. **1MB ID Poisoning**: Creating document with ID of 500 characters or invalid symbols `../admin` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating booking with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Owner Earnings Tampering**: Owner modifies `payments/p1` `ownerPayout` or `status` -> `PERMISSION_DENIED`.
11. **Settings Tampering**: Non-admin updates `settings/platform` `commissionPercent: 0` -> `PERMISSION_DENIED`.
12. **Blanket User Listing**: `LIST users` by non-admin user -> `PERMISSION_DENIED`.
