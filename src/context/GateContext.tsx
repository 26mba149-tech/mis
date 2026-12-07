import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  User,
  UserRole,
  SameDayPass,
  MultiDayPass,
  VisitorPass,
  GateLog,
  DefaulterRecord,
  NotificationLog,
  PassType,
  ToastMessage,
  ShuttleTrip,
  ShuttleStopConfig,
  ShuttleStopStatus,
  ShuttleRegistration,
  ShuttleRegistrationStatus,
  SystemSettings,
  AuditLogEntry,
  AnalyticsSummary,
} from '../types';
import {
  MOCK_USERS,
  INITIAL_SAME_DAY_PASSES,
  INITIAL_MULTI_DAY_PASSES,
  INITIAL_VISITOR_PASSES,
  INITIAL_DEFAULTER_RECORDS,
  INITIAL_GATE_LOGS,
  INITIAL_NOTIFICATIONS,
  INITIAL_SHUTTLE_TRIPS,
  INITIAL_SHUTTLE_REGISTRATIONS,
  DEFAULT_SYSTEM_SETTINGS,
  INITIAL_AUDIT_LOGS,
} from '../data/mockData';
import { generate6DigitCode } from '../utils/qrGenerator';

interface ServerDatabasePayload {
  version: number;
  updatedAt: string;
  users: User[];
  sameDayPasses: SameDayPass[];
  multiDayPasses: MultiDayPass[];
  visitorPasses: VisitorPass[];
  gateLogs: GateLog[];
  defaulters: DefaulterRecord[];
  notifications: NotificationLog[];
  shuttleTrips?: ShuttleTrip[];
  shuttleRegistrations?: ShuttleRegistration[];
  systemSettings?: SystemSettings;
  auditLogs?: AuditLogEntry[];
}

export interface MasterStatus {
  envConfigured: boolean;
  claimed: boolean;
}

interface ActionResult {
  ok: boolean;
  error?: string;
}

interface GateContextType {
  currentUser: User | null;
  allUsers: User[];
  isAuthenticated: boolean;
  masterStatus: MasterStatus;
  fetchMasterStatus: () => Promise<MasterStatus>;
  loginWithCredentials: (
    role: UserRole,
    identifier: string,
    secret?: string
  ) => Promise<ActionResult>;
  claimMasterPasscode: (email: string, passcode: string) => Promise<ActionResult>;
  demoLogin: (userId: string) => Promise<ActionResult>;
  logout: () => Promise<void>;

  // System Settings, Audit Logs & Analytics
  systemSettings: SystemSettings;
  auditLogs: AuditLogEntry[];
  analytics: AnalyticsSummary | null;
  refreshAnalytics: () => Promise<AnalyticsSummary | null>;

  // Master Access Control Mutations
  createMasterUser: (data: {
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
    initialSecret?: string;
  }) => Promise<ActionResult>;
  updateMasterUser: (
    userId: string,
    patch: {
      role?: UserRole;
      isActive?: boolean;
      strikesCount?: number;
      department?: string;
      hostelBlock?: string;
      roomNumber?: string;
      resetSecret?: string;
    }
  ) => Promise<ActionResult>;
  deleteMasterUser: (userId: string) => Promise<ActionResult>;
  updateSystemSettings: (patch: Partial<SystemSettings>) => Promise<ActionResult>;
  exportMasterData: (
    format: 'json' | 'csv',
    dataset?: 'all' | 'users' | 'logs' | 'defaulters' | 'audit'
  ) => Promise<ActionResult>;

  // Passes
  sameDayPasses: SameDayPass[];
  multiDayPasses: MultiDayPass[];
  visitorPasses: VisitorPass[];

  // Records & Logs
  gateLogs: GateLog[];
  defaulters: DefaulterRecord[];
  notifications: NotificationLog[];

  // Clock simulation
  simulatedTime: Date;
  setSimulatedTime: (date: Date) => void;
  advanceSimulatedTime: (minutes: number) => void;
  resetSimulatedTime: () => void;
  isCurfewActive: boolean;

  // Pass actions
  createSameDayPass: (data: {
    expectedExitTime: string;
    expectedReturnTime: string;
    reason: string;
  }) => SameDayPass;

  createMultiDayPass: (data: {
    departureDate: string;
    returnDate: string;
    destinationAddress: string;
    reason: string;
  }) => MultiDayPass;

  verifyParentOtp: (passId: string, enteredOtp: string) => boolean;
  resendParentOtp: (passId: string) => string;

  createVisitorPass: (data: {
    visitorName: string;
    visitorPhone: string;
    relationship: string;
    address: string;
    purpose: string;
    arrivalScheduled: string;
    idProofType: string;
    idProofUrl: string;
  }) => VisitorPass;

  approvePass: (passId: string, passType: PassType, notes?: string) => void;
  rejectPass: (passId: string, passType: PassType, notes?: string) => void;
  runAiAssessment: (passId: string, passType: 'MULTI_DAY' | 'VISITOR') => Promise<void>;

  // Gate Guard operations
  lookupPass: (code: string) => {
    found: boolean;
    passType?: PassType;
    passData?: SameDayPass | MultiDayPass | VisitorPass;
    message?: string;
  };
  lookupPassFromServer: (code: string) => Promise<{
    found: boolean;
    passType?: PassType;
    passData?: SameDayPass | MultiDayPass | VisitorPass;
    message?: string;
  }>;

  processGateAction: (
    passId: string,
    passType: PassType,
    action: 'EXIT' | 'ENTRY',
    notes?: string
  ) => { success: boolean; isLate?: boolean; fineApplied?: number; message: string };

  // Defaulter & Fine management
  waiveFine: (defaulterId: string, reason: string) => void;
  payFine: (defaulterId: string) => void;
  clearNotification: (notifId: string) => void;

  // Shuttle & Bus Stop Demand Management
  shuttleTrips: ShuttleTrip[];
  shuttleRegistrations: ShuttleRegistration[];
  launchShuttleTrip: (data: {
    routeName: string;
    busNumber: string;
    departureWindow: string;
    stops: ShuttleStopConfig[];
  }) => ShuttleTrip;
  updateShuttleStopStatus: (tripId: string, stopId: string, status: ShuttleStopStatus) => void;
  registerForShuttle: (data: {
    tripId: string;
    stopId: string;
    expectedArrivalTime: string;
    passId?: string;
    passCode?: string;
    notes?: string;
  }) => ShuttleRegistration | null;
  updateShuttleRegistrationStatus: (regId: string, status: ShuttleRegistrationStatus) => void;
  boardStudentByPassCode: (
    tripId: string,
    stopId: string,
    passCode: string
  ) => Promise<{ success: boolean; message: string }>;

