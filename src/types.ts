export type Role = 'superadmin' | 'owner' | 'admin' | 'partner' | 'client' | 'reseller' | 'staff' | 'greeting';

export type StaffType = 'checkin' | 'souvenir' | 'all' | 'greeting';

export interface ActiveDeviceSession {
  deviceId: string;
  deviceName: string;
  lastActiveAt: number;
  loggedInAt: number;
}

export interface UserPresenceSession {
  userId: string;
  name: string;
  email: string;
  role: Role;
  staffType?: StaffType;
  partnerId?: string | null;
  businessName?: string;
  ip: string;
  location: string;
  city: string;
  region: string;
  country: string;
  isp: string;
  device: string;
  deviceType: 'mobile' | 'tablet' | 'desktop' | 'tv';
  os: string;
  browser: string;
  activePath: string;
  activePageLabel: string;
  onlineAt: string;
  lastHeartbeat: number;
}

export interface User {
  id?: string;
  uid?: string;
  role: Role;
  staffType?: StaffType;
  assignedEventIds?: string[];
  assignmentNotes?: string;
  _password?: string;
  name: string;
  email: string;
  package?: string;
  partnerId: string | null;
  clientId: string | null;
  businessName?: string;
  businessAddress?: string;
  businessCity?: string;
  businessCategory?: string;
  brandName?: string;
  brandLogo?: string;
  logoUrl?: string;
  bannerUrl?: string;
  brandingImageUrl?: string;
  phone?: string;
  fonnteToken?: string;
  waGroupId?: string;
  waGroupName?: string;
  waGroupReminderEnabled?: boolean;
  waGroupReminderH3?: boolean;
  waGroupReminderH1?: boolean;
  waGroupReminderH0?: boolean;
  waGroupReminderTime?: string;
  waGroupReminderH0Time?: string;
  eventQuota?: number;
  clientQuota?: number;
  guestQuota?: number;
  waBlastQuota?: number;
  clientCredit?: number;
  eventCredit?: number;
  eventsCreated?: number;
  belongsToReseller?: string;
  allowManualEvent?: boolean;
  eventManual?: boolean;
  hideServiceInfo?: boolean;
  includeWeddingPlanner?: boolean;
  createdBy?: string;
  createdByName?: string;
  activeUntil?: any;
  activeDeviceId?: string | null;
  activeDeviceName?: string | null;
  activeDevices?: ActiveDeviceSession[] | null;
  activeSessionToken?: string | null;
  lastActiveAt?: any;
  lastLoginAt?: any;
  sessionRevoked?: boolean;
  isOnline?: boolean;
  lastSeenAt?: any;
  lastIp?: string;
  lastCity?: string;
  lastRegion?: string;
  lastCountry?: string;
  lastLocation?: string;
  lastIsp?: string;
  lastDevice?: string;
  lastDeviceType?: 'mobile' | 'tablet' | 'desktop' | 'tv';
  lastOs?: string;
  lastBrowser?: string;
  lastActivePath?: string;
  lastActivePageLabel?: string;
  createdAt: any;
  updatedAt: any;
}

export interface Partner {
  id?: string;
  name: string;
  logoUrl: string;
  brandColor: string;
  fontFamily?: string;
  createdAt: any;
  updatedAt: any;
}

export interface Client {
  id?: string;
  partnerId: string;
  name: string;
  contactEmail?: string;
  phone?: string;
  fonnteToken?: string;
  createdAt: any;
  updatedAt: any;
}

export interface SeatingTable {
  id: string;
  name: string;
  zone: 'VVIP' | 'VIP' | 'Keluarga' | 'Reguler';
  capacity: number;
  shape?: 'round' | 'long';
  locationNote?: string;
}

export type GreetingPhotoStyle = 'curved_split' | 'arch_frame' | 'soft_vignette' | 'cutout';

