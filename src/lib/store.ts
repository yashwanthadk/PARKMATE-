import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  onSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, ADMIN_EMAIL } from './firebase';
import { DEMO_LISTINGS, DEFAULT_PLATFORM_SETTINGS } from '../data/bengaluruData';
import type {
  UserProfile,
  UserPrivateInfo,
  ParkingListing,
  Booking,
  PaymentRecord,
  Review,
  Favorite,
  Complaint,
  NotificationItem,
  OwnerVerification,
  PlatformSettings,
  SlotLock,
  RateType,
  SingleVehicleType,
  AccountType,
} from '../types/parkmate';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function calculateHoursBetween(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;
  const diff = endMins - startMins;
  return diff > 0 ? Math.max(1, Math.ceil(diff / 60)) : 0;
}

export function isWeekendDate(dateStr: string): boolean {
  const d = new Date(`${dateStr}T12:00:00`);
  const day = d.getDay();
  return day === 0 || day === 6;
}

export function computeBookingPrice(params: {
  listing: ParkingListing;
  rateType: RateType;
  date: string;
  startTime: string;
  endTime: string;
  commissionPercent: number;
  gstPercent: number;
}) {
  const { listing, rateType, date, startTime, endTime, commissionPercent, gstPercent } = params;
  const hours = rateType === 'hourly' ? calculateHoursBetween(startTime, endTime) : rateType === 'daily' ? 24 : 720;
  const weekend = isWeekendDate(date) ? listing.weekendMultiplier : 1;

  let baseAmount = 0;
  if (rateType === 'hourly') {
    baseAmount = Math.round(listing.hourlyRate * Math.max(1, hours) * weekend);
  } else if (rateType === 'daily') {
    baseAmount = Math.round(listing.dailyRate * weekend);
  } else {
    baseAmount = Math.round(listing.monthlyRate);
  }

  const feeRaw = Math.round((baseAmount * commissionPercent) / 100);
  const gstOnFee = Math.round((feeRaw * gstPercent) / 100);
  const platformFee = feeRaw + gstOnFee;
  const totalAmount = baseAmount + platformFee;

  return {
    durationHours: Math.max(1, hours),
    baseAmount,
    platformFee,
    totalAmount,
    isWeekendApplied: weekend > 1,
  };
}

export function timesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

