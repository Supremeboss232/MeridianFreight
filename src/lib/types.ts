export type UserRole = 'customer' | 'driver' | 'admin';

export type CurrencyCode =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'CAD'
  | 'JPY'
  | 'AUD'
  | 'SGD'
  | 'NGN'
  | 'AED'
  | 'BRL';

export type PaymentMethod = 'credit_card' | 'bank_transfer' | 'digital_wallet' | 'unpaid';

export type PayerParty = 'sender' | 'receiver';

export type ShipmentPaymentStatus =
  | 'paid'
  | 'shipping_due_receiver'
  | 'border_duty_due_receiver';

export type ShipmentStatus =
  | 'pending'
  | 'in_transit'
  | 'border_hold'
  | 'out_for_delivery'
  | 'delivered';

export type ServiceTier = 'standard' | 'express' | 'priority_air';

export type NotificationChannel = 'push' | 'sms' | 'email';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface RouteStop {
  id: string;
  trackingCode: string;
  label: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  status: ShipmentStatus;
  priority?: boolean;
  etaIso: string;
}

export interface DriverUnit {
  id: string;
  name: string;
  vehicleCode: string;
  hubCity: string;
  lat: number;
  lng: number;
  headingDeg: number;
  speedKmh: number;
  status: 'active' | 'at_customs' | 'idle';
  assignedStopIds: string[];
  avatarUrl: string;
}

export interface ShipmentMessage {
  id: string;
  shipmentId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  body: string;
  createdAt: string;
}

export interface ProofOfDeliveryRecord {
  shipmentId: string;
  driverId: string;
  signerName: string;
  signatureDataUrl: string;
  photoDataUrl?: string;
  notes?: string;
  capturedAt: string;
}

export interface ShipmentRecord {
  id: string;
  trackingCode: string;
  ownerId: string;
  driverId: string;
  driverName: string;
  senderName: string;
  receiverName: string;
  originCity: string;
  originCountry: string;
  originLat: number;
  originLng: number;
  destCity: string;
  destCountry: string;
  destLat: number;
  destLng: number;
  weightKg: number;
  declaredValueUsd: number;
  serviceTier: ServiceTier;
  currency: CurrencyCode;
  shippingFee: number;
  vatRate: number;
  vatAmount: number;
  dutyRate: number;
  dutyAmount: number;
  totalDue: number;
  shippingPaidBy: PayerParty;
  taxPaidBy: PayerParty;
  paymentStatus: ShipmentPaymentStatus;
  paymentMethod: PaymentMethod;
  status: ShipmentStatus;
  routeStopOrder: number;
  etaIso: string;
  smsEnabled: boolean;
  emailEnabled: boolean;
  receiverEmail?: string;
  receiverPhone?: string;
  streetAddress?: string;
  pod?: ProofOfDeliveryRecord | null;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  shipmentId: string;
  trackingCode: string;
  ownerId: string;
  payerType: PayerParty;
  currency: CurrencyCode;
  subtotal: number;
  vatAmount: number;
  dutyAmount: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  status: 'unpaid' | 'paid' | 'refunded';
  issuedAt: string;
  paidAt?: string;
}

export interface NotificationItem {
  id: string;
  shipmentId: string;
  trackingCode: string;
  channel: NotificationChannel;
  recipientLabel: string;
  title: string;
  message: string;
  status: 'sent' | 'queued';
  createdAt: string;
}

export interface OfflineMutation {
  clientMutationId: string;
  type: 'status_update' | 'pod_submit' | 'chat_message' | 'payment_settle';
  shipmentId: string;
  payload: Record<string, unknown>;
  createdAt: string;
}
