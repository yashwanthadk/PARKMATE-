/**
 * PARKMATE Security Rules Verification Suite (Payload-First TDD)
 * Documents the 12 adversarial payloads from security_spec.md and validates
 * rule invariants against Firestore security rule expressions.
 */

export interface SecurityTestVector {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list';
  actorRole: 'anonymous' | 'driver' | 'host' | 'otherUser' | 'unverified';
  payload: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_VECTORS: SecurityTestVector[] = [
  {
    id: 1,
    name: 'Self-Admin Role Escalation',
    collection: 'users/user_abc',
    operation: 'create',
    actorRole: 'driver',
    payload: { uid: 'user_abc', displayName: 'Attacker', role: 'admin', hostVerified: true, hostAccountType: 'individual' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "incoming().role in ['driver', 'host'] && incoming().hostVerified == false",
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Listing',
    collection: 'listings/list_1',
    operation: 'create',
    actorRole: 'host',
    payload: { id: 'list_1', ownerId: 'host_1', isVerifiedOverride: true, status: 'pending' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidListing() data.keys().hasOnly([...])',
  },
  {
    id: 3,
    name: 'PII Blanket Read',
    collection: 'users/victim_uid/private/info',
    operation: 'get',
    actorRole: 'otherUser',
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isOwner(userId) || isAdmin()',
  },
  {
    id: 4,
    name: 'Unverified Email Write',
    collection: 'bookings/book_1',
    operation: 'create',
    actorRole: 'unverified',
    payload: { id: 'book_1', customerId: 'unverified_1', status: 'confirmed' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isVerified() checks request.auth.token.email_verified == true',
  },
  {
    id: 5,
    name: 'Listing Self-Approval',
    collection: 'listings/list_1',
    operation: 'update',
    actorRole: 'host',
    payload: { status: 'approved' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().status == existing().status for non-admin updates',
  },
  {
    id: 6,
    name: 'Booking Identity Spoof',
    collection: 'bookings/book_2',
    operation: 'create',
    actorRole: 'driver',
    payload: { id: 'book_2', customerId: 'other_user_uid', status: 'confirmed' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().customerId == request.auth.uid',
  },
  {
    id: 7,
    name: 'Post-Completion Booking Tampering',
    collection: 'bookings/completed_book_1',
    operation: 'update',
    actorRole: 'driver',
    payload: { status: 'cancelled', paymentStatus: 'refunded' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "existing().status in ['confirmed', 'active'] terminal state lock",
  },
  {
    id: 8,
    name: '1MB ID Poisoning',
    collection: `listings/${'a'.repeat(500)}`,
    operation: 'create',
    actorRole: 'host',
    payload: { id: 'a'.repeat(500) },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "isValidId(id) enforces id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\\\-]+$')",
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    collection: 'bookings/book_3',
    operation: 'create',
    actorRole: 'driver',
    payload: { id: 'book_3', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 10,
    name: 'Owner Earnings Tampering',
    collection: 'payments/pay_1',
    operation: 'update',
    actorRole: 'host',
    payload: { ownerPayout: 999999, payoutStatus: 'settled' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'Only isAdmin() or customer refund status update allowed',
  },
  {
    id: 11,
    name: 'Settings Tampering',
    collection: 'settings/platform',
    operation: 'update',
    actorRole: 'driver',
    payload: { id: 'platform', commissionPercent: 0 },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isAdmin() required for settings writes',
  },
  {
    id: 12,
    name: 'Blanket User Listing',
    collection: 'users',
    operation: 'list',
    actorRole: 'driver',
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'allow list: if isAdminToken() on users collection',
  },
];
