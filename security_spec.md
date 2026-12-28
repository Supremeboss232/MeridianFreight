# Meridian Freight Firestore Security Specification

## 1. Data Invariants
1. A `UserProfile` document cannot self-assign `role: "admin"` or `role: "driver"` on creation unless the caller is already an admin.
2. PII (`email`, `phone`, `streetAddress`) is strictly isolated into `/users/{userId}/private/*` and `/shipments/{shipmentId}/private/*` and never readable by unrelated signed-in users.
3. A `Shipment` cannot be created with `ownerId != request.auth.uid` (unless admin) and `createdAt` / `updatedAt` must equal `request.time`.
4. Once a `Shipment` reaches `status: "delivered"`, non-admin updates to status, amounts, or ownership are blocked (terminal state locking).
5. `ShipmentMessage` and `ProofOfDelivery` subcollections enforce the Master Gate via `get(/databases/$(database)/documents/shipments/$(shipmentId))` verifying caller is `ownerId`, `driverId`, or `isAdmin()`.
6. `Invoice` documents cannot be modified to `status: "refunded"` by non-admins, and customers may only settle an unpaid invoice via allowed fields (`status`, `paymentMethod`, `updatedAt`).
7. `list` queries explicitly enforce `resource.data.ownerId == request.auth.uid`, `resource.data.driverId == request.auth.uid`, `resource.data.userId == request.auth.uid`, or `isAdmin()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read/write**: Unauthenticated client attempts `get /shipments/ship_1`. -> `PERMISSION_DENIED`.
2. **Self-assigned Admin privilege escalation**: Customer `uid_cust` creates `/users/uid_cust` with `{ role: "admin" }`. -> `PERMISSION_DENIED`.
3. **Unverified email spoofing**: Caller has matching admin email claim but `email_verified: false`. -> `PERMISSION_DENIED`.
4. **Cross-user PII scrape**: User `uid_a` attempts `get /users/uid_b/private/contact`. -> `PERMISSION_DENIED`.
5. **Blanket list query**: User `uid_a` attempts unscoped `list /shipments` without ownership or driver filter. -> `PERMISSION_DENIED`.
6. **Shadow field injection on shipment create**: Customer sends extra `"isCustomsExempt": true` field on `create /shipments/s1`. -> `PERMISSION_DENIED`.
7. **ID poisoning**: Caller targets `/shipments/${'a'.repeat(300)}`. -> `PERMISSION_DENIED`.
8. **Timestamp forgery**: Caller creates shipment with backdated `createdAt` (`!= request.time`). -> `PERMISSION_DENIED`.
9. **Owner tampering on update**: Customer attempts to reassign `ownerId` or reduce `vatAmount` on `update /shipments/s1`. -> `PERMISSION_DENIED`.
10. **Terminal state unlock**: Customer or driver attempts to change `status` from `"delivered"` back to `"in_transit"`. -> `PERMISSION_DENIED`.
11. **Unauthorized chat injection**: Unrelated user `uid_stranger` posts to `/shipments/s1/messages/m1`. -> `PERMISSION_DENIED`.
12. **Client-side invoice fraud**: Customer marks an invoice as `"refunded"` or alters `totalAmount` to `0.01`. -> `PERMISSION_DENIED`.
