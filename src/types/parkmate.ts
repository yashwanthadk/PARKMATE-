export type UserRole = 'driver' | 'host' | 'admin';
export type AccountType = 'individual' | 'business';
export type PropertyType = 'House' | 'Apartment' | 'Commercial';
export type VehicleType = 'Car' | 'Bike' | 'Both';
export type SingleVehicleType = 'Car' | 'Bike';
export type RateType = 'hourly' | 'daily' | 'monthly';
export type ListingStatus = 'pending' | 'approved' | 'rejected' | 'paused';
export type BookingStatus = 'confirmed' | 'active' | 'completed' | 'cancelled';
export type PaymentStatus = 'pending' | 'paid' | 'refunded' | 'failed';
export type AppView = 'home' | 'explore' | 'driver' | 'host' | 'admin';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  hostVerified: boolean;
  hostAccountType: AccountType;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone: string;
  vehicleNumber: string;
  vehicleType: VehicleType;
  businessName: string;
  updatedAt?: unknown;
}

export interface ParkingListing {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  area: string;
  address: string;
  lat: number;
  lng: number;
  propertyType: PropertyType;
  vehicleTypes: VehicleType;
  capacity: number;
  availableSlots: number;
  hourlyRate: number;
  dailyRate: number;
  monthlyRate: number;
  weekendMultiplier: number;
  securityFeatures: string[];
  availableDays: string[];
  openTime: string;
  closeTime: string;
  photos: string[];
  entrancePhoto: string;
  status: ListingStatus;
  isDemo: boolean;
  ratingAvg: number;
  reviewCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Booking {
  id: string;
  bookingCode: string;
  listingId: string;
  listingTitle: string;
  listingArea: string;
  listingAddress: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  ownerId: string;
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
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  paymentId: string;
  razorpayOrderId: string;
  status: BookingStatus;
  qrPayload: string;
  cancellationReason: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  bookingId: string;
  bookingCode: string;
  customerId: string;
  ownerId: string;
  amount: number;
  platformCommission: number;
  ownerPayout: number;
  currency: 'INR';
  method: 'UPI' | 'Card' | 'NetBanking' | 'Demo';
  razorpayOrderId: string;
  razorpayPaymentId: string;
  status: 'captured' | 'refunded' | 'failed';
  payoutStatus: 'pending' | 'settled';
  createdAt?: unknown;
}

export interface Review {
  id: string;
  listingId: string;
  bookingId: string;
  customerId: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt?: unknown;
}

export interface Favorite {
  id: string;
  userId: string;
  listingId: string;
  createdAt?: unknown;
}

export interface Complaint {
  id: string;
  userId: string;
  userName: string;
  bookingId: string;
  listingId: string;
  subject: string;
  description: string;
  status: 'open' | 'in_review' | 'resolved';
  adminNotes: string;
  refundApproved: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'booking' | 'payment' | 'approval' | 'cancellation' | 'system';
  read: boolean;
  createdAt?: unknown;
}

export interface OwnerVerification {
  id: string;
  ownerId: string;
  ownerName: string;
  accountType: AccountType;
  idType: string;
  idNumberLast4: string;
  propertyDocTitle: string;
  documentSummary: string;
  status: 'pending' | 'approved' | 'rejected';
  adminRemark: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlatformSettings {
  id: string;
  commissionPercent: number;
  cancellationWindowHours: number;
  gstPercent: number;
  supportPhone: string;
  supportEmail: string;
  updatedAt?: unknown;
}

export interface SlotLock {
  id: string;
  listingId: string;
  customerId: string;
  date: string;
  startTime: string;
  endTime: string;
  status: 'booked' | 'released';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SearchCriteria {
  query: string;
  area: string;
  date: string;
  arrivalTime: string;
  vehicleType: 'All' | VehicleType;
  rateType: RateType;
}