export interface EventRecord {
  souvenirTypes?: string[];
  seatingTables?: SeatingTable[];
  enableSeatingManagement?: boolean;
  invitationUrl?: string;
  id?: string;
  partnerId: string;
  clientId: string;
  clientUid?: string;
  clientEmail?: string;
  resellerUid?: string;
  activeDays?: number;
  title: string;
  coupleName?: string;
  description?: string;
  date: string;
  time?: string;
  location?: string;
  digitalInviteLink?: string;
  frameOverlayUrl?: string;
  thumbnailUrl?: string;
  guestCategories?: string[];
  invitationTypes?: string[];
  sessions?: string[];
  primaryColor?: string;
  fontFamily?: string;
  rsvpTheme?: string;
  status: 'draft' | 'published' | 'completed';
  subscriptionStatus?: 'active' | 'expired';
  slug?: string;
  maxGuests?: number;
  maxStaff?: number;
  activeUntil?: string;
  eventQuota?: number;
  guestQuota?: number;
  waTemplateId?: string;
  waBlastCount?: number;
  includeWeddingPlanner?: boolean;
  disableTicketRsvpForm?: boolean;
  eInviteTheme?: 'rose' | 'gold' | 'sage';
  eInviteMode?: 'full' | 'compact';
  eInviteTemplateId?: string;
  eInviteTemplateUrl?: string;
  eInviteHeaderText?: string;
  eInviteGroomName?: string;
  eInviteBrideName?: string;
  eInvitePhotoUrl?: string;
  eInviteVenueName?: string;
  eInviteVenueAddress?: string;
  eInviteMapsUrl?: string;
  mapsUrl?: string;
  eInviteGreetingText?: string;
  eInviteFooterText?: string;
  greetingTemplateId?: string;
  greetingTemplateUrl?: string;
  greetingCouplePhotoUrl?: string;
  greetingPhotoStyle?: GreetingPhotoStyle;
  greetingUseThumbnailFallback?: boolean;
  greetingAutoRemoveBg?: boolean;
  greetingHeaderText?: string;
  greetingGroomName?: string;
  greetingBrideName?: string;
  greetingWelcomeSubtext?: string;
  greetingCheckInText?: string;
  greetingTimeText?: string;
  greetingVenueTitle?: string;
  greetingVenueSubtitle?: string;
  greetingFooterText?: string;
  greetingShowLogo?: boolean;
  greetingShowFooterStrip?: boolean;
  fonnteToken?: string;
  groupReminderLog?: {
    h3ScheduledAt?: string;
    h3TargetTimestamp?: number;
    h1ScheduledAt?: string;
    h1TargetTimestamp?: number;
    h0ScheduledAt?: string;
    h0TargetTimestamp?: number;
    lastManualSentAt?: string;
    lastStaffSignature?: string;
    groupId?: string;
    groupName?: string;
    reminderTime?: string;
    reminderH0Time?: string;
  };
  createdAt: any;
  updatedAt: any;
}

export type WaSendStatus = 'pending' | 'sent' | 'failed';
export type WaSendMethod = 'fonnte' | 'manual';
export type WaMediaMode = 'einvite' | 'thumbnail' | 'text';
export type WaTokenSource = 'event' | 'client' | 'global' | 'manual';

export interface WaGuestDispatchEntry {
  status: WaSendStatus;
  sentAt?: string;
  method?: WaSendMethod;
  tokenSource?: WaTokenSource;
  lastError?: string;
  count?: number;
  mediaMode?: WaMediaMode;
}