// --- User Profile & Private PII ---
export async function syncSignedInUser(firebaseUser: {
  uid: string;
  displayName: string | null;
  email: string | null;
}): Promise<{ profile: UserProfile; privateInfo: UserPrivateInfo }> {
  const userRef = doc(db, 'users', firebaseUser.uid);
  const privateRef = doc(db, 'users', firebaseUser.uid, 'private', 'info');
  const cleanName = (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'PARKMATE User').slice(0, 100);
  const cleanEmail = (firebaseUser.email || 'user@parkmate.in').slice(0, 160);

  let profile: UserProfile;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const initialProfile: UserProfile = {
        uid: firebaseUser.uid,
        displayName: cleanName,
        role: 'driver',
        hostVerified: false,
        hostAccountType: 'individual',
      };
      await setDoc(userRef, {
        ...initialProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile = initialProfile;
    } else {
      profile = snap.data() as UserProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
  }

  let privateInfo: UserPrivateInfo;
  try {
    const privSnap = await getDoc(privateRef);
    if (!privSnap.exists()) {
      const initialPrivate: UserPrivateInfo = {
        uid: firebaseUser.uid,
        email: cleanEmail,
        phone: '',
        vehicleNumber: '',
        vehicleType: 'Car',
        businessName: '',
      };
      await setDoc(privateRef, {
        ...initialPrivate,
        updatedAt: serverTimestamp(),
      });
      privateInfo = initialPrivate;
    } else {
      privateInfo = privSnap.data() as UserPrivateInfo;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}/private/info`);
  }

  return { profile, privateInfo };
}

export async function updateCustomerProfile(
  uid: string,
  updates: {
    displayName: string;
    role: 'driver' | 'host';
    hostAccountType: AccountType;
    email: string;
    phone: string;
    vehicleNumber: string;
    vehicleType: 'Car' | 'Bike' | 'Both';
    businessName: string;
  }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      displayName: updates.displayName.trim().slice(0, 100),
      role: updates.role,
      hostAccountType: updates.hostAccountType,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid, 'private', 'info'), {
      email: updates.email.trim().slice(0, 160),
      phone: updates.phone.trim().slice(0, 20),
      vehicleNumber: updates.vehicleNumber.trim().toUpperCase().slice(0, 24),
      vehicleType: updates.vehicleType,
      businessName: updates.businessName.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

// --- Public Listings & Subscriptions ---
export function subscribeApprovedListings(
  onData: (listings: ParkingListing[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'listings'), where('status', '==', 'approved'));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => d.data() as ParkingListing);
      onData(rows);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, 'listings');
      }
    }
  );
}

export function subscribeOwnerListings(
  ownerId: string,
  onData: (listings: ParkingListing[]) => void
): Unsubscribe {
  const q = query(collection(db, 'listings'), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as ParkingListing));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'listings')
  );
}

export function subscribeAllListingsAdmin(onData: (listings: ParkingListing[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'listings'),
    (snapshot) => onData(snapshot.docs.map((d) => d.data() as ParkingListing)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'listings')
  );
}

export async function createParkingListing(
  input: Omit<ParkingListing, 'id' | 'status' | 'isDemo' | 'ratingAvg' | 'reviewCount' | 'createdAt' | 'updatedAt'>,
  isAdminUser: boolean
): Promise<string> {
  const id = makeId('lst');
  try {
    await setDoc(doc(db, 'listings', id), {
      ...input,
      id,
      title: input.title.trim().slice(0, 140),
      area: input.area.trim().slice(0, 80),
      address: input.address.trim().slice(0, 300),
      securityFeatures: input.securityFeatures.slice(0, 10),
      availableDays: input.availableDays.slice(0, 7),
      photos: input.photos.slice(0, 6),
      status: isAdminUser ? 'approved' : 'pending',
      isDemo: false,
      ratingAvg: 5,
      reviewCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `listings/${id}`);
  }
}

export async function updateListingDetails(
  listingId: string,
  updates: Partial<
    Pick<
      ParkingListing,
      | 'title'
      | 'area'
      | 'address'
      | 'lat'
      | 'lng'
      | 'propertyType'
      | 'vehicleTypes'
      | 'capacity'
      | 'availableSlots'
      | 'hourlyRate'
      | 'dailyRate'
      | 'monthlyRate'
      | 'weekendMultiplier'
      | 'securityFeatures'
      | 'availableDays'
      | 'openTime'
      | 'closeTime'
      | 'photos'
      | 'entrancePhoto'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'listings', listingId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `listings/${listingId}`);
  }
}

export async function toggleListingPause(listingId: string, currentStatus: 'approved' | 'paused'): Promise<void> {
  try {
    await updateDoc(doc(db, 'listings', listingId), {
      status: currentStatus === 'approved' ? 'paused' : 'approved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `listings/${listingId}`);
  }
}

export async function adminUpdateListingStatus(
  listingId: string,
  ownerId: string,
  listingTitle: string,
  status: 'approved' | 'rejected'
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'listings', listingId), {
      status,
      updatedAt: serverTimestamp(),
    });
    const notifId = makeId('ntf');
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: ownerId,
      title: status === 'approved' ? 'Listing Approved' : 'Listing Needs Changes',
      message:
        status === 'approved'
          ? `Your parking space "${listingTitle}" is now live on the Bengaluru map.`
          : `Your parking space "${listingTitle}" was not approved. Please review details and resubmit.`,
      type: 'approval',
      read: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `listings/${listingId}`);
  }
}

export async function deleteListing(listingId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'listings', listingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `listings/${listingId}`);
  }
}

// --- Slot Locks & Double-Booking Prevention ---
export async function checkSlotAvailability(params: {
  listingId: string;
  capacity: number;
  date: string;
  startTime: string;
  endTime: string;
}): Promise<{ available: boolean; overlappingCount: number }> {
  try {
    const q = query(
      collection(db, 'slotLocks'),
      where('listingId', '==', params.listingId),
      where('date', '==', params.date)
    );
    const snap = await getDocs(q);
    const locks = snap.docs
      .map((d) => d.data() as SlotLock)
      .filter((lock) => lock.status === 'booked');

    const overlapping = locks.filter((lock) =>
      timesOverlap(params.startTime, params.endTime, lock.startTime, lock.endTime)
    );
    return {
      available: overlapping.length < Math.max(1, params.capacity),
      overlappingCount: overlapping.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'slotLocks');
  }
}

// --- Atomic Booking + Payment + SlotLock + Notifications ---
export async function createConfirmedBookingAtomic(params: {
  listing: ParkingListing;
  customerId: string;
  customerName: string;
  customerPhone: string;
  vehicleType: SingleVehicleType;
  vehicleNumber: string;
  date: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  rateType: RateType;
  baseAmount: number;
  platformFee: number;
  totalAmount: number;
  paymentMethod: 'UPI' | 'Card' | 'NetBanking' | 'Demo';
  paymentId: string;
  razorpayOrderId: string;
  commissionPercent: number;
}): Promise<Booking> {
  const bookingId = makeId('bkg');
  const paymentDocId = makeId('pay');
  const lockId = bookingId;
  const bookingCode = `PM-BLR-${Math.floor(100000 + Math.random() * 900000)}`;

  const qrPayload = JSON.stringify({
    code: bookingCode,
    listing: params.listing.id,
    date: params.date,
    window: `${params.startTime}-${params.endTime}`,
    veh: params.vehicleNumber.toUpperCase(),
  });

  const commission = Math.round((params.baseAmount * params.commissionPercent) / 100);
  const ownerPayout = Math.max(0, params.baseAmount - commission);

  const booking: Booking = {
    id: bookingId,
    bookingCode,
    listingId: params.listing.id,
    listingTitle: params.listing.title.slice(0, 140),
    listingArea: params.listing.area.slice(0, 80),
    listingAddress: params.listing.address.slice(0, 300),
    customerId: params.customerId,
    customerName: params.customerName.slice(0, 100),
    customerPhone: params.customerPhone.slice(0, 20),
    ownerId: params.listing.ownerId,
    vehicleType: params.vehicleType,
    vehicleNumber: params.vehicleNumber.trim().toUpperCase().slice(0, 24),
    date: params.date,
    startTime: params.startTime,
    endTime: params.endTime,
    durationHours: params.durationHours,
    rateType: params.rateType,
    baseAmount: params.baseAmount,
    platformFee: params.platformFee,
    totalAmount: params.totalAmount,
    paymentStatus: 'paid',
    paymentMethod: params.paymentMethod,
    paymentId: params.paymentId,
    razorpayOrderId: params.razorpayOrderId,
    status: 'confirmed',
    qrPayload,
    cancellationReason: '',
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'bookings', bookingId), {
      ...booking,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'slotLocks', lockId), {
      id: lockId,
      listingId: params.listing.id,
      customerId: params.customerId,
      date: params.date,
      startTime: params.startTime,
      endTime: params.endTime,
      status: 'booked',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'payments', paymentDocId), {
      id: paymentDocId,
      bookingId,
      bookingCode,
      customerId: params.customerId,
      ownerId: params.listing.ownerId,
      amount: params.totalAmount,
      platformCommission: params.platformFee + commission,
      ownerPayout,
      currency: 'INR',
      method: params.paymentMethod,
      razorpayOrderId: params.razorpayOrderId,
      razorpayPaymentId: params.paymentId,
      status: 'captured',
      payoutStatus: 'pending',
      createdAt: serverTimestamp(),
    });

    const custNotifId = makeId('ntf');
    batch.set(doc(db, 'notifications', custNotifId), {
      id: custNotifId,
      userId: params.customerId,
      title: `Booking Confirmed (${bookingCode})`,
      message: `${params.listing.title} reserved for ${params.date}, ${params.startTime}–${params.endTime}.`,
      type: 'booking',
      read: false,
      createdAt: serverTimestamp(),
    });

    if (!params.listing.ownerId.startsWith('demo_')) {
      const hostNotifId = makeId('ntf');
      batch.set(doc(db, 'notifications', hostNotifId), {
        id: hostNotifId,
        userId: params.listing.ownerId,
        title: `New Booking (${bookingCode})`,
        message: `${params.customerName} booked ${params.listing.title} for ${params.date} (${params.startTime}–${params.endTime}).`,
        type: 'booking',
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return booking;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bookings/${bookingId}`);
  }
}