  // Toast notifications
  toasts: ToastMessage[];
  showToast: (title: string, message: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const GateContext = createContext<GateContextType | undefined>(undefined);

export const GateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [allUsers, setAllUsers] = useState<User[]>(MOCK_USERS);
  // Session starts unauthenticated so each browser session signs in cleanly; auth token stays strictly in memory.
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const authTokenRef = useRef<string | null>(null);

  const [sameDayPasses, setSameDayPasses] = useState<SameDayPass[]>(INITIAL_SAME_DAY_PASSES);
  const [multiDayPasses, setMultiDayPasses] = useState<MultiDayPass[]>(INITIAL_MULTI_DAY_PASSES);
  const [visitorPasses, setVisitorPasses] = useState<VisitorPass[]>(INITIAL_VISITOR_PASSES);
  const [gateLogs, setGateLogs] = useState<GateLog[]>(INITIAL_GATE_LOGS);
  const [defaulters, setDefaulters] = useState<DefaulterRecord[]>(INITIAL_DEFAULTER_RECORDS);
  const [notifications, setNotifications] = useState<NotificationLog[]>(INITIAL_NOTIFICATIONS);
  const [shuttleTrips, setShuttleTrips] = useState<ShuttleTrip[]>(INITIAL_SHUTTLE_TRIPS);
  const [shuttleRegistrations, setShuttleRegistrations] = useState<ShuttleRegistration[]>(
    INITIAL_SHUTTLE_REGISTRATIONS
  );
  const [systemSettings, setSystemSettings] = useState<SystemSettings>(DEFAULT_SYSTEM_SETTINGS);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(INITIAL_AUDIT_LOGS);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [masterStatus, setMasterStatus] = useState<MasterStatus>({
    envConfigured: false,
    claimed: false,
  });

  const [simulatedTime, setSimulatedTime] = useState<Date>(() => new Date());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const serverVersionRef = useRef<number>(0);

  // Clean up any legacy localStorage user cache on mount
  useEffect(() => {
    try {
      localStorage.removeItem('passvault_campus_v1_current_user');
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const showToast = useCallback(
    (title: string, message: string, type: 'success' | 'error' | 'info' = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts(prev => [...prev, { id, title, message, type }]);
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const applyServerState = useCallback((payload: ServerDatabasePayload, force = false) => {
    if (!payload || typeof payload.version !== 'number') return;
    if (!force && payload.version < serverVersionRef.current) return;
    serverVersionRef.current = payload.version;

    if (Array.isArray(payload.users)) {
      setAllUsers(payload.users);
      setCurrentUser(prev => {
        if (!prev) return prev;
        const fresh = payload.users.find(u => u.id === prev.id);
        if (!fresh) return prev;
        if (fresh.isActive === false) {
          authTokenRef.current = null;
          return null;
        }
        return { ...prev, ...fresh };
      });
    }
    if (Array.isArray(payload.sameDayPasses)) setSameDayPasses(payload.sameDayPasses);
    if (Array.isArray(payload.multiDayPasses)) setMultiDayPasses(payload.multiDayPasses);
    if (Array.isArray(payload.visitorPasses)) setVisitorPasses(payload.visitorPasses);
    if (Array.isArray(payload.gateLogs)) setGateLogs(payload.gateLogs);
    if (Array.isArray(payload.defaulters)) setDefaulters(payload.defaulters);
    if (Array.isArray(payload.notifications)) setNotifications(payload.notifications);
    if (Array.isArray(payload.shuttleTrips)) setShuttleTrips(payload.shuttleTrips);
    if (Array.isArray(payload.shuttleRegistrations)) {
      setShuttleRegistrations(payload.shuttleRegistrations);
    }
    if (payload.systemSettings) setSystemSettings(payload.systemSettings);
    if (Array.isArray(payload.auditLogs)) setAuditLogs(payload.auditLogs);
  }, []);

  const fetchLatestState = useCallback(async () => {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as ServerDatabasePayload;
        applyServerState(data, true);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [applyServerState]);

  const masterStatusRef = useRef<MasterStatus>(masterStatus);
  masterStatusRef.current = masterStatus;

  const fetchMasterStatus = useCallback(async (): Promise<MasterStatus> => {
    try {
      const res = await fetch('/api/auth/master-status', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as MasterStatus;
        setMasterStatus(prev =>
          prev.envConfigured === data.envConfigured && prev.claimed === data.claimed ? prev : data
        );
        return data;
      }
    } catch {
      // Ignore
    }
    return masterStatusRef.current;
  }, []);

  const refreshAnalytics = useCallback(async (): Promise<AnalyticsSummary | null> => {
    const token = authTokenRef.current;
    if (!token) return null;
    try {
      const res = await fetch('/api/analytics', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as AnalyticsSummary;
      setAnalytics(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  // Sync with live server database via initial fetch + Server-Sent Events (/api/events)
  useEffect(() => {
    let isMounted = true;
    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const init = async () => {
      await Promise.all([fetchLatestState(), fetchMasterStatus()]);
    };

    const connectEventStream = () => {
      if (!isMounted || typeof EventSource === 'undefined') return;
      try {
        eventSource = new EventSource('/api/events');

        const handleSyncEvent = (event: MessageEvent) => {
          if (!isMounted || !event.data) return;
          try {
            const payload = JSON.parse(event.data) as ServerDatabasePayload;
            applyServerState(payload);
          } catch {
            // Ignore malformed SSE payload
          }
        };

        eventSource.addEventListener('state:init', handleSyncEvent as EventListener);
        eventSource.addEventListener('state:sync', handleSyncEvent as EventListener);

        eventSource.onerror = () => {
          eventSource?.close();
          eventSource = null;
          if (isMounted && !reconnectTimer) {
            reconnectTimer = setTimeout(() => {
              reconnectTimer = null;
              connectEventStream();
            }, 2500);
          }
        };
      } catch {
        // Ignore EventSource init error
      }
    };

    void init();
    connectEventStream();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void fetchLatestState();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      isMounted = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      eventSource?.close();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [applyServerState, fetchLatestState, fetchMasterStatus]);

  // Auto-refresh analytics for MASTER or WARDEN whenever state changes
  useEffect(() => {
    if (currentUser && (currentUser.role === 'MASTER' || currentUser.role === 'WARDEN')) {
      void refreshAnalytics();
    }
  }, [
    currentUser,
    allUsers.length,
    sameDayPasses.length,
    multiDayPasses.length,
    visitorPasses.length,
    gateLogs.length,
    defaulters.length,
    shuttleRegistrations.length,
    refreshAnalytics,
  ]);

  // Helper to send authenticated mutation to server and reconcile state immediately
  const postMutation = useCallback(
    async <T extends { state?: ServerDatabasePayload; error?: string; message?: string }>(
      url: string,
      method: 'POST' | 'PATCH' | 'DELETE',
      body?: unknown
    ): Promise<{ ok: boolean; data?: T; error?: string }> => {
      const headers: Record<string, string> = {};
      if (authTokenRef.current) {
        headers.Authorization = `Bearer ${authTokenRef.current}`;
      }
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
      }

      try {
        const res = await fetch(url, {
          method,
          headers: Object.keys(headers).length ? headers : undefined,
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });

        let parsed: T | undefined;
        try {
          parsed = (await res.json()) as T;
        } catch {
          parsed = undefined;
        }

        if (!res.ok) {
          const errMsg =
            parsed?.error || parsed?.message || `Server returned status ${res.status}.`;
          if (res.status === 401) {
            authTokenRef.current = null;
            setCurrentUser(null);
          }
          showToast('Action Blocked', errMsg, 'error');
          void fetchLatestState();
          return { ok: false, error: errMsg, data: parsed };
        }

        if (parsed?.state) {
          applyServerState(parsed.state);
        }
        return { ok: true, data: parsed };
      } catch {
        return { ok: false, error: 'Unable to reach live backend server.' };
      }
    },
    [applyServerState, fetchLatestState, showToast]
  );

  // =========================================================================
  // AUTHENTICATION HANDLERS (Memory Bearer Token)
  // =========================================================================

  const loginWithCredentials = async (
    role: UserRole,
    identifier: string,
    secret?: string
  ): Promise<ActionResult> => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, identifier, secret }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: User;
        state?: ServerDatabasePayload;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        return { ok: false, error: data.error || 'Authentication failed.' };
      }
      authTokenRef.current = data.token;
      if (data.state) applyServerState(data.state, true);
      setCurrentUser(data.user);
      showToast(`Signed In · ${data.user.role}`, `Welcome back, ${data.user.name}.`, 'success');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while contacting auth server.' };
    }
  };

  const claimMasterPasscode = async (email: string, passcode: string): Promise<ActionResult> => {
    try {
      const res = await fetch('/api/auth/master-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, passcode }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: User;
        state?: ServerDatabasePayload;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        return { ok: false, error: data.error || 'Failed to activate Master Control passcode.' };
      }
      authTokenRef.current = data.token;
      if (data.state) applyServerState(data.state, true);
      setMasterStatus({ envConfigured: false, claimed: true });
      setCurrentUser(data.user);
      showToast(
        'Master Access Control Activated',
        `Root governance console unlocked for ${data.user.name}.`,
        'success'
      );
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while initializing Master Access Control.' };
    }
  };

  const demoLogin = async (userId: string): Promise<ActionResult> => {
    try {
      const res = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: User;
        state?: ServerDatabasePayload;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        return { ok: false, error: data.error || 'Demo sign-in unavailable.' };
      }
      authTokenRef.current = data.token;
      if (data.state) applyServerState(data.state, true);
      setCurrentUser(data.user);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to reach server for demo sign-in.' };
    }
  };

  const logout = async () => {
    const token = authTokenRef.current;
    authTokenRef.current = null;
    setCurrentUser(null);
    setAnalytics(null);
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore network failure on logout
      }
    }
  };

  // =========================================================================
  // MASTER ACCESS CONTROL MUTATIONS
  // =========================================================================

  const createMasterUser = async (data: {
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
    initialSecret?: string;
  }): Promise<ActionResult> => {
    const res = await postMutation('/api/master/users', 'POST', data);
    if (res.ok) {
      showToast('Account Provisioned', `${data.name} added with ${data.role} role.`, 'success');
      void refreshAnalytics();
    }
    return { ok: res.ok, error: res.error };
  };

  const updateMasterUser = async (
    userId: string,
    patch: {
      role?: UserRole;
      isActive?: boolean;
      strikesCount?: number;
      department?: string;
      hostelBlock?: string;
      roomNumber?: string;
      resetSecret?: string;
    }
  ): Promise<ActionResult> => {
    const res = await postMutation(`/api/master/users/${encodeURIComponent(userId)}`, 'PATCH', patch);
    if (res.ok) {
      showToast('Access Record Updated', 'User permissions and status synchronized live.', 'success');
      void refreshAnalytics();
    }
    return { ok: res.ok, error: res.error };
  };

  const deleteMasterUser = async (userId: string): Promise<ActionResult> => {
    const res = await postMutation(`/api/master/users/${encodeURIComponent(userId)}`, 'DELETE');
    if (res.ok) {
      showToast('Account Removed', 'User revoked from campus directory.', 'info');
      void refreshAnalytics();
    }
    return { ok: res.ok, error: res.error };
  };

  const updateSystemSettings = async (patch: Partial<SystemSettings>): Promise<ActionResult> => {
    const res = await postMutation('/api/master/settings', 'PATCH', patch);
    if (res.ok) {
      showToast(
        'Campus Governance Rules Updated',
        'System curfew, penalties, and workflow rules enforced live.',
        'success'
      );
      void refreshAnalytics();
    }
    return { ok: res.ok, error: res.error };
  };

  const exportMasterData = async (
    format: 'json' | 'csv',
    dataset: 'all' | 'users' | 'logs' | 'defaulters' | 'audit' = 'all'
  ): Promise<ActionResult> => {
    const token = authTokenRef.current;
    if (!token) {
      return { ok: false, error: 'Authentication required to export institutional data.' };
    }
    try {
      const url = `/api/master/export?format=${encodeURIComponent(format)}&dataset=${encodeURIComponent(dataset)}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        showToast('Export Failed', errData.error || 'Could not export dataset.', 'error');
        return { ok: false, error: errData.error };
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download =
        format === 'json'
          ? `iimr-gatepass-snapshot-${new Date().toISOString().slice(0, 10)}.json`
          : `iimr-gatepass-${dataset}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      showToast(
        'Export Downloaded',
        `${format.toUpperCase()} export (${dataset}) generated cleanly.`,
        'success'
      );
      return { ok: true };
    } catch {
      return { ok: false, error: 'Failed to download export snapshot.' };
    }
  };

  // Live 1-second clock & countdown ticker
  useEffect(() => {
    const timer = setInterval(() => {
      setSimulatedTime(prev => new Date(prev.getTime() + 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const [curfewHour, curfewMinute] = (systemSettings.curfewTime || '23:00')
    .split(':')
    .map(n => Number(n) || 0);
  const simHour = simulatedTime.getHours();
  const simMinute = simulatedTime.getMinutes();
  const isCurfewActive =
    simHour > curfewHour || (simHour === curfewHour && simMinute >= curfewMinute) || simHour < 6;

  const advanceSimulatedTime = (minutes: number) => {
    setSimulatedTime(prev => new Date(prev.getTime() + minutes * 60000));
  };

  const resetSimulatedTime = () => {
    setSimulatedTime(new Date());
  };

  const isReadOnlyBlocked =
    systemSettings.maintenanceReadOnlyMode && currentUser?.role !== 'MASTER';

  // 1. Create Same-Day Out Pass
  const createSameDayPass = (data: {
    expectedExitTime: string;
    expectedReturnTime: string;
    reason: string;
  }): SameDayPass => {
    const user = currentUser || allUsers[0];
    const passCode = generate6DigitCode();
    const today = simulatedTime.toISOString().split('T')[0];
    const id = `pass-sd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = simulatedTime.toISOString();
    const autoApproved = systemSettings.autoApproveSameDay;

    const newPass: SameDayPass = {
      id,
      studentId: user.id,
      studentName: user.name,
      studentCode: user.studentId || 'STU-000',
      department: user.department || 'Undergraduate',
      hostelRoom: `${user.hostelBlock || ''} ${user.roomNumber || ''}`.trim(),
      phone: user.phone,
      passCode,
      validDate: today,
      expectedExitTime: data.expectedExitTime,
      expectedReturnTime: data.expectedReturnTime,
      reason: data.reason,
      status: autoApproved ? 'APPROVED' : 'PENDING_APPROVAL',
      createdAt,
    };

    if (!isReadOnlyBlocked) {
      setSameDayPasses(prev => [newPass, ...prev]);
      const notif: NotificationLog = {
        id: `notif-${Date.now()}`,
        recipientName: user.name,
        recipientContact: user.phone,
        channel: 'SMS',
        title: autoApproved ? 'Same-Day Pass Approved Instantly' : 'Same-Day Pass Awaiting Approval',
        message: `Your Out Pass #${passCode} is ${autoApproved ? 'active' : 'queued for Warden clearance'} for today. Return curfew is ${systemSettings.curfewTime}.`,
        timestamp: createdAt,
        status: 'DELIVERED',
      };
      setNotifications(prev => [notif, ...prev]);

      showToast(
        `Same-Day Pass #${passCode} ${autoApproved ? 'Issued' : 'Submitted'}`,
        autoApproved
          ? `Digital QR pass active immediately. Return curfew is ${systemSettings.curfewTime}.`
          : 'Sent to Warden queue per campus policy.',
        autoApproved ? 'success' : 'info'
      );
    }

    void postMutation('/api/passes/same-day', 'POST', {
      id,
      userId: user.id,
      passCode,
      validDate: today,
      expectedExitTime: data.expectedExitTime,
      expectedReturnTime: data.expectedReturnTime,
      reason: data.reason,
      createdAt,
    });

    return newPass;
  };

  // 2. Create Multi-Day Leave Pass
  const createMultiDayPass = (data: {
    departureDate: string;
    returnDate: string;
    destinationAddress: string;
    reason: string;
  }): MultiDayPass => {
    const user = currentUser || allUsers[0];
    const passCode = generate6DigitCode();
    const parentOtpCode = generate6DigitCode();
    const id = `pass-md-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = simulatedTime.toISOString();

    const newPass: MultiDayPass = {
      id,
      studentId: user.id,
      studentName: user.name,
      studentCode: user.studentId || 'STU-000',
      department: user.department || 'Engineering',
      hostelRoom: `${user.hostelBlock || ''} ${user.roomNumber || ''}`.trim(),
      phone: user.phone,
      parentName: user.parentName || 'Guardian',
      parentPhone: user.parentPhone || '+91 98000 00000',
      passCode,
      departureDate: data.departureDate,
      returnDate: data.returnDate,
      destinationAddress: data.destinationAddress,
      reason: data.reason,
      parentVerified: !systemSettings.requireParentOtpForMultiDay,
      parentOtpCode,
      status: 'PENDING_APPROVAL',
      createdAt,
    };

    if (!isReadOnlyBlocked) {
      setMultiDayPasses(prev => [newPass, ...prev]);
      const parentNotif: NotificationLog = {
        id: `notif-${Date.now()}-parent`,
        recipientName: user.parentName || 'Parent',
        recipientContact: user.parentPhone || 'Parent Phone',
        channel: 'SMS',
        title: 'Parental Consent Verification Required',
        message: `${user.name} applied for multi-day leave to ${data.destinationAddress}. Your verification OTP is: ${parentOtpCode}.`,
        timestamp: createdAt,
        status: 'DELIVERED',
      };
      setNotifications(prev => [parentNotif, ...prev]);
    }

    void postMutation('/api/passes/multi-day', 'POST', {
      id,
      userId: user.id,
      passCode,
      parentOtpCode,
      departureDate: data.departureDate,
      returnDate: data.returnDate,
      destinationAddress: data.destinationAddress,
      reason: data.reason,
      createdAt,
    });

    return newPass;
  };

  const verifyParentOtp = (passId: string, enteredOtp: string): boolean => {
    const pass = multiDayPasses.find(p => p.id === passId);
    if (!pass) return false;
    if (isReadOnlyBlocked) {
      void postMutation(`/api/passes/multi-day/${encodeURIComponent(passId)}/verify-parent`, 'POST', {
        enteredOtp,
        timestamp: simulatedTime.toISOString(),
      });
      return false;
    }

    if (pass.parentOtpCode === enteredOtp.trim()) {
      const ts = simulatedTime.toISOString();
      setMultiDayPasses(prev =>
        prev.map(p => (p.id === passId ? { ...p, parentVerified: true } : p))
      );

      const notif: NotificationLog = {
        id: `notif-${Date.now()}`,
        recipientName: pass.studentName,
        recipientContact: pass.phone,
        channel: 'SMS',
        title: 'Parent Verification Confirmed',
        message: `Guardian consent confirmed for leave pass #${pass.passCode}. Awaiting final Warden approval.`,
        timestamp: ts,
        status: 'DELIVERED',
      };
      setNotifications(prev => [notif, ...prev]);

      void postMutation(`/api/passes/multi-day/${encodeURIComponent(passId)}/verify-parent`, 'POST', {
        enteredOtp,
        timestamp: ts,
      });
      return true;
    }
    return false;
  };

  const resendParentOtp = (passId: string): string => {
    const newOtp = generate6DigitCode();
    const ts = simulatedTime.toISOString();
    if (!isReadOnlyBlocked) {
      setMultiDayPasses(prev =>
        prev.map(p => (p.id === passId ? { ...p, parentOtpCode: newOtp } : p))
      );
      const pass = multiDayPasses.find(p => p.id === passId);
      if (pass) {
        const parentNotif: NotificationLog = {
          id: `notif-${Date.now()}-resend`,
          recipientName: pass.parentName,
          recipientContact: pass.parentPhone,
          channel: 'SMS',
          title: 'New Verification OTP (Leave Pass)',
          message: `Your new OTP for ${pass.studentName}'s leave application is: ${newOtp}.`,
          timestamp: ts,
          status: 'DELIVERED',
        };
        setNotifications(prev => [parentNotif, ...prev]);
      }
    }
    void postMutation(`/api/passes/multi-day/${encodeURIComponent(passId)}/resend-otp`, 'POST', {
      newOtp,
      timestamp: ts,
    });
    return newOtp;
  };

  // 3. Create Visitor & Family Entry Request
  const createVisitorPass = (data: {
    visitorName: string;
    visitorPhone: string;
    relationship: string;
    address: string;
    purpose: string;
    arrivalScheduled: string;
    idProofType: string;
    idProofUrl: string;
  }): VisitorPass => {
    const user = currentUser || allUsers[0];
    const passCode = generate6DigitCode();
    const id = `pass-vis-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = simulatedTime.toISOString();

    const newPass: VisitorPass = {
      id,
      hostStudentId: user.id,
      hostStudentName: user.name,
      hostStudentCode: user.studentId || 'STU-000',
      hostRoom: `${user.hostelBlock || ''} ${user.roomNumber || ''}`.trim(),
      passCode,
      visitorName: data.visitorName,
      visitorPhone: data.visitorPhone,
      relationship: data.relationship,
      address: data.address,
      purpose: data.purpose,
      arrivalScheduled: data.arrivalScheduled,
      idProofType: data.idProofType,
      idProofUrl: data.idProofUrl,
      status: 'PENDING_APPROVAL',
      createdAt,
    };

    if (!isReadOnlyBlocked) {
      setVisitorPasses(prev => [newPass, ...prev]);
      const notif: NotificationLog = {
        id: `notif-${Date.now()}`,
        recipientName: user.name,
        recipientContact: user.phone,
        channel: 'SMS',
        title: 'Visitor Entry Submitted for Review',
        message: `Visitor entry request for ${data.visitorName} (${data.relationship}) submitted to Chief Warden for security clearance.`,
        timestamp: createdAt,
        status: 'DELIVERED',
      };
      setNotifications(prev => [notif, ...prev]);

      showToast(
        `Visitor Request #${passCode} Submitted`,
        `Sent live to Chief Warden for ${data.visitorName}.`,
        'info'
      );
    }

    void postMutation('/api/passes/visitor', 'POST', {
      id,
      userId: user.id,
      passCode,
      ...data,
      createdAt,
    });

    return newPass;
  };

  // Warden / Master Approval / Rejection
  const approvePass = (passId: string, passType: PassType, notes = 'Approved by Chief Warden') => {
    const approverName = currentUser ? currentUser.name : 'Chief Warden';
    const reviewedAt = simulatedTime.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const finalNotes = notes.trim() || 'Approved by Concerned Department.';
    const ts = simulatedTime.toISOString();

    if (!isReadOnlyBlocked) {
      if (passType === 'MULTI_DAY') {
        const target = multiDayPasses.find(p => p.id === passId);
        setMultiDayPasses(prev =>
          prev.map(p =>
            p.id === passId
              ? { ...p, status: 'APPROVED', approvedBy: approverName, approvalNotes: finalNotes, reviewedAt }
              : p
          )
        );
        if (target) {
          setNotifications(prev => [
            {
              id: `notif-${Date.now()}`,
              recipientName: target.studentName,
              recipientContact: target.phone,
              channel: 'SMS',
              title: 'Multi-Day Leave Approved',
              message: `Your leave to ${target.destinationAddress} was approved. Gate Pass OTP: ${target.passCode}. Remarks: ${finalNotes}`,
              timestamp: ts,
              status: 'DELIVERED',
            },
            ...prev,
          ]);
          showToast(
            `Outpass #${target.passCode} Approved`,
            `Digital QR Gate Pass generated for ${target.studentName} (${target.studentCode}).`,
            'success'
          );
        }
      } else if (passType === 'VISITOR') {
        const target = visitorPasses.find(p => p.id === passId);
        setVisitorPasses(prev =>
          prev.map(p =>
            p.id === passId
              ? { ...p, status: 'APPROVED', approvedBy: approverName, approvalNotes: finalNotes, reviewedAt }
              : p
          )
        );
        if (target) {
          setNotifications(prev => [
            {
              id: `notif-${Date.now()}-vis`,
              recipientName: target.visitorName,
              recipientContact: target.visitorPhone,
              channel: 'SMS',
              title: 'Campus Visitor Access Granted',
              message: `Visitor entry approved for host student ${target.hostStudentName}. Pass Key: ${target.passCode}. Remarks: ${finalNotes}`,
              timestamp: ts,
              status: 'DELIVERED',
            },
            ...prev,
          ]);
          showToast(
            `Visitor Pass #${target.passCode} Approved`,
            `Gate entry cleared for ${target.visitorName} (Host: ${target.hostStudentName}).`,
            'success'
          );
        }
      } else if (passType === 'SAME_DAY') {
        const target = sameDayPasses.find(p => p.id === passId);
        setSameDayPasses(prev =>
          prev.map(p => (p.id === passId ? { ...p, status: 'APPROVED' } : p))
        );
        if (target) {
          showToast(
            `Same-Day Pass #${target.passCode} Approved`,
            `Cleared for ${target.studentName}.`,
            'success'
          );
        }
      }
    }

    void postMutation(`/api/passes/${encodeURIComponent(passType)}/${encodeURIComponent(passId)}/approve`, 'POST', {
      approverName,
      notes: finalNotes,
      reviewedAt,
      timestamp: ts,
    });
  };

  const rejectPass = (
    passId: string,
    passType: PassType,
    notes = 'Request declined by Concerned Department.'
  ) => {
    const approverName = currentUser ? currentUser.name : 'Chief Warden';
    const reviewedAt = simulatedTime.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const finalNotes = notes.trim() || 'Request declined by Concerned Department.';

    if (!isReadOnlyBlocked) {
      if (passType === 'MULTI_DAY') {
        const target = multiDayPasses.find(p => p.id === passId);
        setMultiDayPasses(prev =>
          prev.map(p =>
            p.id === passId
              ? { ...p, status: 'REJECTED', approvedBy: approverName, approvalNotes: finalNotes, reviewedAt }
              : p
          )
        );
        if (target) {
          showToast(
            `Leave #${target.passCode} Rejected`,
            `Student ${target.studentCode} has been notified with department remarks.`,
            'error'
          );
        }
      } else if (passType === 'VISITOR') {
        const target = visitorPasses.find(p => p.id === passId);
        setVisitorPasses(prev =>
          prev.map(p =>
            p.id === passId
              ? { ...p, status: 'REJECTED', approvedBy: approverName, approvalNotes: finalNotes, reviewedAt }
              : p
          )
        );
        if (target) {
          showToast(
            `Visitor Pass #${target.passCode} Rejected`,
            `Host ${target.hostStudentCode} has been notified with department remarks.`,
            'error'
          );
        }
      } else if (passType === 'SAME_DAY') {
        const target = sameDayPasses.find(p => p.id === passId);
        setSameDayPasses(prev =>
          prev.map(p => (p.id === passId ? { ...p, status: 'REJECTED' } : p))
        );
        if (target) {
          showToast(`Same-Day Pass #${target.passCode} Rejected`, 'Student notified.', 'error');
        }
      }
    }

    void postMutation(`/api/passes/${encodeURIComponent(passType)}/${encodeURIComponent(passId)}/reject`, 'POST', {
      approverName,
      notes: finalNotes,
      reviewedAt,
    });
  };

  // AI Assessment via Server-Side Gemini API + live sync
  const runAiAssessment = async (passId: string, passType: 'MULTI_DAY' | 'VISITOR') => {
    await postMutation(`/api/passes/${encodeURIComponent(passType)}/${encodeURIComponent(passId)}/ai-assess`, 'POST', {});
  };

  // Guard Pass Code Lookup
  const lookupPass = (code: string): {
    found: boolean;
    passType?: PassType;
    passData?: SameDayPass | MultiDayPass | VisitorPass;
    message?: string;
  } => {
    const clean = code.trim().replace(/-/g, '');
    if (!clean) return { found: false, message: 'Please enter a pass code or scan QR.' };

    const sd = sameDayPasses.find(p => p.passCode === clean);
    if (sd) return { found: true, passType: 'SAME_DAY', passData: sd };

    const md = multiDayPasses.find(p => p.passCode === clean);
    if (md) return { found: true, passType: 'MULTI_DAY', passData: md };

    const vis = visitorPasses.find(p => p.passCode === clean);
    if (vis) return { found: true, passType: 'VISITOR', passData: vis };

    return { found: false, message: `No active pass found matching code #${clean}.` };
  };

  const lookupPassFromServer = async (code: string): Promise<{
    found: boolean;
    passType?: PassType;
    passData?: SameDayPass | MultiDayPass | VisitorPass;
    message?: string;
  }> => {
    const clean = code.trim().replace(/-/g, '');
    if (!clean) return { found: false, message: 'Please enter a pass code or scan QR.' };
    const token = authTokenRef.current;
    if (!token) {
      return lookupPass(clean);
    }
    try {
      const res = await fetch(`/api/gate/lookup/${encodeURIComponent(clean)}`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        found?: boolean;
        passType?: PassType;
        passData?: SameDayPass | MultiDayPass | VisitorPass;
        message?: string;
      };
      if (res.ok && data.found && data.passType && data.passData) {
        return { found: true, passType: data.passType, passData: data.passData };
      }
      return { found: false, message: data.message || `No active pass found matching code #${clean}.` };
    } catch {
      return lookupPass(clean);
    }
  };

  // Gate Guard Execution (EXIT / ENTRY)
  const processGateAction = (
    passId: string,
    passType: PassType,
    action: 'EXIT' | 'ENTRY',
    notes = ''
  ): { success: boolean; isLate?: boolean; fineApplied?: number; message: string } => {
    const timestamp = simulatedTime.toISOString();
    const guardName = currentUser?.name || 'Gate Guard';
    const guardId = currentUser?.id || 'guard-system';
    const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const configuredFine = systemSettings.lateFineAmount ?? 15;
    const maxStrikes = systemSettings.maxStrikes ?? 3;

    const syncToServer = () => {
      void postMutation('/api/gate/action', 'POST', {
        passId,
        passType,
        action,
        notes,
        guardId,
        guardName,
        simulatedTimeIso: timestamp,
        localHour: simulatedTime.getHours(),
        localMinute: simulatedTime.getMinutes(),
        logId,
      });
    };

    if (isReadOnlyBlocked) {
      syncToServer();
      return {
        success: false,
        message: 'System is currently in Master Read-Only Maintenance Mode. Contact Master Administrator.',
      };
    }

    if (passType === 'SAME_DAY') {
      const pass = sameDayPasses.find(p => p.id === passId);
      if (!pass) return { success: false, message: 'Pass record not found.' };

      if (action === 'EXIT') {
        setSameDayPasses(prev =>
          prev.map(p => (p.id === passId ? { ...p, status: 'OUT', actualExitAt: timestamp } : p))
        );

        const newLog: GateLog = {
          id: logId,
          passId,
          passType,
          passCode: pass.passCode,
          subjectName: pass.studentName,
          subjectIdentifier: pass.studentCode,
          guardId,
          guardName,
          gateName: 'Main Campus North Gate 1',
          action: 'EXIT',
          timestamp,
          notes: notes || 'Student checked OUT cleanly.',
        };
        setGateLogs(prev => [newLog, ...prev]);
        showToast(
          'Campus Exit Recorded',
          `${pass.studentName} (${pass.studentCode}) exited via North Gate 1.`,
          'info'
        );
        syncToServer();

        return { success: true, message: `Exit verified for ${pass.studentName}. Status updated to OUT.` };
      } else {
        const currentSimHour = simulatedTime.getHours();
        const currentSimMinute = simulatedTime.getMinutes();
        const isLate =
          currentSimHour > curfewHour ||
          (currentSimHour === curfewHour && currentSimMinute > curfewMinute) ||
          currentSimHour < 6;

        let fineApplied = 0;
        let newStatus: typeof pass.status = 'RETURNED';

        if (isLate) {
          newStatus = 'LATE_RETURN';
          fineApplied = configuredFine;
          const delayMins =
            currentSimHour >= curfewHour
              ? Math.max(1, (currentSimHour - curfewHour) * 60 + (currentSimMinute - curfewMinute))
              : currentSimMinute + 60;
          const targetStudent = allUsers.find(u => u.id === pass.studentId);
          const newStrikeCount = (targetStudent?.strikesCount || 0) + 1;

          setAllUsers(prev =>
            prev.map(u => (u.id === pass.studentId ? { ...u, strikesCount: newStrikeCount } : u))
          );

          const defaulterRecord: DefaulterRecord = {
            id: `def-${Date.now()}`,
            studentId: pass.studentId,
            studentName: pass.studentName,
            studentCode: pass.studentCode,
            hostelRoom: pass.hostelRoom,
            passId,
            passType: 'SAME_DAY',
            passCode: pass.passCode,
            expectedReturn: `${systemSettings.curfewTime} (Curfew)`,
            actualReturn: `${simulatedTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (Late Entry)`,
            delayMinutes: delayMins,
            fineAmount: fineApplied,
            strikeCount: newStrikeCount,
            status: 'UNPAID',
            createdAt: timestamp,
          };
          setDefaulters(prev => [defaulterRecord, ...prev]);

          const studentAlert: NotificationLog = {
            id: `notif-${Date.now()}-late-stu`,
            recipientName: pass.studentName,
            recipientContact: pass.phone,
            channel: 'SMS',
            title: `Curfew Violation: Strike ${newStrikeCount} of ${maxStrikes}`,
            message: `Clocked in late at ${simulatedTime.toLocaleTimeString()}. Curfew (${systemSettings.curfewTime}) breached. Fixed fine of $${fineApplied} levied. Strike ${newStrikeCount}/${maxStrikes} registered.`,
            timestamp,
            status: 'DELIVERED',
          };

          const wardenAlert: NotificationLog = {
            id: `notif-${Date.now()}-late-wrd`,
            recipientName: 'Chief Warden',
            recipientContact: 'warden@campus.edu',
            channel: 'EMAIL',
            title: `LATE_ENTRY Flag: ${pass.studentName} (${pass.studentCode})`,
            message: `${pass.studentName} returned at ${simulatedTime.toLocaleTimeString()} (${delayMins} min delay). Disciplinary Strike ${newStrikeCount}/${maxStrikes} added.`,
            timestamp,
            status: 'DELIVERED',
          };

          setNotifications(prev => [studentAlert, wardenAlert, ...prev]);
        }

        setSameDayPasses(prev =>
          prev.map(p =>
            p.id === passId
              ? { ...p, status: newStatus, actualReturnAt: timestamp }
              : p
          )
        );

        const newLog: GateLog = {
          id: logId,
          passId,
          passType,
          passCode: pass.passCode,
          subjectName: pass.studentName,
          subjectIdentifier: pass.studentCode,
          guardId,
          guardName,
          gateName: 'Main Campus North Gate 1',
          action: 'ENTRY',
          timestamp,
          isCurfewViolation: isLate,
          notes: isLate
            ? `Curfew Violation: Inbound past ${systemSettings.curfewTime}. Fixed $${configuredFine} fine levied.`
            : (notes || 'Timely return within curfew hours.'),
        };
        setGateLogs(prev => [newLog, ...prev]);
        showToast(
          isLate ? 'Curfew Violation Recorded' : 'Campus Re-Entry Recorded',
          isLate
            ? `${pass.studentName} checked in late past ${systemSettings.curfewTime}. $${configuredFine} fine & strike applied.`
            : `${pass.studentName} (${pass.studentCode}) returned within curfew.`,
          isLate ? 'error' : 'success'
        );
        syncToServer();

        return {
          success: true,
          isLate,
          fineApplied: isLate ? fineApplied : 0,
          message: isLate
            ? `Late entry recorded! Returned past ${systemSettings.curfewTime} curfew. Fixed $${configuredFine} fine & strike applied.`
            : `Return entry verified for ${pass.studentName}. Welcome back!`,
        };
      }
    } else if (passType === 'MULTI_DAY') {
      const pass = multiDayPasses.find(p => p.id === passId);
      if (!pass) return { success: false, message: 'Pass not found.' };

      if (action === 'EXIT') {
        setMultiDayPasses(prev =>
          prev.map(p => (p.id === passId ? { ...p, status: 'OUT', actualExitAt: timestamp } : p))
        );
        const log: GateLog = {
          id: logId,
          passId,
          passType,
          passCode: pass.passCode,
          subjectName: pass.studentName,
          subjectIdentifier: pass.studentCode,
          guardId,
          guardName,
          gateName: 'Main Campus North Gate 1',
          action: 'EXIT',
          timestamp,
          notes: notes || 'Student departing for multi-day leave.',
        };
        setGateLogs(prev => [log, ...prev]);
        showToast(
          'Campus Exit Recorded',
          `${pass.studentName} departed for multi-day leave.`,
          'info'
        );
        syncToServer();
        return { success: true, message: `Departure recorded for ${pass.studentName}.` };
      } else {
        setMultiDayPasses(prev =>
          prev.map(p => (p.id === passId ? { ...p, status: 'RETURNED', actualReturnAt: timestamp } : p))
        );
        const log: GateLog = {
          id: logId,
          passId,
          passType,
          passCode: pass.passCode,
          subjectName: pass.studentName,
          subjectIdentifier: pass.studentCode,
          guardId,
          guardName,
          gateName: 'Main Campus North Gate 1',
          action: 'ENTRY',
          timestamp,
          notes: notes || 'Student returned from multi-day leave.',
        };
        setGateLogs(prev => [log, ...prev]);
        showToast(
          'Campus Re-Entry Recorded',
          `${pass.studentName} (${pass.studentCode}) returned from multi-day leave.`,
          'success'
        );
        syncToServer();
        return { success: true, message: `Return recorded for ${pass.studentName}.` };
      }
    } else {
      const pass = visitorPasses.find(p => p.id === passId);
      if (!pass) return { success: false, message: 'Visitor pass not found.' };

      if (action === 'EXIT') {
        setVisitorPasses(prev =>
          prev.map(p => (p.id === passId ? { ...p, status: 'DEPARTED', actualExitAt: timestamp } : p))
        );
        const log: GateLog = {
          id: logId,
          passId,
          passType,
          passCode: pass.passCode,
          subjectName: pass.visitorName,
          subjectIdentifier: pass.visitorPhone,
          guardId,
          guardName,
          gateName: 'Main Campus North Gate 1',
          action: 'VISITOR_EXIT',
          timestamp,
          notes: notes || `Visitor departed campus. Host: ${pass.hostStudentName}.`,
        };
        setGateLogs(prev => [log, ...prev]);
        showToast(
          'Visitor Departure Logged',
          `${pass.visitorName} checked out of campus.`,
          'info'
        );
        syncToServer();
        return { success: true, message: `Visitor departure logged for ${pass.visitorName}.` };
      } else {
        setVisitorPasses(prev =>
          prev.map(p => (p.id === passId ? { ...p, status: 'IN_CAMPUS', actualEntryAt: timestamp } : p))
        );
        const log: GateLog = {
          id: logId,
          passId,
          passType,
          passCode: pass.passCode,
          subjectName: pass.visitorName,
          subjectIdentifier: pass.visitorPhone,
          guardId,
          guardName,
          gateName: 'Main Campus North Gate 1',
          action: 'VISITOR_ENTRY',
          timestamp,
          notes: notes || `Visitor ID checked and permitted inside campus. Host: ${pass.hostStudentName}.`,
        };
        setGateLogs(prev => [log, ...prev]);
        showToast(
          'Visitor Entry Granted',
          `${pass.visitorName} checked in (Host: ${pass.hostStudentName}).`,
          'success'
        );
        syncToServer();
        return { success: true, message: `Visitor ${pass.visitorName} entered campus.` };
      }
    }
  };

  const waiveFine = (defaulterId: string, reason: string) => {
    const waivedBy = currentUser?.name || 'Chief Warden';
    const waiverReason = reason || 'Excused with approved medical / emergency justification.';
    if (!isReadOnlyBlocked) {
      setDefaulters(prev =>
        prev.map(d =>
          d.id === defaulterId
            ? {
                ...d,
                status: 'WAIVED_BY_ADMIN',
                waivedBy,
                waiverReason,
              }
            : d
        )
      );
      showToast('Fine Waived', 'Defaulter fine updated live across portals.', 'success');
    }
    void postMutation(`/api/defaulters/${encodeURIComponent(defaulterId)}/waive`, 'POST', {
      waivedBy,
      reason: waiverReason,
    });
  };

  const payFine = (defaulterId: string) => {
    if (!isReadOnlyBlocked) {
      setDefaulters(prev =>
        prev.map(d => (d.id === defaulterId ? { ...d, status: 'PAID' } : d))
      );
      showToast('Fine Paid', 'Curfew penalty marked as PAID.', 'success');
    }
    void postMutation(`/api/defaulters/${encodeURIComponent(defaulterId)}/pay`, 'POST', {});
  };

  const clearNotification = (notifId: string) => {
    if (!isReadOnlyBlocked) {
      setNotifications(prev => prev.filter(n => n.id !== notifId));
    }
    void postMutation(`/api/notifications/${encodeURIComponent(notifId)}`, 'DELETE');
  };

  // =========================================================================
  // SHUTTLE DISPATCH & STOP DEMAND ACTIONS
  // =========================================================================

  const launchShuttleTrip = (data: {
    routeName: string;
    busNumber: string;
    departureWindow: string;
    stops: ShuttleStopConfig[];
  }): ShuttleTrip => {
    const driver = currentUser?.role === 'DRIVER' ? currentUser : allUsers.find(u => u.role === 'DRIVER');
    const id = `trip-shuttle-${Date.now()}`;
    const launchedAt = simulatedTime.toISOString();

    const outCount = new Set([
      ...sameDayPasses.filter(p => p.status === 'OUT').map(p => p.studentId),
      ...multiDayPasses.filter(p => p.status === 'OUT').map(p => p.studentId),
    ]).size;

    const newTrip: ShuttleTrip = {
      id,
      routeName: data.routeName,
      busNumber: data.busNumber,
      driverId: driver?.id || 'user-driver-1',
      driverName: driver?.name || 'Ramesh Verma',
      driverPhone: driver?.phone || '+91 98260 55441',
      departureWindow: data.departureWindow,
      status: 'OPEN',
      launchedAt,
      targetedOutCount: outCount,
      stops: data.stops,
    };

    if (!isReadOnlyBlocked) {
      setShuttleTrips(prev => [
        newTrip,
        ...prev.map(t =>
          t.status === 'OPEN' || t.status === 'IN_TRANSIT' ? { ...t, status: 'COMPLETED' as const } : t
        ),
      ]);

      showToast(
        'Shuttle Stop Check-In Launched',
        `Notification sent to ${outCount} outside-campus student(s) to select their stop & pickup time.`,
        'success'
      );
    }

    void postMutation('/api/shuttle/trips', 'POST', {
      id,
      routeName: data.routeName,
      busNumber: data.busNumber,
      driverId: driver?.id,
      driverName: driver?.name,
      driverPhone: driver?.phone,
      departureWindow: data.departureWindow,
      stops: data.stops,
      launchedAt,
    });

    return newTrip;
  };

  const updateShuttleStopStatus = (tripId: string, stopId: string, status: ShuttleStopStatus) => {
    const ts = simulatedTime.toISOString();
    if (!isReadOnlyBlocked) {
      setShuttleTrips(prev =>
        prev.map(t => {
          if (t.id !== tripId) return t;
          const updatedStops = t.stops.map(s => {
            if (s.id === stopId) {
              return {
                ...s,
                status,
                arrivedAt: status === 'ARRIVED' ? ts : s.arrivedAt,
                departedAt: status === 'DEPARTED' || status === 'SKIPPED' ? ts : s.departedAt,
              };
            }
            if (status === 'ARRIVED' && s.status === 'ARRIVED') {
              return { ...s, status: 'DEPARTED' as const, departedAt: ts };
            }
            return s;
          });
          const allDone = updatedStops.every(s => s.status === 'DEPARTED' || s.status === 'SKIPPED');
          const nextStatus: ShuttleTrip['status'] = allDone
            ? 'COMPLETED'
            : status === 'ARRIVED' || status === 'DEPARTED'
            ? 'IN_TRANSIT'
            : t.status;
          return { ...t, stops: updatedStops, status: nextStatus };
        })
      );

      const trip = shuttleTrips.find(t => t.id === tripId);
      const stop = trip?.stops.find(s => s.id === stopId);
      if (stop) {
        showToast(
          `${stop.code} Marked ${status}`,
          status === 'ARRIVED'
            ? `Waiting students at ${stop.name} notified.`
            : status === 'SKIPPED'
            ? `${stop.code} skipped with 0 waiting passengers.`
            : `Bus departed ${stop.name}.`,
          status === 'SKIPPED' ? 'info' : 'success'
        );
      }
    }

    void postMutation(
      `/api/shuttle/trips/${encodeURIComponent(tripId)}/stops/${encodeURIComponent(stopId)}/status`,
      'POST',
      { status, timestamp: ts }
    );
  };

  const registerForShuttle = (data: {
    tripId: string;
    stopId: string;
    expectedArrivalTime: string;
    passId?: string;
    passCode?: string;
    notes?: string;
  }): ShuttleRegistration | null => {
    const user = currentUser;
    const trip = shuttleTrips.find(t => t.id === data.tripId);
    const stop = trip?.stops.find(s => s.id === data.stopId);
    if (!user || !trip || !stop) return null;

    const activePass =
      sameDayPasses.find(
        p => p.studentId === user.id && (p.status === 'OUT' || p.status === 'APPROVED')
      ) ||
      multiDayPasses.find(
        p => p.studentId === user.id && (p.status === 'OUT' || p.status === 'APPROVED')
      );

    const registeredAt = simulatedTime.toISOString();
    const existing = shuttleRegistrations.find(
      r => r.tripId === data.tripId && r.studentId === user.id && r.status !== 'CANCELLED'
    );

    const reg: ShuttleRegistration = existing
      ? {
          ...existing,
          stopId: stop.id,
          stopCode: stop.code,
          stopName: stop.name,
          expectedArrivalTime: data.expectedArrivalTime,
          passId: data.passId || activePass?.id || existing.passId,
          passCode: data.passCode || activePass?.passCode || existing.passCode,
          notes: data.notes ?? existing.notes,
          registeredAt,
        }
      : {
          id: `sreg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          tripId: data.tripId,
          studentId: user.id,
          studentName: user.name,
          studentCode: user.studentId || 'STU-000',
          phone: user.phone,
          passId: data.passId || activePass?.id || 'walk-on',
          passCode: data.passCode || activePass?.passCode || '000000',
          stopId: stop.id,
          stopCode: stop.code,
          stopName: stop.name,
          expectedArrivalTime: data.expectedArrivalTime,
          status: 'REGISTERED',
          registeredAt,
          notes: data.notes,
        };

    if (!isReadOnlyBlocked) {
      setShuttleRegistrations(prev =>
        existing ? prev.map(r => (r.id === existing.id ? reg : r)) : [reg, ...prev]
      );

      showToast(
        `Pickup Confirmed at ${stop.code}`,
        `Driver ${trip.driverName} can now see your ${data.expectedArrivalTime} pickup at ${stop.name}.`,
        'success'
      );
    }

    void postMutation('/api/shuttle/register', 'POST', {
      id: reg.id,
      tripId: data.tripId,
      studentId: user.id,
      stopId: data.stopId,
      expectedArrivalTime: data.expectedArrivalTime,
      passId: reg.passId,
      passCode: reg.passCode,
      notes: data.notes,
      registeredAt,
    });

    return isReadOnlyBlocked ? null : reg;
  };

  const updateShuttleRegistrationStatus = (regId: string, status: ShuttleRegistrationStatus) => {
    const ts = simulatedTime.toISOString();
    const target = shuttleRegistrations.find(r => r.id === regId);
    if (!isReadOnlyBlocked) {
      setShuttleRegistrations(prev =>
        prev.map(r =>
          r.id === regId
            ? {
                ...r,
                status,
                boardedAt: status === 'BOARDED' ? ts : r.boardedAt,
              }
            : r
        )
      );

      if (target) {
        showToast(
          status === 'BOARDED'
            ? `${target.studentName} Boarded`
            : status === 'AT_STOP'
            ? 'Marked Waiting at Stop'
            : 'Pickup Cancelled',
          status === 'BOARDED'
            ? `Checked in at ${target.stopCode} (#${target.passCode}).`
            : `${target.stopCode} — ${target.stopName}`,
          status === 'CANCELLED' ? 'info' : 'success'
        );
      }
    }

    void postMutation(`/api/shuttle/registrations/${encodeURIComponent(regId)}/status`, 'POST', {
      status,
      timestamp: ts,
    });
  };

  const boardStudentByPassCode = async (
    tripId: string,
    stopId: string,
    passCode: string
  ): Promise<{ success: boolean; message: string }> => {
    const cleanCode = passCode.trim().replace(/-/g, '');
    if (!cleanCode) {
      return { success: false, message: 'Enter a 6-digit GatePass OTP code.' };
    }

    const res = await postMutation<{
      success?: boolean;
      message?: string;
      state?: ServerDatabasePayload;
    }>('/api/shuttle/board-by-code', 'POST', {
      tripId,
      stopId,
      passCode: cleanCode,
      timestamp: simulatedTime.toISOString(),
    });

    if (res.ok && res.data && typeof res.data.success === 'boolean') {
      if (res.data.success) {
        showToast('Passenger Boarded via QR/OTP', res.data.message || 'Checked in.', 'success');
      }
      return { success: res.data.success, message: res.data.message || 'Processed.' };
    }

    return {
      success: false,
      message: res.error || 'Unable to verify GatePass code with live server.',
    };
  };

  return (
    <GateContext.Provider
      value={{
        currentUser,
        allUsers,
        isAuthenticated: Boolean(currentUser),
        masterStatus,
        fetchMasterStatus,
        loginWithCredentials,
        claimMasterPasscode,
        demoLogin,
        logout,
        systemSettings,
        auditLogs,
        analytics,
        refreshAnalytics,
        createMasterUser,
        updateMasterUser,
        deleteMasterUser,
        updateSystemSettings,
        exportMasterData,
        sameDayPasses,
        multiDayPasses,
        visitorPasses,
        gateLogs,
        defaulters,
        notifications,
        simulatedTime,
        setSimulatedTime,
        advanceSimulatedTime,
        resetSimulatedTime,
        isCurfewActive,
        createSameDayPass,
        createMultiDayPass,
        verifyParentOtp,
        resendParentOtp,
        createVisitorPass,
        approvePass,
        rejectPass,
        runAiAssessment,
        lookupPass,
        lookupPassFromServer,
        processGateAction,
        waiveFine,
        payFine,
        clearNotification,
        shuttleTrips,
        shuttleRegistrations,
        launchShuttleTrip,
        updateShuttleStopStatus,
        registerForShuttle,
        updateShuttleRegistrationStatus,
        boardStudentByPassCode,
        toasts,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </GateContext.Provider>
  );
};

export const useGate = (): GateContextType => {
  const context = useContext(GateContext);
  if (!context) {
    throw new Error('useGate must be used within a GateProvider');
  }
  return context;
};
