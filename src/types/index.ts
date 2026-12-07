export type UserRole = 'STUDENT' | 'WARDEN' | 'GUARD' | 'DRIVER' | 'MASTER';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  studentId?: string;
  department?: string;
  hostelBlock?: string;
  roomNumber?: string;
  parentName?: string;
  parentPhone?: string;
  avatarUrl?: string;
  strikesCount?: number;
  password?: string;
  badgePin?: string;
  isActive?: boolean;
  createdAt?: string;
  lastLoginAt?: string;
}

export interface SystemSettings {
  curfewTime: string; // HH:mm e.g. '23:00'
  earliestExitTime: string; // HH:mm e.g. '08:00'
  lateFineAmount: number;
  maxStrikes: number;
  autoApproveSameDay: boolean;
  requireParentOtpForMultiDay: boolean;
  allowGuardManualOverride: boolean;
  allowDriverWalkOnBoarding: boolean;
  maintenanceReadOnlyMode: boolean;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'SYSTEM';
  action: string;
  targetType: 'USER' | 'PASS' | 'DEFAULTER' | 'SHUTTLE' | 'SETTINGS' | 'AUTH';
  targetId: string;
  summary: string;
  timestamp: string;
}

export interface AnalyticsSummary {
  generatedAt: string;
  overview: {
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    totalPasses: number;
    currentlyOutCount: number;
    visitorsInCampusCount: number;
    pendingApprovalsCount: number;
    curfewComplianceRate: number;
    totalFinesAssessed: number;
    finesCollected: number;
    finesPending: number;
    finesWaived: number;
    totalGateMovements: number;
    shuttleDemandFulfillmentRate: number;
  };
  passesByType: Array<{
    type: string;
    count: number;
    outCount: number;
    returnedCount: number;
    lateCount: number;
  }>;
  passesByStatus: Array<{ status: string; count: number }>;
  departmentBreakdown: Array<{
    department: string;
    students: number;
    totalPasses: number;
    activeOut: number;
    strikes: number;
  }>;
  hourlyGateActivity: Array<{
    hourLabel: string;
    exits: number;
    entries: number;
    violations: number;
  }>;
  shuttleStopDemand: Array<{
    stopCode: string;
    stopName: string;
    registered: number;
    boarded: number;
    waiting: number;
    status: string;
  }>;
  strikesDistribution: Array<{ label: string; count: number }>;
}

export type PassType = 'SAME_DAY' | 'MULTI_DAY' | 'VISITOR';

export type PassStatus =
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'OUT'
  | 'RETURNED'
  | 'LATE_RETURN'
  | 'EXPIRED'
  | 'IN_CAMPUS'
  | 'DEPARTED';

export interface SameDayPass {
  id: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  department: string;
  hostelRoom: string;
  phone: string;
  passCode: string; // 6-digit numeric OTP
  validDate: string; // YYYY-MM-DD
  expectedExitTime: string; // HH:mm
  expectedReturnTime: string; // HH:mm (must be <= 23:00)
  reason: string;
  status: PassStatus;
  actualExitAt?: string;
  actualReturnAt?: string;
  createdAt: string;
}

export interface MultiDayPass {
  id: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  department: string;
  hostelRoom: string;
  phone: string;
  parentName: string;
  parentPhone: string;
  passCode: string; // 6-digit OTP
  departureDate: string; // YYYY-MM-DDTHH:mm
  returnDate: string; // YYYY-MM-DDTHH:mm
  destinationAddress: string;
  reason: string;
  parentVerified: boolean;
  parentOtpCode: string;
  status: PassStatus;
  approvedBy?: string;
  approvalNotes?: string;
  reviewedAt?: string;
  actualExitAt?: string;
  actualReturnAt?: string;
  createdAt: string;
  aiRiskAnalysis?: {
    riskScore: 'LOW' | 'MEDIUM' | 'HIGH';
    summary: string;
    recommendation: string;
  };
}

export interface VisitorPass {
  id: string;
  hostStudentId: string;
  hostStudentName: string;
  hostStudentCode: string;
  hostRoom: string;
  passCode: string; // 6-digit OTP
  visitorName: string;
  visitorPhone: string;
  relationship: string;
  address: string;
  purpose: string;
  arrivalScheduled: string; // YYYY-MM-DDTHH:mm
  idProofType: string;
  idProofUrl: string;
  status: PassStatus;
  approvedBy?: string;
  approvalNotes?: string;
  reviewedAt?: string;
  actualEntryAt?: string;
  actualExitAt?: string;
  createdAt: string;
  aiRiskAnalysis?: {
    riskScore: 'LOW' | 'MEDIUM' | 'HIGH';
    summary: string;
    recommendation: string;
  };
}

export interface GateLog {
  id: string;
  passId: string;
  passType: PassType;
  passCode: string;
  subjectName: string;
  subjectIdentifier: string; // Student ID or Visitor Phone
  guardId: string;
  guardName: string;
  gateName: string;
  action: 'EXIT' | 'ENTRY' | 'VISITOR_ENTRY' | 'VISITOR_EXIT';
  timestamp: string;
  isCurfewViolation?: boolean;
  notes?: string;
}

export interface DefaulterRecord {
  id: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  hostelRoom: string;
  passId: string;
  passType: PassType;
  passCode: string;
  expectedReturn: string;
  actualReturn: string;
  delayMinutes: number;
  fineAmount: number; // default $15 / ₹250 flat
  strikeCount: number; // 1, 2, or 3
  status: 'UNPAID' | 'PAID' | 'WAIVED_BY_ADMIN';
  waivedBy?: string;
  waiverReason?: string;
  createdAt: string;
}

export interface NotificationLog {
  id: string;
  recipientName: string;
  recipientContact: string;
  channel: 'SMS' | 'EMAIL';
  title: string;
  message: string;
  timestamp: string;
  status: 'SENT' | 'DELIVERED';
}

export interface ToastMessage {
  id: string;
  title: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export type ShuttleStopStatus = 'UPCOMING' | 'ARRIVED' | 'DEPARTED' | 'SKIPPED';

export interface ShuttleStopConfig {
  id: string;
  code: string; // e.g. 'Stop A'
  name: string; // e.g. 'City Center & Magneto Mall'
  landmark: string;
  scheduledTime: string; // HH:mm
  stopVolumeType: 'HIGH_VOLUME' | 'LOW_VOLUME';
  status: ShuttleStopStatus;
  arrivedAt?: string;
  departedAt?: string;
}

export interface ShuttleTrip {
  id: string;
  routeName: string;
  busNumber: string;
  driverId: string;
  driverName: string;
  driverPhone: string;
  departureWindow: string; // e.g. '19:30 - 20:30'
  status: 'OPEN' | 'IN_TRANSIT' | 'COMPLETED';
  launchedAt: string;
  targetedOutCount: number;
  stops: ShuttleStopConfig[];
}

export type ShuttleRegistrationStatus = 'REGISTERED' | 'AT_STOP' | 'BOARDED' | 'CANCELLED';

export interface ShuttleRegistration {
  id: string;
  tripId: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  phone: string;
  passId: string;
  passCode: string; // Linked GatePass 6-digit QR/OTP code
  stopId: string;
  stopCode: string;
  stopName: string;
  expectedArrivalTime: string; // HH:mm
  status: ShuttleRegistrationStatus;
  registeredAt: string;
  boardedAt?: string;
  notes?: string;
}