export async function cancelBookingAtomic(
  booking: Booking,
  reason: string,
  paymentDocId?: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'bookings', booking.id), {
      status: 'cancelled',
      paymentStatus: booking.paymentStatus === 'paid' ? 'refunded' : booking.paymentStatus,
      cancellationReason: reason.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'slotLocks', booking.id), {
      status: 'released',
      updatedAt: serverTimestamp(),
    });
    if (paymentDocId) {
      batch.update(doc(db, 'payments', paymentDocId), {
        status: 'refunded',
      });
    }
    const custNotifId = makeId('ntf');
    batch.set(doc(db, 'notifications', custNotifId), {
      id: custNotifId,
      userId: booking.customerId,
      title: `Booking Cancelled (${booking.bookingCode})`,
      message: `Your reservation at ${booking.listingTitle} was cancelled. Test-mode refund initiated.`,
      type: 'cancellation',
      read: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
  }
}

export async function ownerUpdateBookingStatus(bookingId: string, status: 'active' | 'completed'): Promise<void> {
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${bookingId}`);
  }
}

// --- Subscriptions for Customer / Owner / Admin ---
export function subscribeCustomerBookings(customerId: string, onData: (rows: Booking[]) => void): Unsubscribe {
  const q = query(collection(db, 'bookings'), where('customerId', '==', customerId));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as Booking)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'bookings')
  );
}

export function subscribeOwnerBookings(ownerId: string, onData: (rows: Booking[]) => void): Unsubscribe {
  const q = query(collection(db, 'bookings'), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as Booking)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'bookings')
  );
}

export function subscribeAllBookingsAdmin(onData: (rows: Booking[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'bookings'),
    (snap) => onData(snap.docs.map((d) => d.data() as Booking)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'bookings')
  );
}

export function subscribeUserPayments(
  field: 'customerId' | 'ownerId',
  uid: string,
  onData: (rows: PaymentRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'payments'), where(field, '==', uid));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as PaymentRecord)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'payments')
  );
}

export function subscribeAllPaymentsAdmin(onData: (rows: PaymentRecord[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'payments'),
    (snap) => onData(snap.docs.map((d) => d.data() as PaymentRecord)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'payments')
  );
}

export function subscribeReviews(onData: (rows: Review[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'reviews'),
    (snap) => onData(snap.docs.map((d) => d.data() as Review)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'reviews')
  );
}

export async function submitReview(input: {
  listingId: string;
  bookingId: string;
  customerId: string;
  customerName: string;
  rating: number;
  comment: string;
}): Promise<void> {
  const id = makeId('rev');
  try {
    await setDoc(doc(db, 'reviews', id), {
      id,
      ...input,
      customerName: input.customerName.slice(0, 100),
      comment: input.comment.trim().slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reviews/${id}`);
  }
}