export interface EInviteTemplate {
  id: string;
  name: string;
  imageUrl: string;
  r2Key?: string;
  primaryColor?: string;
  accentColor?: string;
  guestBoxBg?: string;
  footerColor?: string;
  isDefault?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GreetingScreenTemplate {
  id: string;
  name: string;
  imageUrl: string;
  couplePhotoUrl?: string;
  photoStyle?: GreetingPhotoStyle;
  r2Key?: string;
  primaryColor?: string;
  accentColor?: string;
  coupleNameColor?: string;
  guestBoxBg?: string;
  footerColor?: string;
  showFooterStrip?: boolean;
  isDefault?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface WATemplate {
  id?: string;
  name: string;
  content: string; // The message template
  createdAt: any;
  updatedAt: any;
}

export type StaffConfirmationSource = 'keluarga' | 'vendor' | 'keluarga_vendor';

export interface PaxAuditLog {
  timestamp: string;
  operator: string;
  action: 'checkin_confirm' | 'edit_pax_souvenir';
  initialPax: number;
  actualPax: number;
  paxDelta: number;
  initialSouvenirCount?: number;
  actualSouvenirCount?: number;
  note?: string;
}

export interface Guest {
  id?: string;
  eventId: string;
  title?: string;
  name: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  notes?: string;
  waSendStatus?: any;
  fonnteToken?: string;
  address?: string;
  category?: string;
  invitationType?: string;
  session?: string;
  tableNumber?: string;
  pax?: number;
  rsvpPax?: number;
  initialPax?: number;
  actualPax?: number;
  paxDelta?: number;
  actualSouvenirCount?: number;
  paxAuditLogs?: PaxAuditLog[];
  ticketCode: string;
  rsvpStatus: 'pending' | 'attending' | 'declined';
  wishes?: string;
  stickerUrl?: string;
  attended: boolean;
  attendedAt?: any;
  attendance?: string;
  message?: string;
  reply?: string;
  timestamp?: any;
  checkInTime?: any;
  checkInStaff?: string;
  checkInMethod?: 'scan' | 'manual';
  checkInNotes?: string;
  hasResponded?: boolean;
  souvenirTaken?: boolean;
  souvenirClaimed?: boolean;
  souvenirTakenAt?: any;
  souvenirId?: string;
  souvenirName?: string;
  souvenirQuantity?: number;
  souvenirTakenBy?: string;
  addedByRole?: Role;
  addedByUid?: string;
  addedByName?: string;
  addedByStaffType?: StaffType;
  addedVia?: 'event_details' | 'scanner';
  staffConfirmationSource?: StaffConfirmationSource;
  staffConfirmationNote?: string;
  staffConfirmedAt?: string;
  createdAt: any;
  updatedAt: any;
}

export interface SouvenirItem {
  id?: string;
  eventId: string;
  name: string;
  category?: string;
  qrBatchCode?: string;
  initialStock: number;
  totalDistributed: number;
  directQrOutCount?: number;
  remainingStock: number;
  physicalStockAudit?: number;
  lastAuditAt?: any;
  lastAuditBy?: string;
  notes?: string;
  createdAt: any;
  updatedAt: any;
}

export interface SouvenirBatchScanRecord {
  id: string;
  eventId: string;
  souvenirId: string;
  souvenirName: string;
  category?: string;
  batchCode: string;
  scannedAt: string;
  scannedBy: string;
  voided?: boolean;
  voidedAt?: string;
  voidedBy?: string;
}

export interface SouvenirLog {
  id?: string;
  eventId: string;
  souvenirId: string;
  souvenirName: string;
  guestId?: string;
  guestName: string;
  ticketCode?: string;
  batchCode?: string;
  batchScanId?: string;
  quantity: number;
  action: 'TAKE' | 'RETURN' | 'ADJUSTMENT';
  notes?: string;
  performedBy?: string;
  timestamp: any;
}

export interface GuestEditRequest {
  id?: string;
  eventId: string;
  eventTitle: string;
  guestId: string;
  clientId: string;
  clientName?: string;
  clientPhone?: string;
  requesterName?: string;
  partnerId?: string | null;
  originalData: Partial<Guest>;
  requestedData: Partial<Guest>;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: any;
  resolvedAt?: any;
  resolvedBy?: string;
  type?: 'add' | 'edit' | 'delete';
}

export interface GuestlyService {
  id?: string;
  name: string;
  description: string;
  type: 'package' | 'addon';
  targetRole: 'client' | 'partner' | 'all';
  activePeriodDays?: number;
  eventQuota?: number;
  clientQuota?: number;
  guestQuota?: number;
  waBlastQuota?: number;
  price: number;
  normalPrice?: number;
  features?: string[];
  includeWeddingPlanner?: boolean;
  isActive: boolean;
  createdAt: any;
  updatedAt: any;
}

export interface ChangelogEntry {
  id?: string;
  version: string;
  date: string;
  changes: string[];
  createdAt: any;
}

export interface Testimonial {
  id?: string;
  name: string;
  role: string;
  content: string;
  rating: number;
  createdAt: any;
  status: 'pending' | 'approved';
}

export type AttendanceStatus = 'pending' | 'attending' | 'declined';

export type AppUser = User;
export type PackageTier = 'trial' | 'lite' | 'standard' | 'pro';
export interface GuestbookEntry {
  id?: string;
  name: string;
  message: string;
  attendance: 'hadir' | 'tidak_hadir' | 'ragu_ragu';
  reply?: string;
  timestamp: any;
}

export interface InvoiceItem {
  serviceId: string;
  serviceName: string;
  type: 'package' | 'addon';
  price: number;
  normalPrice?: number;
  activePeriodDays?: number;
  eventQuota?: number;
  clientQuota?: number;
  guestQuota?: number;
  waBlastQuota?: number;
  includeWeddingPlanner?: boolean;
  quantity: number;
}

export interface ServiceInvoice {
  id?: string;
  userId: string;
  userName: string;
  userPhone?: string;
  serviceId: string;
  serviceName: string;
  items?: InvoiceItem[];
  amount: number;
  totalEventQuota?: number;
  totalClientQuota?: number;
  totalGuestQuota?: number;
  totalWaBlastQuota?: number;
  totalActivePeriodDays?: number;
  includeWeddingPlanner?: boolean;
  targetEventId?: string;
  targetEventTitle?: string;
  status: 'pending' | 'paid' | 'cancelled';
  paymentMethod?: string;
  createdAt: any;
  updatedAt: any;
}

export type PlannerChecklistPhase = 'H-6 Bulan' | 'H-3 Bulan' | 'H-1 Bulan' | 'H-7 Hari' | 'Hari-H';

export interface PlannerChecklistItem {
  id: string;
  title: string;
  phase: PlannerChecklistPhase;
  pic: string;
  dueDate?: string;
  completed: boolean;
}

export type PlannerVendorCategory =
  | 'Venue'
  | 'Catering'
  | 'Dekorasi'
  | 'MUA & Busana'
  | 'Dokumentasi'
  | 'Entertainment & MC'
  | 'WO & Lainnya';

export type PlannerVendorStatus = 'Survey' | 'Booking' | 'DP Dibayar' | 'Lunas';

export interface PlannerVendorItem {
  id: string;
  name: string;
  category: PlannerVendorCategory;
  picName?: string;
  phone?: string;
  contractValue: number;
  paidAmount: number;
  status: PlannerVendorStatus;
  notes?: string;
}

export type PlannerRundownSegment = 'Persiapan' | 'Akad / Pemberkatan' | 'Resepsi' | 'Penutup';

export interface PlannerRundownItem {
  id: string;
  startTime: string;
  endTime: string;
  segment: PlannerRundownSegment;
  activity: string;
  pic: string;
  location?: string;
  notes?: string;
}

export interface WeddingPlannerData {
  id?: string;
  eventId: string;
  clientId?: string;
  clientName?: string;
  partnerId?: string;
  partnerName?: string;
  plannerStatus?: 'active' | 'archived';
  totalBudget: number;
  checklist: PlannerChecklistItem[];
  vendors: PlannerVendorItem[];
  rundown: PlannerRundownItem[];
  createdAt?: any;
  updatedAt?: any;
}