export function subscribeFavorites(userId: string, onData: (rows: Favorite[]) => void): Unsubscribe {
  const q = query(collection(db, 'favorites'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as Favorite)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'favorites')
  );
}

export async function toggleFavorite(userId: string, listingId: string, existingFav?: Favorite): Promise<void> {
  try {
    if (existingFav) {
      await deleteDoc(doc(db, 'favorites', existingFav.id));
    } else {
      const id = `${userId}_${listingId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
      await setDoc(doc(db, 'favorites', id), {
        id,
        userId,
        listingId,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'favorites');
  }
}

export function subscribeNotifications(userId: string, onData: (rows: NotificationItem[]) => void): Unsubscribe {
  const q = query(collection(db, 'notifications'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as NotificationItem)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'notifications')
  );
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export function subscribeUserComplaints(userId: string, onData: (rows: Complaint[]) => void): Unsubscribe {
  const q = query(collection(db, 'complaints'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as Complaint)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'complaints')
  );
}

export function subscribeAllComplaintsAdmin(onData: (rows: Complaint[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'complaints'),
    (snap) => onData(snap.docs.map((d) => d.data() as Complaint)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'complaints')
  );
}

export async function submitComplaint(input: {
  userId: string;
  userName: string;
  bookingId: string;
  listingId: string;
  subject: string;
  description: string;
}): Promise<void> {
  const id = makeId('cmp');
  try {
    await setDoc(doc(db, 'complaints', id), {
      id,
      userId: input.userId,
      userName: input.userName.slice(0, 100),
      bookingId: input.bookingId.slice(0, 128),
      listingId: input.listingId.slice(0, 128),
      subject: input.subject.trim().slice(0, 140),
      description: input.description.trim().slice(0, 1000),
      status: 'open',
      adminNotes: '',
      refundApproved: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `complaints/${id}`);
  }
}

export async function adminResolveComplaint(
  complaintId: string,
  status: 'in_review' | 'resolved',
  adminNotes: string,
  refundApproved: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'complaints', complaintId), {
      status,
      adminNotes: adminNotes.trim().slice(0, 500),
      refundApproved,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `complaints/${complaintId}`);
  }
}

// --- Owner KYC & Verification ---
export function subscribeOwnerVerifications(ownerId: string, onData: (rows: OwnerVerification[]) => void): Unsubscribe {
  const q = query(collection(db, 'verifications'), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as OwnerVerification)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'verifications')
  );
}

export function subscribeAllVerificationsAdmin(onData: (rows: OwnerVerification[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'verifications'),
    (snap) => onData(snap.docs.map((d) => d.data() as OwnerVerification)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'verifications')
  );
}

export async function submitOwnerVerification(input: {
  ownerId: string;
  ownerName: string;
  accountType: AccountType;
  idType: string;
  idNumberLast4: string;
  propertyDocTitle: string;
  documentSummary: string;
}): Promise<void> {
  const id = makeId('ver');
  try {
    await setDoc(doc(db, 'verifications', id), {
      id,
      ownerId: input.ownerId,
      ownerName: input.ownerName.trim().slice(0, 100),
      accountType: input.accountType,
      idType: input.idType.trim().slice(0, 60),
      idNumberLast4: input.idNumberLast4.trim().slice(0, 8),
      propertyDocTitle: input.propertyDocTitle.trim().slice(0, 120),
      documentSummary: input.documentSummary.trim().slice(0, 400),
      status: 'pending',
      adminRemark: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `verifications/${id}`);
  }
}

export async function adminReviewVerification(
  verification: OwnerVerification,
  status: 'approved' | 'rejected',
  adminRemark: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'verifications', verification.id), {
      status,
      adminRemark: adminRemark.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
    if (status === 'approved') {
      batch.update(doc(db, 'users', verification.ownerId), {
        hostVerified: true,
        role: 'host',
        updatedAt: serverTimestamp(),
      });
    }
    const notifId = makeId('ntf');
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: verification.ownerId,
      title: status === 'approved' ? 'Host Identity Verified' : 'Verification Rejected',
      message:
        status === 'approved'
          ? 'Your PARKMATE host KYC and property verification has been approved.'
          : `Verification rejected: ${adminRemark || 'Please resubmit valid ownership documents.'}`,
      type: 'approval',
      read: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `verifications/${verification.id}`);
  }
}

// --- Admin Users & Settings & Demo Seed ---
export function subscribeAllUsersAdmin(onData: (rows: UserProfile[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'users'),
    (snap) => onData(snap.docs.map((d) => d.data() as UserProfile)),
    (error) => handleFirestoreError(error, OperationType.LIST, 'users')
  );
}

export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'platform'));
    if (snap.exists()) {
      return snap.data() as PlatformSettings;
    }
  } catch {
    // Fallback to default settings if not yet created by Admin
  }
  return DEFAULT_PLATFORM_SETTINGS;
}

export async function adminSavePlatformSettings(settings: PlatformSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'platform'), {
      ...settings,
      id: 'platform',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/platform');
  }
}

export async function adminSeedDemoListings(): Promise<number> {
  try {
    const batch = writeBatch(db);
    for (const demo of DEMO_LISTINGS) {
      batch.set(doc(db, 'listings', demo.id), {
        ...demo,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'settings', 'platform'), {
      ...DEFAULT_PLATFORM_SETTINGS,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return DEMO_LISTINGS.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'listings');
  }
}

export async function adminSettlePayout(paymentId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'payments', paymentId), {
      payoutStatus: 'settled',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payments/${paymentId}`);
  }
}

export function isAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
}
