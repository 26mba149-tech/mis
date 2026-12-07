import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  createInitialDatabaseState,
  DEFAULT_SYSTEM_SETTINGS,
  hashSecret,
  verifySecret,
} from './server-seed.ts';
import type { DatabaseState } from './server-seed.ts';
import type {
  AnalyticsSummary,
  AuditLogEntry,
  DefaulterRecord,
  GateLog,
  MultiDayPass,
  NotificationLog,
  PassType,
  SameDayPass,
  ShuttleRegistration,
  ShuttleRegistrationStatus,
  ShuttleStopConfig,
  ShuttleStopStatus,
  ShuttleTrip,
  SystemSettings,
  User,
  UserRole,
  VisitorPass,
} from './src/types/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.resolve(__dirname, '.gatepass-db.json');
const DB_TMP_PATH = path.resolve(__dirname, '.gatepass-db.tmp.json');
const VISITOR_ID_DEFAULT = '/src/assets/images/visitor_govt_id_card_1796488518902.jpg';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 24;
const revokedTokens = new Set<string>();

interface TokenPayload {
  uid: string;
  role: UserRole;
  jti: string;
  exp: number;
}

interface AuthedRequest extends Request {
  authUser?: User;
  authToken?: string;
}

function signSessionToken(user: User): string {
  const payload: TokenPayload = {
    uid: user.id,
    role: user.role,
    jti: crypto.randomBytes(12).toString('hex'),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): TokenPayload | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as TokenPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sanitizeUser(user: User): User {
  const { password: _p, badgePin: _b, ...safe } = user;
  return {
    ...safe,
    isActive: user.isActive !== false,
  };
}

function sanitizeStateForClient(state: DatabaseState) {
  return {
    version: state.version,
    updatedAt: state.updatedAt,
    users: state.users.map(sanitizeUser),
    sameDayPasses: state.sameDayPasses,
    multiDayPasses: state.multiDayPasses,
    visitorPasses: state.visitorPasses,
    gateLogs: state.gateLogs,
    defaulters: state.defaulters,
    notifications: state.notifications,
    shuttleTrips: state.shuttleTrips,
    shuttleRegistrations: state.shuttleRegistrations,
    systemSettings: state.systemSettings,
    auditLogs: state.auditLogs,
  };
}

function loadDatabase(): DatabaseState {
  const fallback = createInitialDatabaseState();
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.sameDayPasses)) {
        let migrated = false;

        const existingUserIds = new Set(parsed.users.map(u => u.id));
        const mergedUsers = parsed.users.map(u => {
          const cleaned = sanitizeUser(u);
          if (u.avatarUrl && u.avatarUrl.includes('unsplash.com')) {
            delete cleaned.avatarUrl;
            migrated = true;
          }
          if (u.password !== undefined || u.badgePin !== undefined || u.isActive === undefined) {
            migrated = true;
          }
          return cleaned;
        });

        for (const seedUser of fallback.users) {
          if (!existingUserIds.has(seedUser.id)) {
            mergedUsers.push(sanitizeUser(seedUser));
            migrated = true;
          }
        }

        const existingPassIds = new Set(parsed.sameDayPasses.map(p => p.id));
        const mergedSameDay = [...parsed.sameDayPasses];
        if (!Array.isArray(parsed.shuttleTrips)) {
          for (const seedPass of fallback.sameDayPasses) {
            if (!existingPassIds.has(seedPass.id)) {
              mergedSameDay.push(seedPass);
            }
          }
          migrated = true;
        }

        const mergedVisitors = (Array.isArray(parsed.visitorPasses)
          ? parsed.visitorPasses
          : fallback.visitorPasses
        ).map(v => {
          if (v.idProofUrl && v.idProofUrl.includes('unsplash.com')) {
            migrated = true;
            return { ...v, idProofUrl: VISITOR_ID_DEFAULT };
          }
          return v;
        });

        const existingHashes: Record<string, string> = {
          ...(fallback.securityConfig?.userHashes || {}),
          ...(parsed.securityConfig?.userHashes || {}),
        };

        if (!parsed.securityConfig || !parsed.systemSettings || !Array.isArray(parsed.auditLogs)) {
          migrated = true;
        }

        const hydrated: DatabaseState = {
          version: parsed.version || 1,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          users: mergedUsers,
          sameDayPasses: mergedSameDay,
          multiDayPasses: Array.isArray(parsed.multiDayPasses)
            ? parsed.multiDayPasses
            : fallback.multiDayPasses,
          visitorPasses: mergedVisitors,
          gateLogs: Array.isArray(parsed.gateLogs) ? parsed.gateLogs : fallback.gateLogs,
          defaulters: Array.isArray(parsed.defaulters) ? parsed.defaulters : fallback.defaulters,
          notifications: Array.isArray(parsed.notifications)
            ? parsed.notifications
            : fallback.notifications,
          shuttleTrips: Array.isArray(parsed.shuttleTrips)
            ? parsed.shuttleTrips
            : fallback.shuttleTrips,
          shuttleRegistrations: Array.isArray(parsed.shuttleRegistrations)
            ? parsed.shuttleRegistrations
            : fallback.shuttleRegistrations,
          systemSettings: {
            ...DEFAULT_SYSTEM_SETTINGS,
            ...(parsed.systemSettings || {}),
          },
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : fallback.auditLogs,
          securityConfig: {
            masterPassHash: parsed.securityConfig?.masterPassHash,
            userHashes: existingHashes,
          },
        };

        if (migrated) {
          saveDatabase(hydrated);
        }
        return hydrated;
      }
    }
  } catch (err) {
    console.warn('Could not read existing database file, re-seeding:', err);
  }
  saveDatabase(fallback);
  return fallback;
}

function saveDatabase(state: DatabaseState): void {
  try {
    fs.writeFileSync(DB_TMP_PATH, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(DB_TMP_PATH, DB_PATH);
  } catch (err) {
    console.error('Failed to persist database:', err);
  }
}

let db: DatabaseState = loadDatabase();
const sseClients = new Set<Response>();

function broadcastState(eventName: 'state:init' | 'state:sync' = 'state:sync'): void {
  const safe = sanitizeStateForClient(db);
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(safe)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function appendAuditLog(
  draft: DatabaseState,
  entry: Omit<AuditLogEntry, 'id' | 'timestamp'> & { timestamp?: string }
) {
  const log: AuditLogEntry = {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorId: entry.actorId,
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    summary: entry.summary,
    timestamp: entry.timestamp || new Date().toISOString(),
  };
  draft.auditLogs = [log, ...draft.auditLogs].slice(0, 250);
}

function commitMutation(mutator: (draft: DatabaseState) => void): DatabaseState {
  mutator(db);
  db.version = (db.version || 0) + 1;
  db.updatedAt = new Date().toISOString();
  saveDatabase(db);
  broadcastState('state:sync');
  return db;
}

function generate6DigitCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function resolveAuthUser(req: Request): User | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const user = db.users.find(u => u.id === payload.uid);
  if (!user || user.isActive === false) return null;
  return user;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  const user = resolveAuthUser(req);
  if (!user || !token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

function requireRole(...allowed: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(user.role)) {
      res.status(403).json({ error: 'Insufficient role permissions for this operation.' });
      return;
    }
    next();
  };
}

function blockIfMaintenance(req: AuthedRequest, res: Response, next: NextFunction) {
  if (db.systemSettings.maintenanceReadOnlyMode && req.authUser?.role !== 'MASTER') {
    res.status(423).json({
      error: 'System is currently in Master Read-Only Maintenance Mode. Contact Master Administrator.',
    });
    return;
  }
  next();
}

const VALID_ROLES: UserRole[] = ['STUDENT', 'WARDEN', 'GUARD', 'DRIVER', 'MASTER'];
const VALID_PASS_TYPES: PassType[] = ['SAME_DAY', 'MULTI_DAY', 'VISITOR'];
const VALID_STOP_STATUSES: ShuttleStopStatus[] = ['UPCOMING', 'ARRIVED', 'DEPARTED', 'SKIPPED'];
const VALID_REG_STATUSES: ShuttleRegistrationStatus[] = [
  'REGISTERED',
  'AT_STOP',
  'BOARDED',
  'CANCELLED',
];

function toMinutes(hhmm: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function resolveTargetUser(
  req: AuthedRequest,
  requestedUserId?: string
): { user?: User; errorStatus?: number; errorMsg?: string } {
  const actor = req.authUser!;
  if (!requestedUserId || requestedUserId === actor.id) {
    return { user: actor };
  }
  if (actor.role !== 'MASTER' && actor.role !== 'WARDEN') {
    return {
      errorStatus: 403,
      errorMsg: 'You are only authorized to submit requests for your own account.',
    };
  }
  const target = db.users.find(u => u.id === requestedUserId);
  if (!target) {
    return { errorStatus: 404, errorMsg: 'Target institutional account not found.' };
  }
  if (target.isActive === false) {
    return { errorStatus: 403, errorMsg: 'Target account is currently suspended.' };
  }
  return { user: target };
}

function computeAnalytics(state: DatabaseState): AnalyticsSummary {
  const activeUsers = state.users.filter(u => u.isActive !== false).length;
  const suspendedUsers = state.users.length - activeUsers;
  const allPasses = [
    ...state.sameDayPasses.map(p => ({ type: 'SAME_DAY', status: p.status, dept: p.department })),
    ...state.multiDayPasses.map(p => ({ type: 'MULTI_DAY', status: p.status, dept: p.department })),
    ...state.visitorPasses.map(p => ({ type: 'VISITOR', status: p.status, dept: 'Visitor Gate' })),
  ];

  const currentlyOutCount =
    state.sameDayPasses.filter(p => p.status === 'OUT').length +
    state.multiDayPasses.filter(p => p.status === 'OUT').length;
  const visitorsInCampusCount = state.visitorPasses.filter(p => p.status === 'IN_CAMPUS').length;
  const pendingApprovalsCount =
    state.multiDayPasses.filter(p => p.status === 'PENDING_APPROVAL').length +
    state.visitorPasses.filter(p => p.status === 'PENDING_APPROVAL').length +
    state.sameDayPasses.filter(p => p.status === 'PENDING_APPROVAL').length;

  const returnedClean =
    state.sameDayPasses.filter(p => p.status === 'RETURNED').length +
    state.multiDayPasses.filter(p => p.status === 'RETURNED').length;
  const lateCount =
    state.sameDayPasses.filter(p => p.status === 'LATE_RETURN').length +
    state.defaulters.length;
  const complianceDenominator = returnedClean + lateCount;
  const curfewComplianceRate =
    complianceDenominator === 0
      ? 100
      : Math.max(0, Math.round((1 - state.defaulters.length / Math.max(complianceDenominator, 1)) * 100));

  const totalFinesAssessed = state.defaulters.reduce((sum, d) => sum + d.fineAmount, 0);
  const finesCollected = state.defaulters
    .filter(d => d.status === 'PAID')
    .reduce((sum, d) => sum + d.fineAmount, 0);
  const finesPending = state.defaulters
    .filter(d => d.status === 'UNPAID')
    .reduce((sum, d) => sum + d.fineAmount, 0);
  const finesWaived = state.defaulters
    .filter(d => d.status === 'WAIVED_BY_ADMIN')
    .reduce((sum, d) => sum + d.fineAmount, 0);

  const activeTrip =
    state.shuttleTrips.find(t => t.status === 'OPEN' || t.status === 'IN_TRANSIT') ||
    state.shuttleTrips[0];
  const activeRegs = activeTrip
    ? state.shuttleRegistrations.filter(r => r.tripId === activeTrip.id && r.status !== 'CANCELLED')
    : [];
  const boardedRegs = activeRegs.filter(r => r.status === 'BOARDED').length;
  const shuttleDemandFulfillmentRate =
    activeRegs.length === 0 ? 100 : Math.round((boardedRegs / activeRegs.length) * 100);

  const passesByType = [
    {
      type: 'Same-Day',
      count: state.sameDayPasses.length,
      outCount: state.sameDayPasses.filter(p => p.status === 'OUT').length,
      returnedCount: state.sameDayPasses.filter(p => p.status === 'RETURNED').length,
      lateCount: state.sameDayPasses.filter(p => p.status === 'LATE_RETURN').length,
    },
    {
      type: 'Multi-Day',
      count: state.multiDayPasses.length,
      outCount: state.multiDayPasses.filter(p => p.status === 'OUT').length,
      returnedCount: state.multiDayPasses.filter(p => p.status === 'RETURNED').length,
      lateCount: 0,
    },
    {
      type: 'Visitor',
      count: state.visitorPasses.length,
      outCount: state.visitorPasses.filter(p => p.status === 'IN_CAMPUS').length,
      returnedCount: state.visitorPasses.filter(p => p.status === 'DEPARTED').length,
      lateCount: 0,
    },
  ];

  const statusCounts = new Map<string, number>();
  allPasses.forEach(p => {
    statusCounts.set(p.status, (statusCounts.get(p.status) || 0) + 1);
  });
  const passesByStatus = Array.from(statusCounts.entries()).map(([status, count]) => ({
    status,
    count,
  }));

  const deptMap = new Map<
    string,
    { students: number; totalPasses: number; activeOut: number; strikes: number }
  >();
  state.users
    .filter(u => u.role === 'STUDENT')
    .forEach(u => {
      const dept = u.department || 'Unassigned';
      const entry = deptMap.get(dept) || { students: 0, totalPasses: 0, activeOut: 0, strikes: 0 };
      entry.students += 1;
      entry.strikes += u.strikesCount || 0;
      deptMap.set(dept, entry);
    });

  [...state.sameDayPasses, ...state.multiDayPasses].forEach(p => {
    const dept = p.department || 'Unassigned';
    const entry = deptMap.get(dept) || { students: 0, totalPasses: 0, activeOut: 0, strikes: 0 };
    entry.totalPasses += 1;
    if (p.status === 'OUT') entry.activeOut += 1;
    deptMap.set(dept, entry);
  });

  const departmentBreakdown = Array.from(deptMap.entries())
    .map(([department, stats]) => ({ department, ...stats }))
    .sort((a, b) => b.totalPasses - a.totalPasses || b.students - a.students);

  // Hourly gate activity buckets (6-slot 4-hour breakdown for clean visual analytics)
  const hourBuckets = [
    { label: '06-10h', min: 6, max: 10 },
    { label: '10-14h', min: 10, max: 14 },
    { label: '14-18h', min: 14, max: 18 },
    { label: '18-22h', min: 18, max: 22 },
    { label: '22-02h', min: 22, max: 26 },
  ];
  const hourlyGateActivity = hourBuckets.map(b => {
    let exits = 0;
    let entries = 0;
    let violations = 0;
    state.gateLogs.forEach(log => {
      const dt = new Date(log.timestamp);
      const hr = dt.getHours();
      const adjHr = hr < 6 ? hr + 24 : hr;
      if (adjHr >= b.min && adjHr < b.max) {
        if (log.action === 'EXIT' || log.action === 'VISITOR_EXIT') exits += 1;
        else entries += 1;
        if (log.isCurfewViolation) violations += 1;
      }
    });
    return { hourLabel: b.label, exits, entries, violations };
  });

  const shuttleStopDemand = activeTrip
    ? activeTrip.stops.map(stop => {
        const stopRegs = activeRegs.filter(r => r.stopId === stop.id);
        const boarded = stopRegs.filter(r => r.status === 'BOARDED').length;
        const waiting = stopRegs.filter(r => r.status !== 'BOARDED').length;
        return {
          stopCode: stop.code,
          stopName: stop.name,
          registered: stopRegs.length,
          boarded,
          waiting,
          status: stop.status,
        };
      })
    : [];

  const students = state.users.filter(u => u.role === 'STUDENT');
  const strikesDistribution = [
    { label: '0 Strikes (Clear)', count: students.filter(s => (s.strikesCount || 0) === 0).length },
    { label: '1 Strike (Warned)', count: students.filter(s => (s.strikesCount || 0) === 1).length },
    { label: '2 Strikes (Urgent)', count: students.filter(s => (s.strikesCount || 0) === 2).length },
    { label: '3+ Strikes (Critical)', count: students.filter(s => (s.strikesCount || 0) >= 3).length },
  ];

  return {
    generatedAt: new Date().toISOString(),
    overview: {
      totalUsers: state.users.length,
      activeUsers,
      suspendedUsers,
      totalPasses: allPasses.length,
      currentlyOutCount,
      visitorsInCampusCount,
      pendingApprovalsCount,
      curfewComplianceRate,
      totalFinesAssessed,
      finesCollected,
      finesPending,
      finesWaived,
      totalGateMovements: state.gateLogs.length,
      shuttleDemandFulfillmentRate,
    },
    passesByType,
    passesByStatus,
    departmentBreakdown,
    hourlyGateActivity,
    shuttleStopDemand,
    strikesDistribution,
  };
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  const formulaSafe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (formulaSafe.includes('"') || formulaSafe.includes(',') || formulaSafe.includes('\n')) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\n');
}

async function runGeminiRiskEvaluation(
  passType: 'MULTI_DAY' | 'VISITOR',
  details: {
    studentName: string;
    studentDept?: string;
    destinationOrAddress: string;
    reasonOrPurpose: string;
    datesOrSchedule: string;
    relationship?: string;
    visitorPhone?: string;
  }
): Promise<{ riskScore: 'LOW' | 'MEDIUM' | 'HIGH'; summary: string; recommendation: string }> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const prompt = `You are a campus security and warden advisory AI for IIMR GatePass.
Assess this ${passType === 'MULTI_DAY' ? 'multi-day student leave pass' : 'campus visitor entry request'}:
- Student: ${details.studentName} (${details.studentDept || 'General'})
- Destination / Visitor Address: ${details.destinationOrAddress}
- Purpose / Reason: ${details.reasonOrPurpose}
- Scheduled Dates / Times: ${details.datesOrSchedule}
${details.relationship ? `- Relationship: ${details.relationship}` : ''}

Provide an objective safety risk evaluation.
Respond STRICTLY with valid JSON in this format:
{
  "riskScore": "LOW" | "MEDIUM" | "HIGH",
  "summary": "1-2 sentence risk overview",
  "recommendation": "Approve" | "Approve with Parent Call" | "Flag for Investigation"
}`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      });

      if (response.text) {
        const parsed = JSON.parse(response.text) as {
          riskScore?: 'LOW' | 'MEDIUM' | 'HIGH';
          summary?: string;
          recommendation?: string;
        };
        return {
          riskScore: parsed.riskScore || 'LOW',
          summary: parsed.summary || 'Clear itinerary with normal parameters.',
          recommendation: parsed.recommendation || 'Approve',
        };
      }
    } catch (err) {
      console.warn('Gemini API call failed on server, using heuristic fallback:', err);
    }
  }

  const reasonLower = (details.reasonOrPurpose || '').toLowerCase();
  const isHighRisk =
    reasonLower.includes('party') ||
    reasonLower.includes('urgent cash') ||
    reasonLower.includes('unauthorized') ||
    reasonLower.includes('unknown');

  const isMediumRisk =
    reasonLower.length < 8 ||
    (details.destinationOrAddress || '').length < 5 ||
    (details.relationship ? details.relationship.toLowerCase().includes('acquaintance') : false);

  if (isHighRisk) {
    return {
      riskScore: 'HIGH',
      summary: 'Reason contains ambiguous or non-standard activities requiring warden verification.',
      recommendation: 'Flag for Investigation',
    };
  }

  if (isMediumRisk) {
    return {
      riskScore: 'MEDIUM',
      summary: 'Standard request with minimal details provided. Parent contact is advised.',
      recommendation: 'Approve with Parent Call',
    };
  }

  return {
    riskScore: 'LOW',
    summary: 'Standard campus mobility request consistent with institutional safety policies.',
    recommendation: 'Approve',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, version: db.version, updatedAt: db.updatedAt });
  });

  app.get('/api/state', (_req: Request, res: Response) => {
    res.json(sanitizeStateForClient(db));
  });

  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    sseClients.add(res);
    res.write(`event: state:init\ndata: ${JSON.stringify(sanitizeStateForClient(db))}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // =========================================================================
  // AUTHENTICATION & MASTER ACCESS CONTROL BOOTSTRAP
  // =========================================================================

  app.get('/api/auth/master-status', (_req: Request, res: Response) => {
    const envConfigured = Boolean(process.env.MASTER_ADMIN_PASSCODE?.trim());
    const claimed = Boolean(db.securityConfig?.masterPassHash);
    res.json({ envConfigured, claimed });
  });

  app.post('/api/auth/master-claim', (req: Request, res: Response) => {
    const envPass = process.env.MASTER_ADMIN_PASSCODE?.trim();
    if (envPass) {
      res.status(403).json({
        error: 'Master passcode is already configured via environment secrets.',
      });
      return;
    }
    if (db.securityConfig?.masterPassHash) {
      res.status(409).json({
        error: 'Master Access Control passcode has already been claimed.',
      });
      return;
    }

    const { email, passcode } = req.body as { email?: string; passcode?: string };
    const cleanPasscode = (passcode || '').trim();
    if (cleanPasscode.length < 6) {
      res.status(400).json({ error: 'Master passcode must be at least 6 characters.' });
      return;
    }

    const masterUser =
      db.users.find(
        u =>
          u.role === 'MASTER' &&
          (!email || u.email.toLowerCase() === email.toLowerCase().trim())
      ) || db.users.find(u => u.role === 'MASTER');

    if (!masterUser) {
      res.status(404).json({ error: 'Master Access account not found.' });
      return;
    }

    const hash = hashSecret(cleanPasscode);
    const nowIso = new Date().toISOString();

    commitMutation(draft => {
      draft.securityConfig = {
        userHashes: draft.securityConfig?.userHashes || {},
        masterPassHash: hash,
      };
      draft.users = draft.users.map(u =>
        u.id === masterUser.id ? { ...u, lastLoginAt: nowIso } : u
      );
      appendAuditLog(draft, {
        actorId: masterUser.id,
        actorName: masterUser.name,
        actorRole: 'MASTER',
        action: 'MASTER_PASSCODE_CLAIMED',
        targetType: 'AUTH',
        targetId: masterUser.id,
        summary: `Master Access Control passcode claimed and activated by ${masterUser.email}.`,
        timestamp: nowIso,
      });
    });

    const updatedUser = sanitizeUser(
      db.users.find(u => u.id === masterUser.id) || masterUser
    );
    const token = signSessionToken(updatedUser);
    res.json({ token, user: updatedUser, state: sanitizeStateForClient(db) });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { role, identifier, secret } = req.body as {
      role?: UserRole;
      identifier?: string;
      secret?: string;
    };

    const cleanId = (identifier || '').trim().toLowerCase();
    const cleanSecret = (secret || '').trim();

    if (!role || !cleanId) {
      res.status(400).json({ error: 'Role and identifier are required.' });
      return;
    }

    if (role === 'MASTER') {
      const masterUser = db.users.find(
        u => u.role === 'MASTER' && u.email.toLowerCase() === cleanId
      );
      if (!masterUser) {
        res.status(401).json({ error: 'Invalid Master Access credentials.' });
        return;
      }
      if (masterUser.isActive === false) {
        res.status(403).json({ error: 'Account suspended by Master Administrator.' });
        return;
      }

      const envPass = process.env.MASTER_ADMIN_PASSCODE?.trim();
      let valid = false;
      if (envPass) {
        const a = Buffer.from(cleanSecret);
        const b = Buffer.from(envPass);
        valid = a.length === b.length && crypto.timingSafeEqual(a, b);
      } else if (db.securityConfig?.masterPassHash) {
        valid = verifySecret(cleanSecret, db.securityConfig.masterPassHash);
      } else {
        res.status(409).json({
          error: 'Master passcode has not been initialized yet. Use first-run setup below.',
        });
        return;
      }

      if (!valid) {
        res.status(401).json({ error: 'Invalid Master Access passcode.' });
        return;
      }

      const nowIso = new Date().toISOString();
      commitMutation(draft => {
        draft.users = draft.users.map(u =>
          u.id === masterUser.id ? { ...u, lastLoginAt: nowIso } : u
        );
        appendAuditLog(draft, {
          actorId: masterUser.id,
          actorName: masterUser.name,
          actorRole: 'MASTER',
          action: 'MASTER_LOGIN',
          targetType: 'AUTH',
          targetId: masterUser.id,
          summary: `${masterUser.name} signed into Master Access Control.`,
          timestamp: nowIso,
        });
      });

      const safeUser = sanitizeUser(db.users.find(u => u.id === masterUser.id)!);
      const token = signSessionToken(safeUser);
      res.json({ token, user: safeUser, state: sanitizeStateForClient(db) });
      return;
    }

    const user = db.users.find(
      u =>
        u.role === role &&
        (u.email.toLowerCase() === cleanId ||
          (u.studentId && u.studentId.toLowerCase() === cleanId) ||
          u.id.toLowerCase() === cleanId)
    );

    if (!user) {
      res.status(401).json({ error: `No ${role.toLowerCase()} account matched that ID or email.` });
      return;
    }
    if (user.isActive === false) {
      res.status(403).json({
        error: 'This account has been suspended by Master Access Control.',
      });
      return;
    }

    if (role !== 'STUDENT') {
      const storedHash = db.securityConfig?.userHashes?.[user.id];
      if (!storedHash || !cleanSecret || !verifySecret(cleanSecret, storedHash)) {
        res.status(401).json({ error: 'Invalid credentials for this institutional portal.' });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    commitMutation(draft => {
      draft.users = draft.users.map(u => (u.id === user.id ? { ...u, lastLoginAt: nowIso } : u));
    });

    const safeUser = sanitizeUser(db.users.find(u => u.id === user.id)!);
    const token = signSessionToken(safeUser);
    res.json({ token, user: safeUser, state: sanitizeStateForClient(db) });
  });

  // 1-Click Demo Sign-In (restricted to non-MASTER active demo accounts)
  app.post('/api/auth/demo-login', (req: Request, res: Response) => {
    const { userId } = req.body as { userId?: string };
    const user = db.users.find(u => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'Demo profile not found.' });
      return;
    }
    if (user.role === 'MASTER') {
      res.status(403).json({ error: 'Master Access Control requires passcode verification.' });
      return;
    }
    if (user.isActive === false) {
      res.status(403).json({ error: 'This account is suspended by Master Access Control.' });
      return;
    }

    const nowIso = new Date().toISOString();
    commitMutation(draft => {
      draft.users = draft.users.map(u => (u.id === user.id ? { ...u, lastLoginAt: nowIso } : u));
    });

    const safeUser = sanitizeUser(db.users.find(u => u.id === user.id)!);
    const token = signSessionToken(safeUser);
    res.json({ token, user: safeUser, state: sanitizeStateForClient(db) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({
      user: sanitizeUser(req.authUser!),
      state: sanitizeStateForClient(db),
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      revokedTokens.add(token);
    }
    res.json({ ok: true });
  });

  // =========================================================================
  // ANALYTICS ENGINE
  // =========================================================================

  app.get('/api/analytics', requireAuth, requireRole('MASTER', 'WARDEN'), (_req: Request, res: Response) => {
    res.json(computeAnalytics(db));
  });

  app.get('/api/audit-logs', requireAuth, requireRole('MASTER', 'WARDEN'), (req: Request, res: Response) => {
    const targetType = typeof req.query.targetType === 'string' ? req.query.targetType.toUpperCase() : 'ALL';
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) ? Math.min(250, Math.max(1, Math.floor(rawLimit))) : 100;

    const filtered =
      targetType && targetType !== 'ALL'
        ? db.auditLogs.filter(entry => entry.targetType === targetType)
        : db.auditLogs;

    res.json({
      logs: filtered.slice(0, limit),
      total: filtered.length,
    });
  });

  app.get(
    '/api/gate/lookup/:code',
    requireAuth,
    requireRole('GUARD', 'WARDEN', 'MASTER', 'DRIVER'),
    (req: Request, res: Response) => {
      const clean = (req.params.code || '').trim().replace(/[-\s]/g, '');
      if (!clean) {
        res.status(400).json({ found: false, message: 'Pass code is required.' });
        return;
      }

      const sd = db.sameDayPasses.find(p => p.passCode === clean);
      if (sd) {
        res.json({ found: true, passType: 'SAME_DAY' as PassType, passData: sd });
        return;
      }
      const md = db.multiDayPasses.find(p => p.passCode === clean);
      if (md) {
        res.json({ found: true, passType: 'MULTI_DAY' as PassType, passData: md });
        return;
      }
      const vis = db.visitorPasses.find(p => p.passCode === clean);
      if (vis) {
        res.json({ found: true, passType: 'VISITOR' as PassType, passData: vis });
        return;
      }

      res.status(404).json({
        found: false,
        message: `No active pass found matching code #${clean}.`,
      });
    }
  );

  // =========================================================================
  // MASTER ACCESS CONTROL (RBAC, USERS, POLICIES, AUDIT & EXPORTS)
  // =========================================================================

  app.post(
    '/api/master/users',
    requireAuth,
    requireRole('MASTER'),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as {
        name?: string;
        email?: string;
        phone?: string;
        role?: UserRole;
        studentId?: string;
        department?: string;
        hostelBlock?: string;
        roomNumber?: string;
        parentName?: string;
        parentPhone?: string;
        initialSecret?: string;
      };

      const name = (body.name || '').trim();
      const email = (body.email || '').trim().toLowerCase();
      const phone = (body.phone || '').trim();
      const role = body.role;

      if (!name || !email || !phone || !role) {
        res.status(400).json({ error: 'Name, email, phone, and role are required.' });
        return;
      }
      if (!VALID_ROLES.includes(role)) {
        res.status(400).json({ error: 'Invalid institutional role specified.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please provide a valid institutional email address.' });
        return;
      }

      if (db.users.some(u => u.email.toLowerCase() === email)) {
        res.status(409).json({ error: 'An institutional account with this email already exists.' });
        return;
      }

      if (role === 'STUDENT' && body.studentId) {
        const sid = body.studentId.trim().toLowerCase();
        if (db.users.some(u => u.studentId?.toLowerCase() === sid)) {
          res.status(409).json({ error: 'Student Roll Number already assigned.' });
          return;
        }
      }

      const secret = (body.initialSecret || '').trim() || (role === 'GUARD' ? '1234' : role === 'DRIVER' ? '4321' : 'password123');
      const userId = `user-${role.toLowerCase()}-${Date.now()}`;
      const nowIso = new Date().toISOString();

      const newUser: User = {
        id: userId,
        name,
        email,
        phone,
        role,
        studentId: role === 'STUDENT' ? body.studentId?.trim() || `STU-${Date.now().toString().slice(-4)}` : undefined,
        department: body.department?.trim() || 'General Institutional Unit',
        hostelBlock: role === 'STUDENT' ? body.hostelBlock?.trim() || 'Block A' : undefined,
        roomNumber: role === 'STUDENT' ? body.roomNumber?.trim() || 'A-101' : undefined,
        parentName: role === 'STUDENT' ? body.parentName?.trim() || 'Guardian' : undefined,
        parentPhone: role === 'STUDENT' ? body.parentPhone?.trim() || phone : undefined,
        strikesCount: role === 'STUDENT' ? 0 : undefined,
        isActive: true,
        createdAt: nowIso,
      };

      const secretHash = hashSecret(secret);

      commitMutation(draft => {
        draft.users.unshift(newUser);
        draft.securityConfig = {
          masterPassHash: draft.securityConfig?.masterPassHash,
          userHashes: {
            ...(draft.securityConfig?.userHashes || {}),
            [userId]: secretHash,
          },
        };
        appendAuditLog(draft, {
          actorId: req.authUser!.id,
          actorName: req.authUser!.name,
          actorRole: req.authUser!.role,
          action: 'USER_PROVISIONED',
          targetType: 'USER',
          targetId: userId,
          summary: `Created ${role} account for ${name} (${email}).`,
          timestamp: nowIso,
        });
      });

      res.json({ user: sanitizeUser(newUser), state: sanitizeStateForClient(db) });
    }
  );

  app.patch(
    '/api/master/users/:id',
    requireAuth,
    requireRole('MASTER'),
    (req: AuthedRequest, res: Response) => {
      const targetId = req.params.id;
      const target = db.users.find(u => u.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const body = req.body as {
        role?: UserRole;
        isActive?: boolean;
        strikesCount?: number;
        department?: string;
        hostelBlock?: string;
        roomNumber?: string;
        resetSecret?: string;
      };

      if (body.role && !VALID_ROLES.includes(body.role)) {
        res.status(400).json({ error: 'Invalid institutional role specified.' });
        return;
      }
      if (target.id === req.authUser!.id && body.isActive === false) {
        res.status(400).json({ error: 'You cannot suspend your own active Master session.' });
        return;
      }
      if (target.id === req.authUser!.id && body.role && body.role !== 'MASTER') {
        res.status(400).json({ error: 'You cannot downgrade your own Master role.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const changes: string[] = [];
      if (body.role && body.role !== target.role) changes.push(`role ${target.role} -> ${body.role}`);
      if (typeof body.isActive === 'boolean' && body.isActive !== (target.isActive !== false)) {
        changes.push(body.isActive ? 'reactivated' : 'suspended');
      }
      if (typeof body.strikesCount === 'number' && body.strikesCount !== target.strikesCount) {
        changes.push(`strikes ${target.strikesCount || 0} -> ${body.strikesCount}`);
      }
      if (body.resetSecret && body.resetSecret.trim().length >= 4) {
        changes.push('credential reset');
      }

      commitMutation(draft => {
        draft.users = draft.users.map(u => {
          if (u.id !== targetId) return u;
          return {
            ...u,
            role: body.role || u.role,
            isActive: typeof body.isActive === 'boolean' ? body.isActive : u.isActive,
            strikesCount:
              typeof body.strikesCount === 'number'
                ? Math.max(0, body.strikesCount)
                : u.strikesCount,
            department: body.department !== undefined ? body.department : u.department,
            hostelBlock: body.hostelBlock !== undefined ? body.hostelBlock : u.hostelBlock,
            roomNumber: body.roomNumber !== undefined ? body.roomNumber : u.roomNumber,
          };
        });

        if (body.resetSecret && body.resetSecret.trim().length >= 4) {
          draft.securityConfig = {
            masterPassHash: draft.securityConfig?.masterPassHash,
            userHashes: {
              ...(draft.securityConfig?.userHashes || {}),
              [targetId]: hashSecret(body.resetSecret.trim()),
            },
          };
        }

        appendAuditLog(draft, {
          actorId: req.authUser!.id,
          actorName: req.authUser!.name,
          actorRole: req.authUser!.role,
          action: 'USER_UPDATED',
          targetType: 'USER',
          targetId,
          summary: `Updated ${target.name}: ${changes.join(', ') || 'profile details'}.`,
          timestamp: nowIso,
        });
      });

      res.json({ state: sanitizeStateForClient(db) });
    }
  );

  app.delete(
    '/api/master/users/:id',
    requireAuth,
    requireRole('MASTER'),
    (req: AuthedRequest, res: Response) => {
      const targetId = req.params.id;
      const target = db.users.find(u => u.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if (target.role === 'MASTER') {
        res.status(400).json({ error: 'Master accounts cannot be deleted.' });
        return;
      }

      const nowIso = new Date().toISOString();
      commitMutation(draft => {
        draft.users = draft.users.filter(u => u.id !== targetId);
        if (draft.securityConfig?.userHashes) {
          delete draft.securityConfig.userHashes[targetId];
        }
        appendAuditLog(draft, {
          actorId: req.authUser!.id,
          actorName: req.authUser!.name,
          actorRole: req.authUser!.role,
          action: 'USER_REMOVED',
          targetType: 'USER',
          targetId,
          summary: `Removed ${target.role} account ${target.name} (${target.email}).`,
          timestamp: nowIso,
        });
      });

      res.json({ state: sanitizeStateForClient(db) });
    }
  );

  app.patch(
    '/api/master/settings',
    requireAuth,
    requireRole('MASTER'),
    (req: AuthedRequest, res: Response) => {
      const incoming = req.body as Partial<SystemSettings>;
      const nowIso = new Date().toISOString();

      commitMutation(draft => {
        draft.systemSettings = {
          ...draft.systemSettings,
          curfewTime:
            typeof incoming.curfewTime === 'string' && /^\d{2}:\d{2}$/.test(incoming.curfewTime)
              ? incoming.curfewTime
              : draft.systemSettings.curfewTime,
          earliestExitTime:
            typeof incoming.earliestExitTime === 'string' &&
            /^\d{2}:\d{2}$/.test(incoming.earliestExitTime)
              ? incoming.earliestExitTime
              : draft.systemSettings.earliestExitTime,
          lateFineAmount:
            typeof incoming.lateFineAmount === 'number' && incoming.lateFineAmount >= 0
              ? Math.round(incoming.lateFineAmount)
              : draft.systemSettings.lateFineAmount,
          maxStrikes:
            typeof incoming.maxStrikes === 'number' && incoming.maxStrikes >= 1
              ? Math.round(incoming.maxStrikes)
              : draft.systemSettings.maxStrikes,
          autoApproveSameDay:
            typeof incoming.autoApproveSameDay === 'boolean'
              ? incoming.autoApproveSameDay
              : draft.systemSettings.autoApproveSameDay,
          requireParentOtpForMultiDay:
            typeof incoming.requireParentOtpForMultiDay === 'boolean'
              ? incoming.requireParentOtpForMultiDay
              : draft.systemSettings.requireParentOtpForMultiDay,
          allowGuardManualOverride:
            typeof incoming.allowGuardManualOverride === 'boolean'
              ? incoming.allowGuardManualOverride
              : draft.systemSettings.allowGuardManualOverride,
          allowDriverWalkOnBoarding:
            typeof incoming.allowDriverWalkOnBoarding === 'boolean'
              ? incoming.allowDriverWalkOnBoarding
              : draft.systemSettings.allowDriverWalkOnBoarding,
          maintenanceReadOnlyMode:
            typeof incoming.maintenanceReadOnlyMode === 'boolean'
              ? incoming.maintenanceReadOnlyMode
              : draft.systemSettings.maintenanceReadOnlyMode,
        };

        appendAuditLog(draft, {
          actorId: req.authUser!.id,
          actorName: req.authUser!.name,
          actorRole: req.authUser!.role,
          action: 'SYSTEM_POLICY_UPDATED',
          targetType: 'SETTINGS',
          targetId: 'system-settings',
          summary: `Updated curfew (${draft.systemSettings.curfewTime}), fine ($${draft.systemSettings.lateFineAmount}), max strikes (${draft.systemSettings.maxStrikes}), read-only=${draft.systemSettings.maintenanceReadOnlyMode}.`,
          timestamp: nowIso,
        });
      });

      res.json({ settings: db.systemSettings, state: sanitizeStateForClient(db) });
    }
  );

  app.get(
    '/api/master/export',
    requireAuth,
    requireRole('MASTER', 'WARDEN'),
    (req: Request, res: Response) => {
      const format = (req.query.format as string) || 'json';
      const dataset = (req.query.dataset as string) || 'all';

      if (format === 'json') {
        const snapshot = {
          exportedAt: new Date().toISOString(),
          analytics: computeAnalytics(db),
          database: sanitizeStateForClient(db),
        };
        res.setHeader('Content-Type', 'application/json');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="iimr-gatepass-snapshot-${new Date().toISOString().slice(0, 10)}.json"`
        );
        res.send(JSON.stringify(snapshot, null, 2));
        return;
      }

      let csv = '';
      if (dataset === 'users') {
        csv = toCsv(
          ['ID', 'Name', 'Email', 'Phone', 'Role', 'StudentID', 'Department', 'Hostel', 'Room', 'Strikes', 'Active'],
          db.users.map(u => [
            u.id,
            u.name,
            u.email,
            u.phone,
            u.role,
            u.studentId || '',
            u.department || '',
            u.hostelBlock || '',
            u.roomNumber || '',
            u.strikesCount ?? 0,
            u.isActive !== false ? 'ACTIVE' : 'SUSPENDED',
          ])
        );
      } else if (dataset === 'logs') {
        csv = toCsv(
          ['LogID', 'Timestamp', 'PassCode', 'PassType', 'Subject', 'Identifier', 'Action', 'Guard', 'CurfewViolation', 'Notes'],
          db.gateLogs.map(l => [
            l.id,
            l.timestamp,
            l.passCode,
            l.passType,
            l.subjectName,
            l.subjectIdentifier,
            l.action,
            l.guardName,
            l.isCurfewViolation ? 'YES' : 'NO',
            l.notes || '',
          ])
        );
      } else if (dataset === 'defaulters') {
        csv = toCsv(
          ['ID', 'Student', 'RollNo', 'HostelRoom', 'PassCode', 'DelayMinutes', 'FineUSD', 'StrikeCount', 'Status', 'CreatedAt'],
          db.defaulters.map(d => [
            d.id,
            d.studentName,
            d.studentCode,
            d.hostelRoom,
            d.passCode,
            d.delayMinutes,
            d.fineAmount,
            d.strikeCount,
            d.status,
            d.createdAt,
          ])
        );
      } else if (dataset === 'audit') {
        csv = toCsv(
          ['ID', 'Timestamp', 'Actor', 'Role', 'Action', 'TargetType', 'TargetID', 'Summary'],
          db.auditLogs.map(a => [
            a.id,
            a.timestamp,
            a.actorName,
            a.actorRole,
            a.action,
            a.targetType,
            a.targetId,
            a.summary,
          ])
        );
      } else {
        csv = toCsv(
          ['PassID', 'Type', 'PassCode', 'Subject', 'Identifier', 'Status', 'CreatedAt'],
          [
            ...db.sameDayPasses.map(p => [p.id, 'SAME_DAY', p.passCode, p.studentName, p.studentCode, p.status, p.createdAt]),
            ...db.multiDayPasses.map(p => [p.id, 'MULTI_DAY', p.passCode, p.studentName, p.studentCode, p.status, p.createdAt]),
            ...db.visitorPasses.map(p => [p.id, 'VISITOR', p.passCode, p.visitorName, p.visitorPhone, p.status, p.createdAt]),
          ]
        );
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="iimr-gatepass-${dataset}-${new Date().toISOString().slice(0, 10)}.csv"`
      );
      res.send(csv);
    }
  );

  // =========================================================================
  // PASS WORKFLOWS (Same-Day, Multi-Day, Visitor)
  // =========================================================================

  // 1. Create Same-Day Out Pass
  app.post('/api/passes/same-day', requireAuth, blockIfMaintenance, (req: AuthedRequest, res: Response) => {
    const body = req.body as {
      id?: string;
      userId?: string;
      passCode?: string;
      validDate?: string;
      expectedExitTime: string;
      expectedReturnTime: string;
      reason: string;
      createdAt?: string;
    };

    const resolved = resolveTargetUser(req, body.userId);
    if (!resolved.user) {
      res.status(resolved.errorStatus || 403).json({ error: resolved.errorMsg });
      return;
    }
    const user = resolved.user;

    const passId = body.id || `pass-sd-${Date.now()}`;
    const existing = db.sameDayPasses.find(p => p.id === passId);
    if (existing) {
      if (
        existing.studentId !== req.authUser!.id &&
        req.authUser!.role !== 'MASTER' &&
        req.authUser!.role !== 'WARDEN'
      ) {
        res.status(403).json({ error: 'Access denied for this pass record.' });
        return;
      }
      res.json({ pass: existing, state: sanitizeStateForClient(db) });
      return;
    }

    const exitTime = (body.expectedExitTime || '').trim();
    const returnTime = (body.expectedReturnTime || '').trim();
    const reason = (body.reason || '').trim();

    const exitMins = toMinutes(exitTime);
    const returnMins = toMinutes(returnTime);
    const earliestMins = toMinutes(db.systemSettings.earliestExitTime || '08:00') ?? 8 * 60;
    const curfewMins = toMinutes(db.systemSettings.curfewTime || '23:00') ?? 23 * 60;

    if (exitMins === null || returnMins === null) {
      res.status(400).json({ error: 'Valid expectedExitTime and expectedReturnTime (HH:mm) are required.' });
      return;
    }
    if (exitMins < earliestMins) {
      res.status(400).json({
        error: `Exit time cannot be earlier than institutional gate opening (${db.systemSettings.earliestExitTime}).`,
      });
      return;
    }
    if (returnMins > curfewMins) {
      res.status(400).json({
        error: `Expected return time cannot exceed mandatory curfew (${db.systemSettings.curfewTime}).`,
      });
      return;
    }
    if (returnMins <= exitMins) {
      res.status(400).json({ error: 'Expected return time must be later than expected exit time.' });
      return;
    }
    if (reason.length < 3) {
      res.status(400).json({ error: 'Please provide a valid reason for your outing (min 3 characters).' });
      return;
    }

    const passCode = body.passCode || generate6DigitCode();
    const createdAt = body.createdAt || new Date().toISOString();
    const validDate = body.validDate || createdAt.split('T')[0];
    const autoApproved = db.systemSettings.autoApproveSameDay;

    const newPass: SameDayPass = {
      id: passId,
      studentId: user.id,
      studentName: user.name,
      studentCode: user.studentId || 'STU-000',
      department: user.department || 'Undergraduate',
      hostelRoom: `${user.hostelBlock || ''} ${user.roomNumber || ''}`.trim(),
      phone: user.phone,
      passCode,
      validDate,
      expectedExitTime: exitTime,
      expectedReturnTime: returnTime,
      reason,
      status: autoApproved ? 'APPROVED' : 'PENDING_APPROVAL',
      createdAt,
    };

    const notif: NotificationLog = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recipientName: user.name,
      recipientContact: user.phone,
      channel: 'SMS',
      title: autoApproved ? 'Same-Day Pass Approved Instantly' : 'Same-Day Pass Submitted for Approval',
      message: `Your Out Pass #${passCode} is ${autoApproved ? 'active' : 'awaiting Warden review'} for today. Return curfew is ${db.systemSettings.curfewTime}.`,
      timestamp: createdAt,
      status: 'DELIVERED',
    };

    commitMutation(draft => {
      draft.sameDayPasses.unshift(newPass);
      draft.notifications.unshift(notif);
      appendAuditLog(draft, {
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'SAME_DAY_PASS_CREATED',
        targetType: 'PASS',
        targetId: newPass.id,
        summary: `Generated Same-Day pass #${passCode} (${newPass.status}) for ${user.name}.`,
        timestamp: createdAt,
      });
    });

    res.json({ pass: newPass, state: sanitizeStateForClient(db) });
  });

  // 2. Create Multi-Day Leave Pass
  app.post('/api/passes/multi-day', requireAuth, blockIfMaintenance, (req: AuthedRequest, res: Response) => {
    const body = req.body as {
      id?: string;
      userId?: string;
      passCode?: string;
      parentOtpCode?: string;
      departureDate: string;
      returnDate: string;
      destinationAddress: string;
      reason: string;
      createdAt?: string;
    };

    const resolved = resolveTargetUser(req, body.userId);
    if (!resolved.user) {
      res.status(resolved.errorStatus || 403).json({ error: resolved.errorMsg });
      return;
    }
    const user = resolved.user;

    const passId = body.id || `pass-md-${Date.now()}`;
    const existing = db.multiDayPasses.find(p => p.id === passId);
    if (existing) {
      if (
        existing.studentId !== req.authUser!.id &&
        req.authUser!.role !== 'MASTER' &&
        req.authUser!.role !== 'WARDEN'
      ) {
        res.status(403).json({ error: 'Access denied for this pass record.' });
        return;
      }
      res.json({ pass: existing, state: sanitizeStateForClient(db) });
      return;
    }

    const departureDate = (body.departureDate || '').trim();
    const returnDate = (body.returnDate || '').trim();
    const destinationAddress = (body.destinationAddress || '').trim();
    const reason = (body.reason || '').trim();

    if (!departureDate || !returnDate || destinationAddress.length < 3 || reason.length < 3) {
      res.status(400).json({
        error: 'Departure date, return date, destination address, and reason are required.',
      });
      return;
    }
    const depTime = Date.parse(departureDate);
    const retTime = Date.parse(returnDate);
    if (!Number.isNaN(depTime) && !Number.isNaN(retTime) && retTime < depTime) {
      res.status(400).json({ error: 'Return date must not be earlier than departure date.' });
      return;
    }

    const passCode = body.passCode || generate6DigitCode();
    const parentOtpCode = body.parentOtpCode || generate6DigitCode();
    const createdAt = body.createdAt || new Date().toISOString();
    const requiresParentOtp = db.systemSettings.requireParentOtpForMultiDay;

    const newPass: MultiDayPass = {
      id: passId,
      studentId: user.id,
      studentName: user.name,
      studentCode: user.studentId || 'STU-000',
      department: user.department || 'Engineering',
      hostelRoom: `${user.hostelBlock || ''} ${user.roomNumber || ''}`.trim(),
      phone: user.phone,
      parentName: user.parentName || 'Guardian',
      parentPhone: user.parentPhone || '+91 98000 00000',
      passCode,
      departureDate,
      returnDate,
      destinationAddress,
      reason,
      parentVerified: !requiresParentOtp,
      parentOtpCode,
      status: 'PENDING_APPROVAL',
      createdAt,
    };

    const parentNotif: NotificationLog = {
      id: `notif-${Date.now()}-parent`,
      recipientName: user.parentName || 'Parent',
      recipientContact: user.parentPhone || 'Parent Phone',
      channel: 'SMS',
      title: 'Parental Consent Verification Required',
      message: `${user.name} applied for multi-day leave to ${body.destinationAddress}. Your verification OTP is: ${parentOtpCode}.`,
      timestamp: createdAt,
      status: 'DELIVERED',
    };

    commitMutation(draft => {
      draft.multiDayPasses.unshift(newPass);
      draft.notifications.unshift(parentNotif);
      appendAuditLog(draft, {
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'MULTI_DAY_PASS_SUBMITTED',
        targetType: 'PASS',
        targetId: newPass.id,
        summary: `Submitted Multi-Day leave #${passCode} to ${body.destinationAddress}.`,
        timestamp: createdAt,
      });
    });

    res.json({ pass: newPass, state: sanitizeStateForClient(db) });
  });

  // Verify Parent OTP
  app.post('/api/passes/multi-day/:id/verify-parent', requireAuth, blockIfMaintenance, (req: AuthedRequest, res: Response) => {
    const passId = req.params.id;
    const { enteredOtp, timestamp } = req.body as { enteredOtp: string; timestamp?: string };
    const target = db.multiDayPasses.find(p => p.id === passId);
    if (!target) {
      res.status(404).json({ verified: false, error: 'Pass not found' });
      return;
    }
    if (
      target.studentId !== req.authUser!.id &&
      req.authUser!.role !== 'MASTER' &&
      req.authUser!.role !== 'WARDEN'
    ) {
      res.status(403).json({ verified: false, error: 'You are not authorized to verify this leave pass.' });
      return;
    }

    const cleanOtp = (enteredOtp || '').trim();
    if (!cleanOtp) {
      res.status(400).json({ verified: false, error: 'Verification OTP is required.' });
      return;
    }

    if (target.parentOtpCode !== cleanOtp) {
      res.json({ verified: false, state: sanitizeStateForClient(db) });
      return;
    }

    const ts = timestamp || new Date().toISOString();
    const notif: NotificationLog = {
      id: `notif-${Date.now()}-pv`,
      recipientName: target.studentName,
      recipientContact: target.phone,
      channel: 'SMS',
      title: 'Parent Verification Confirmed',
      message: `Guardian consent confirmed for leave pass #${target.passCode}. Awaiting final Warden approval.`,
      timestamp: ts,
      status: 'DELIVERED',
    };

    commitMutation(draft => {
      draft.multiDayPasses = draft.multiDayPasses.map(p =>
        p.id === passId ? { ...p, parentVerified: true } : p
      );
      draft.notifications.unshift(notif);
    });

    res.json({ verified: true, state: sanitizeStateForClient(db) });
  });

  // Resend Parent OTP
  app.post('/api/passes/multi-day/:id/resend-otp', requireAuth, blockIfMaintenance, (req: AuthedRequest, res: Response) => {
    const passId = req.params.id;
    const { newOtp, timestamp } = req.body as { newOtp?: string; timestamp?: string };
    const target = db.multiDayPasses.find(p => p.id === passId);
    if (!target) {
      res.status(404).json({ error: 'Pass not found' });
      return;
    }
    if (
      target.studentId !== req.authUser!.id &&
      req.authUser!.role !== 'MASTER' &&
      req.authUser!.role !== 'WARDEN'
    ) {
      res.status(403).json({ error: 'You are not authorized to resend OTP for this leave pass.' });
      return;
    }

    const otp = newOtp || generate6DigitCode();
    const ts = timestamp || new Date().toISOString();
    const notif: NotificationLog = {
      id: `notif-${Date.now()}-resend`,
      recipientName: target.parentName,
      recipientContact: target.parentPhone,
      channel: 'SMS',
      title: 'New Verification OTP (Leave Pass)',
      message: `Your new OTP for ${target.studentName}'s leave application is: ${otp}.`,
      timestamp: ts,
      status: 'DELIVERED',
    };

    commitMutation(draft => {
      draft.multiDayPasses = draft.multiDayPasses.map(p =>
        p.id === passId ? { ...p, parentOtpCode: otp } : p
      );
      draft.notifications.unshift(notif);
    });

    res.json({ otp, state: sanitizeStateForClient(db) });
  });

  // 3. Create Visitor Pass
  app.post('/api/passes/visitor', requireAuth, blockIfMaintenance, (req: AuthedRequest, res: Response) => {
    const body = req.body as {
      id?: string;
      userId?: string;
      passCode?: string;
      visitorName: string;
      visitorPhone: string;
      relationship: string;
      address: string;
      purpose: string;
      arrivalScheduled: string;
      idProofType: string;
      idProofUrl: string;
      createdAt?: string;
    };

    const resolved = resolveTargetUser(req, body.userId);
    if (!resolved.user) {
      res.status(resolved.errorStatus || 403).json({ error: resolved.errorMsg });
      return;
    }
    const user = resolved.user;

    const passId = body.id || `pass-vis-${Date.now()}`;
    const existing = db.visitorPasses.find(p => p.id === passId);
    if (existing) {
      if (
        existing.hostStudentId !== req.authUser!.id &&
        req.authUser!.role !== 'MASTER' &&
        req.authUser!.role !== 'WARDEN'
      ) {
        res.status(403).json({ error: 'Access denied for this visitor pass.' });
        return;
      }
      res.json({ pass: existing, state: sanitizeStateForClient(db) });
      return;
    }

    const visitorName = (body.visitorName || '').trim();
    const visitorPhone = (body.visitorPhone || '').trim();
    const relationship = (body.relationship || '').trim();
    const address = (body.address || '').trim();
    const purpose = (body.purpose || '').trim();
    const arrivalScheduled = (body.arrivalScheduled || '').trim();
    const idProofType = (body.idProofType || '').trim();

    if (
      !visitorName ||
      !visitorPhone ||
      !relationship ||
      !address ||
      !purpose ||
      !arrivalScheduled ||
      !idProofType
    ) {
      res.status(400).json({ error: 'All visitor details and scheduled arrival time are required.' });
      return;
    }

    const passCode = body.passCode || generate6DigitCode();
    const createdAt = body.createdAt || new Date().toISOString();

    const newPass: VisitorPass = {
      id: passId,
      hostStudentId: user.id,
      hostStudentName: user.name,
      hostStudentCode: user.studentId || 'STU-000',
      hostRoom: `${user.hostelBlock || ''} ${user.roomNumber || ''}`.trim(),
      passCode,
      visitorName,
      visitorPhone,
      relationship,
      address,
      purpose,
      arrivalScheduled,
      idProofType,
      idProofUrl: body.idProofUrl || VISITOR_ID_DEFAULT,
      status: 'PENDING_APPROVAL',
      createdAt,
    };

    const notif: NotificationLog = {
      id: `notif-${Date.now()}-vis`,
      recipientName: user.name,
      recipientContact: user.phone,
      channel: 'SMS',
      title: 'Visitor Entry Submitted for Review',
      message: `Visitor entry request for ${body.visitorName} (${body.relationship}) submitted to Chief Warden for security clearance.`,
      timestamp: createdAt,
      status: 'DELIVERED',
    };

    commitMutation(draft => {
      draft.visitorPasses.unshift(newPass);
      draft.notifications.unshift(notif);
      appendAuditLog(draft, {
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'VISITOR_PASS_SUBMITTED',
        targetType: 'PASS',
        targetId: newPass.id,
        summary: `Submitted Visitor request #${passCode} for ${body.visitorName} (${body.relationship}).`,
        timestamp: createdAt,
      });
    });

    res.json({ pass: newPass, state: sanitizeStateForClient(db) });
  });

  // Approve Pass (Warden or Master)
  app.post(
    '/api/passes/:passType/:id/approve',
    requireAuth,
    requireRole('WARDEN', 'MASTER'),
    blockIfMaintenance,
    (req: AuthedRequest, res: Response) => {
      const passType = req.params.passType as PassType;
      if (!VALID_PASS_TYPES.includes(passType)) {
        res.status(400).json({ error: 'Invalid pass type specified.' });
        return;
      }
      const passId = req.params.id;
      const { approverName, notes, reviewedAt, timestamp } = req.body as {
        approverName?: string;
        notes?: string;
        reviewedAt?: string;
        timestamp?: string;
      };

      const reviewer = approverName || req.authUser?.name || 'Chief Warden';
      const stamp =
        reviewedAt ||
        new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
      const finalNotes = (notes || '').trim() || 'Approved by Concerned Department.';
      const ts = timestamp || new Date().toISOString();

      if (passType === 'MULTI_DAY') {
        const target = db.multiDayPasses.find(p => p.id === passId);
        if (!target) {
          res.status(404).json({ error: 'Multi-day pass not found' });
          return;
        }
        commitMutation(draft => {
          draft.multiDayPasses = draft.multiDayPasses.map(p =>
            p.id === passId
              ? { ...p, status: 'APPROVED', approvedBy: reviewer, approvalNotes: finalNotes, reviewedAt: stamp }
              : p
          );
          draft.notifications.unshift({
            id: `notif-${Date.now()}-md-app`,
            recipientName: target.studentName,
            recipientContact: target.phone,
            channel: 'SMS',
            title: 'Multi-Day Leave Approved',
            message: `Your leave to ${target.destinationAddress} was approved. Gate Pass OTP: ${target.passCode}. Remarks: ${finalNotes}`,
            timestamp: ts,
            status: 'DELIVERED',
          });
          appendAuditLog(draft, {
            actorId: req.authUser!.id,
            actorName: reviewer,
            actorRole: req.authUser!.role,
            action: 'PASS_APPROVED',
            targetType: 'PASS',
            targetId: passId,
            summary: `Approved Multi-Day leave #${target.passCode} for ${target.studentName}.`,
            timestamp: ts,
          });
        });
      } else if (passType === 'VISITOR') {
        const target = db.visitorPasses.find(p => p.id === passId);
        if (!target) {
          res.status(404).json({ error: 'Visitor pass not found' });
          return;
        }
        commitMutation(draft => {
          draft.visitorPasses = draft.visitorPasses.map(p =>
            p.id === passId
              ? { ...p, status: 'APPROVED', approvedBy: reviewer, approvalNotes: finalNotes, reviewedAt: stamp }
              : p
          );
          draft.notifications.unshift({
            id: `notif-${Date.now()}-vis-app`,
            recipientName: target.visitorName,
            recipientContact: target.visitorPhone,
            channel: 'SMS',
            title: 'Campus Visitor Access Granted',
            message: `Visitor entry approved for host student ${target.hostStudentName}. Pass Key: ${target.passCode}. Remarks: ${finalNotes}`,
            timestamp: ts,
            status: 'DELIVERED',
          });
          appendAuditLog(draft, {
            actorId: req.authUser!.id,
            actorName: reviewer,
            actorRole: req.authUser!.role,
            action: 'VISITOR_APPROVED',
            targetType: 'PASS',
            targetId: passId,
            summary: `Approved Visitor pass #${target.passCode} for ${target.visitorName}.`,
            timestamp: ts,
          });
        });
      } else if (passType === 'SAME_DAY') {
        const target = db.sameDayPasses.find(p => p.id === passId);
        if (!target) {
          res.status(404).json({ error: 'Same-day pass not found' });
          return;
        }
        commitMutation(draft => {
          draft.sameDayPasses = draft.sameDayPasses.map(p =>
            p.id === passId ? { ...p, status: 'APPROVED' } : p
          );
          appendAuditLog(draft, {
            actorId: req.authUser!.id,
            actorName: reviewer,
            actorRole: req.authUser!.role,
            action: 'PASS_APPROVED',
            targetType: 'PASS',
            targetId: passId,
            summary: `Approved Same-Day pass #${target.passCode} for ${target.studentName}.`,
            timestamp: ts,
          });
        });
      }

      res.json({ state: sanitizeStateForClient(db) });
    }
  );

  // Reject Pass (Warden or Master)
  app.post(
    '/api/passes/:passType/:id/reject',
    requireAuth,
    requireRole('WARDEN', 'MASTER'),
    blockIfMaintenance,
    (req: AuthedRequest, res: Response) => {
      const passType = req.params.passType as PassType;
      if (!VALID_PASS_TYPES.includes(passType)) {
        res.status(400).json({ error: 'Invalid pass type specified.' });
        return;
      }
      const passId = req.params.id;
      const exists =
        passType === 'MULTI_DAY'
          ? db.multiDayPasses.some(p => p.id === passId)
          : passType === 'VISITOR'
          ? db.visitorPasses.some(p => p.id === passId)
          : db.sameDayPasses.some(p => p.id === passId);
      if (!exists) {
        res.status(404).json({ error: 'Pass not found.' });
        return;
      }

      const { approverName, notes, reviewedAt } = req.body as {
        approverName?: string;
        notes?: string;
        reviewedAt?: string;
      };

      const reviewer = approverName || req.authUser?.name || 'Chief Warden';
      const stamp =
        reviewedAt ||
        new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
      const finalNotes = (notes || '').trim() || 'Request declined by Concerned Department.';
      const nowIso = new Date().toISOString();

      commitMutation(draft => {
        if (passType === 'MULTI_DAY') {
          draft.multiDayPasses = draft.multiDayPasses.map(p =>
            p.id === passId
              ? { ...p, status: 'REJECTED', approvedBy: reviewer, approvalNotes: finalNotes, reviewedAt: stamp }
              : p
          );
        } else if (passType === 'VISITOR') {
          draft.visitorPasses = draft.visitorPasses.map(p =>
            p.id === passId
              ? { ...p, status: 'REJECTED', approvedBy: reviewer, approvalNotes: finalNotes, reviewedAt: stamp }
              : p
          );
        } else if (passType === 'SAME_DAY') {
          draft.sameDayPasses = draft.sameDayPasses.map(p =>
            p.id === passId ? { ...p, status: 'REJECTED' } : p
          );
        }
        appendAuditLog(draft, {
          actorId: req.authUser!.id,
          actorName: reviewer,
          actorRole: req.authUser!.role,
          action: 'PASS_REJECTED',
          targetType: 'PASS',
          targetId: passId,
          summary: `Rejected ${passType} pass ${passId}: ${finalNotes}`,
          timestamp: nowIso,
        });
      });

      res.json({ state: sanitizeStateForClient(db) });
    }
  );

  // AI Risk Assessment (Warden or Master)
  app.post(
    '/api/passes/:passType/:id/ai-assess',
    requireAuth,
    requireRole('WARDEN', 'MASTER'),
    async (req: Request, res: Response) => {
      const passType = req.params.passType as 'MULTI_DAY' | 'VISITOR';
      if (passType !== 'MULTI_DAY' && passType !== 'VISITOR') {
        res.status(400).json({ error: 'AI risk assessment supports MULTI_DAY or VISITOR passes.' });
        return;
      }
      const passId = req.params.id;

      if (passType === 'MULTI_DAY') {
        const pass = db.multiDayPasses.find(p => p.id === passId);
        if (!pass) {
          res.status(404).json({ error: 'Pass not found' });
          return;
        }
        const analysis = await runGeminiRiskEvaluation('MULTI_DAY', {
          studentName: pass.studentName,
          studentDept: pass.department,
          destinationOrAddress: pass.destinationAddress,
          reasonOrPurpose: pass.reason,
          datesOrSchedule: `${pass.departureDate} to ${pass.returnDate}`,
        });
        commitMutation(draft => {
          draft.multiDayPasses = draft.multiDayPasses.map(p =>
            p.id === passId ? { ...p, aiRiskAnalysis: analysis } : p
          );
        });
        res.json({ analysis, state: sanitizeStateForClient(db) });
        return;
      }

      const pass = db.visitorPasses.find(p => p.id === passId);
      if (!pass) {
        res.status(404).json({ error: 'Visitor pass not found' });
        return;
      }
      const analysis = await runGeminiRiskEvaluation('VISITOR', {
        studentName: pass.hostStudentName,
        destinationOrAddress: pass.address,
        reasonOrPurpose: pass.purpose,
        datesOrSchedule: pass.arrivalScheduled,
        relationship: pass.relationship,
        visitorPhone: pass.visitorPhone,
      });
      commitMutation(draft => {
        draft.visitorPasses = draft.visitorPasses.map(p =>
          p.id === passId ? { ...p, aiRiskAnalysis: analysis } : p
        );
      });
      res.json({ analysis, state: sanitizeStateForClient(db) });
    }
  );

  // Gate Guard Action (EXIT / ENTRY)
  app.post(
    '/api/gate/action',
    requireAuth,
    requireRole('GUARD', 'MASTER', 'WARDEN'),
    blockIfMaintenance,
    (req: AuthedRequest, res: Response) => {
      const body = req.body as {
        passId: string;
        passType: PassType;
        action: 'EXIT' | 'ENTRY';
        notes?: string;
        guardId?: string;
        guardName?: string;
        simulatedTimeIso?: string;
        localHour?: number;
        localMinute?: number;
        logId?: string;
      };

      if (!body.passId || !VALID_PASS_TYPES.includes(body.passType) || (body.action !== 'EXIT' && body.action !== 'ENTRY')) {
        res.status(400).json({ success: false, error: 'Valid passId, passType, and action (EXIT/ENTRY) are required.' });
        return;
      }

      const simDate = body.simulatedTimeIso ? new Date(body.simulatedTimeIso) : new Date();
      const timestamp = simDate.toISOString();
      const guardName = req.authUser!.name;
      const guardId = req.authUser!.id;
      const logId = body.logId || `log-${Date.now()}`;

      const [curfewHour, curfewMinute] = (db.systemSettings.curfewTime || '23:00')
        .split(':')
        .map(Number);
      const configuredFine = db.systemSettings.lateFineAmount ?? 15;
      const maxStrikes = db.systemSettings.maxStrikes ?? 3;

      if (body.passType === 'SAME_DAY') {
        const pass = db.sameDayPasses.find(p => p.id === body.passId);
        if (!pass) {
          res.status(404).json({ success: false, error: 'Pass record not found.' });
          return;
        }
        if (body.action === 'EXIT' && pass.status !== 'APPROVED') {
          res.status(409).json({ success: false, error: `Cannot mark EXIT while pass status is ${pass.status}.` });
          return;
        }
        if (body.action === 'ENTRY' && pass.status !== 'OUT') {
          res.status(409).json({ success: false, error: `Cannot mark ENTRY while pass status is ${pass.status}.` });
          return;
        }

        if (body.action === 'EXIT') {
          const newLog: GateLog = {
            id: logId,
            passId: body.passId,
            passType: body.passType,
            passCode: pass.passCode,
            subjectName: pass.studentName,
            subjectIdentifier: pass.studentCode,
            guardId,
            guardName,
            gateName: 'Main Campus North Gate 1',
            action: 'EXIT',
            timestamp,
            notes: body.notes || 'Student checked OUT cleanly.',
          };

          commitMutation(draft => {
            draft.sameDayPasses = draft.sameDayPasses.map(p =>
              p.id === body.passId ? { ...p, status: 'OUT', actualExitAt: timestamp } : p
            );
            if (!draft.gateLogs.some(l => l.id === logId)) {
              draft.gateLogs.unshift(newLog);
            }
            appendAuditLog(draft, {
              actorId: guardId,
              actorName: guardName,
              actorRole: req.authUser!.role,
              action: 'GATE_EXIT_VERIFIED',
              targetType: 'PASS',
              targetId: pass.id,
              summary: `Verified EXIT for ${pass.studentName} (#${pass.passCode}).`,
              timestamp,
            });
          });

          res.json({
            outcome: {
              success: true,
              message: `Exit verified for ${pass.studentName}. Status updated to OUT.`,
            },
            state: sanitizeStateForClient(db),
          });
          return;
        }

        // ENTRY check against configured curfewTime
        const currentSimHour =
          typeof body.localHour === 'number' ? body.localHour : simDate.getHours();
        const currentSimMinute =
          typeof body.localMinute === 'number' ? body.localMinute : simDate.getMinutes();
        const isLate =
          currentSimHour > curfewHour ||
          (currentSimHour === curfewHour && currentSimMinute > curfewMinute) ||
          currentSimHour < 6;

        let fineApplied = 0;
        let newStatus: SameDayPass['status'] = 'RETURNED';

        commitMutation(draft => {
          if (isLate) {
            newStatus = 'LATE_RETURN';
            fineApplied = configuredFine;
            const delayMins =
              currentSimHour >= curfewHour
                ? Math.max(1, (currentSimHour - curfewHour) * 60 + (currentSimMinute - curfewMinute))
                : currentSimMinute + 60;

            const targetStudent = draft.users.find(u => u.id === pass.studentId);
            const newStrikeCount = (targetStudent?.strikesCount || 0) + 1;

            draft.users = draft.users.map(u =>
              u.id === pass.studentId ? { ...u, strikesCount: newStrikeCount } : u
            );

            const defaulterRecord: DefaulterRecord = {
              id: `def-${Date.now()}`,
              studentId: pass.studentId,
              studentName: pass.studentName,
              studentCode: pass.studentCode,
              hostelRoom: pass.hostelRoom,
              passId: body.passId,
              passType: 'SAME_DAY',
              passCode: pass.passCode,
              expectedReturn: `${db.systemSettings.curfewTime} (Curfew)`,
              actualReturn: `${simDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (Late Entry)`,
              delayMinutes: delayMins,
              fineAmount: fineApplied,
              strikeCount: newStrikeCount,
              status: 'UNPAID',
              createdAt: timestamp,
            };
            draft.defaulters.unshift(defaulterRecord);

            const studentAlert: NotificationLog = {
              id: `notif-${Date.now()}-late-stu`,
              recipientName: pass.studentName,
              recipientContact: pass.phone,
              channel: 'SMS',
              title: `Curfew Violation: Strike ${newStrikeCount} of ${maxStrikes}`,
              message: `Clocked in late at ${simDate.toLocaleTimeString()}. Curfew (${db.systemSettings.curfewTime}) breached. Fixed fine of $${fineApplied} levied. Strike ${newStrikeCount}/${maxStrikes} registered.`,
              timestamp,
              status: 'DELIVERED',
            };

            const wardenAlert: NotificationLog = {
              id: `notif-${Date.now()}-late-wrd`,
              recipientName: 'Chief Warden',
              recipientContact: 'warden@campus.edu',
              channel: 'EMAIL',
              title: `LATE_ENTRY Flag: ${pass.studentName} (${pass.studentCode})`,
              message: `${pass.studentName} returned at ${simDate.toLocaleTimeString()} (${delayMins} min delay). Disciplinary Strike ${newStrikeCount}/${maxStrikes} added.`,
              timestamp,
              status: 'DELIVERED',
            };

            draft.notifications.unshift(studentAlert, wardenAlert);
          }

          draft.sameDayPasses = draft.sameDayPasses.map(p =>
            p.id === body.passId ? { ...p, status: newStatus, actualReturnAt: timestamp } : p
          );

          const newLog: GateLog = {
            id: logId,
            passId: body.passId,
            passType: body.passType,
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
              ? `Curfew Violation: Inbound past ${db.systemSettings.curfewTime}. Fixed $${configuredFine} fine levied.`
              : body.notes || 'Timely return within curfew hours.',
          };

          if (!draft.gateLogs.some(l => l.id === logId)) {
            draft.gateLogs.unshift(newLog);
          }

          appendAuditLog(draft, {
            actorId: guardId,
            actorName: guardName,
            actorRole: req.authUser!.role,
            action: isLate ? 'CURFEW_VIOLATION_ENTRY' : 'GATE_ENTRY_VERIFIED',
            targetType: 'PASS',
            targetId: pass.id,
            summary: isLate
              ? `Late return logged for ${pass.studentName} (#${pass.passCode}) with $${configuredFine} fine.`
              : `Verified timely return for ${pass.studentName} (#${pass.passCode}).`,
            timestamp,
          });
        });

        res.json({
          outcome: {
            success: true,
            isLate,
            fineApplied: isLate ? fineApplied : 0,
            message: isLate
              ? `Late entry recorded! Returned past ${db.systemSettings.curfewTime} curfew. Fixed $${fineApplied} fine & strike applied.`
              : `Return entry verified for ${pass.studentName}. Welcome back!`,
          },
          state: sanitizeStateForClient(db),
        });
        return;
      }

      if (body.passType === 'MULTI_DAY') {
        const pass = db.multiDayPasses.find(p => p.id === body.passId);
        if (!pass) {
          res.status(404).json({ success: false, error: 'Pass not found.' });
          return;
        }
        if (body.action === 'EXIT' && pass.status !== 'APPROVED') {
          res.status(409).json({ success: false, error: `Cannot mark EXIT while pass status is ${pass.status}.` });
          return;
        }
        if (body.action === 'ENTRY' && pass.status !== 'OUT') {
          res.status(409).json({ success: false, error: `Cannot mark ENTRY while pass status is ${pass.status}.` });
          return;
        }

        const isExit = body.action === 'EXIT';
        const log: GateLog = {
          id: logId,
          passId: body.passId,
          passType: body.passType,
          passCode: pass.passCode,
          subjectName: pass.studentName,
          subjectIdentifier: pass.studentCode,
          guardId,
          guardName,
          gateName: 'Main Campus North Gate 1',
          action: isExit ? 'EXIT' : 'ENTRY',
          timestamp,
          notes:
            body.notes ||
            (isExit ? 'Student departing for multi-day leave.' : 'Student returned from multi-day leave.'),
        };

        commitMutation(draft => {
          draft.multiDayPasses = draft.multiDayPasses.map(p =>
            p.id === body.passId
              ? isExit
                ? { ...p, status: 'OUT', actualExitAt: timestamp }
                : { ...p, status: 'RETURNED', actualReturnAt: timestamp }
              : p
          );
          if (!draft.gateLogs.some(l => l.id === logId)) {
            draft.gateLogs.unshift(log);
          }
          appendAuditLog(draft, {
            actorId: guardId,
            actorName: guardName,
            actorRole: req.authUser!.role,
            action: isExit ? 'MULTI_DAY_EXIT' : 'MULTI_DAY_ENTRY',
            targetType: 'PASS',
            targetId: pass.id,
            summary: `${isExit ? 'Departure' : 'Return'} recorded for ${pass.studentName} (#${pass.passCode}).`,
            timestamp,
          });
        });

        res.json({
          outcome: {
            success: true,
            message: isExit
              ? `Departure recorded for ${pass.studentName}.`
              : `Return recorded for ${pass.studentName}.`,
          },
          state: sanitizeStateForClient(db),
        });
        return;
      }

      // VISITOR PASS
      const pass = db.visitorPasses.find(p => p.id === body.passId);
      if (!pass) {
        res.status(404).json({ success: false, error: 'Visitor pass not found.' });
        return;
      }
      if (body.action === 'ENTRY' && pass.status !== 'APPROVED') {
        res.status(409).json({ success: false, error: `Cannot check in visitor while status is ${pass.status}.` });
        return;
      }
      if (body.action === 'EXIT' && pass.status !== 'IN_CAMPUS') {
        res.status(409).json({ success: false, error: `Cannot check out visitor while status is ${pass.status}.` });
        return;
      }

      const isExit = body.action === 'EXIT';
      const log: GateLog = {
        id: logId,
        passId: body.passId,
        passType: body.passType,
        passCode: pass.passCode,
        subjectName: pass.visitorName,
        subjectIdentifier: pass.visitorPhone,
        guardId,
        guardName,
        gateName: 'Main Campus North Gate 1',
        action: isExit ? 'VISITOR_EXIT' : 'VISITOR_ENTRY',
        timestamp,
        notes:
          body.notes ||
          (isExit
            ? `Visitor departed campus. Host: ${pass.hostStudentName}.`
            : `Visitor ID checked and permitted inside campus. Host: ${pass.hostStudentName}.`),
      };

      commitMutation(draft => {
        draft.visitorPasses = draft.visitorPasses.map(p =>
          p.id === body.passId
            ? isExit
              ? { ...p, status: 'DEPARTED', actualExitAt: timestamp }
              : { ...p, status: 'IN_CAMPUS', actualEntryAt: timestamp }
            : p
        );
        if (!draft.gateLogs.some(l => l.id === logId)) {
          draft.gateLogs.unshift(log);
        }
        appendAuditLog(draft, {
          actorId: guardId,
          actorName: guardName,
          actorRole: req.authUser!.role,
          action: isExit ? 'VISITOR_EXIT' : 'VISITOR_ENTRY',
          targetType: 'PASS',
          targetId: pass.id,
          summary: `Visitor ${pass.visitorName} (#${pass.passCode}) ${isExit ? 'departed' : 'entered'}.`,
          timestamp,
        });
      });

      res.json({
        outcome: {
          success: true,
          message: isExit
            ? `Visitor departure logged for ${pass.visitorName}.`
            : `Visitor ${pass.visitorName} entered campus.`,
        },
        state: sanitizeStateForClient(db),
      });
    }
  );

  // Waive Fine (Warden or Master)
  app.post(
    '/api/defaulters/:id/waive',
    requireAuth,
    requireRole('WARDEN', 'MASTER'),
    blockIfMaintenance,
    (req: AuthedRequest, res: Response) => {
      const defaulterId = req.params.id;
      const target = db.defaulters.find(d => d.id === defaulterId);
      if (!target) {
        res.status(404).json({ error: 'Defaulter record not found.' });
        return;
      }

      const { waivedBy, reason } = req.body as { waivedBy?: string; reason?: string };
      const actor = waivedBy || req.authUser?.name || 'Chief Warden';
      const nowIso = new Date().toISOString();

      commitMutation(draft => {
        draft.defaulters = draft.defaulters.map(d =>
          d.id === defaulterId
            ? {
                ...d,
                status: 'WAIVED_BY_ADMIN',
                waivedBy: actor,
                waiverReason: reason || 'Excused with approved medical / emergency justification.',
              }
            : d
        );
        appendAuditLog(draft, {
          actorId: req.authUser!.id,
          actorName: actor,
          actorRole: req.authUser!.role,
          action: 'FINE_WAIVED',
          targetType: 'DEFAULTER',
          targetId: defaulterId,
          summary: `Waived fine ${defaulterId}: ${reason || 'Administrative exemption'}.`,
          timestamp: nowIso,
        });
      });

      res.json({ state: sanitizeStateForClient(db) });
    }
  );

  // Pay Fine
  app.post('/api/defaulters/:id/pay', requireAuth, blockIfMaintenance, (req: AuthedRequest, res: Response) => {
    const defaulterId = req.params.id;
    const target = db.defaulters.find(d => d.id === defaulterId);
    if (!target) {
      res.status(404).json({ error: 'Defaulter record not found.' });
      return;
    }
    if (
      target.studentId !== req.authUser!.id &&
      req.authUser!.role !== 'MASTER' &&
      req.authUser!.role !== 'WARDEN'
    ) {
      res.status(403).json({ error: 'You are not authorized to settle this defaulter fine.' });
      return;
    }

    const nowIso = new Date().toISOString();
    commitMutation(draft => {
      draft.defaulters = draft.defaulters.map(d =>
        d.id === defaulterId ? { ...d, status: 'PAID' } : d
      );
      appendAuditLog(draft, {
        actorId: req.authUser!.id,
        actorName: req.authUser!.name,
        actorRole: req.authUser!.role,
        action: 'FINE_PAID',
        targetType: 'DEFAULTER',
        targetId: defaulterId,
        summary: `Marked defaulter fine ${defaulterId} as PAID.`,
        timestamp: nowIso,
      });
    });
    res.json({ state: sanitizeStateForClient(db) });
  });

  // Clear Notification
  app.delete('/api/notifications/:id', requireAuth, blockIfMaintenance, (req: Request, res: Response) => {
    const notifId = req.params.id;
    if (!db.notifications.some(n => n.id === notifId)) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    commitMutation(draft => {
      draft.notifications = draft.notifications.filter(n => n.id !== notifId);
    });
    res.json({ state: sanitizeStateForClient(db) });
  });

  // =========================================================================
  // SHUTTLE DISPATCH & STOP DEMAND ENDPOINTS
  // =========================================================================

  app.post(
    '/api/shuttle/trips',
    requireAuth,
    requireRole('DRIVER', 'MASTER', 'WARDEN'),
    blockIfMaintenance,
    (req: AuthedRequest, res: Response) => {
      const body = req.body as {
        id?: string;
        routeName: string;
        busNumber: string;
        driverId?: string;
        driverName?: string;
        driverPhone?: string;
        departureWindow: string;
        stops: ShuttleStopConfig[];
        launchedAt?: string;
      };

      if (!Array.isArray(body.stops) || body.stops.length === 0) {
        res.status(400).json({ error: 'At least one shuttle stop must be configured.' });
        return;
      }

      const driver =
        db.users.find(u => u.id === body.driverId) ||
        db.users.find(u => u.role === 'DRIVER');
      const tripId = body.id || `trip-shuttle-${Date.now()}`;
      const launchedAt = body.launchedAt || new Date().toISOString();

      const outSameDay = db.sameDayPasses.filter(p => p.status === 'OUT');
      const outMultiDay = db.multiDayPasses.filter(p => p.status === 'OUT');
      const totalOutStudents = new Set([
        ...outSameDay.map(p => p.studentId),
        ...outMultiDay.map(p => p.studentId),
      ]).size;

      const newTrip: ShuttleTrip = {
        id: tripId,
        routeName: body.routeName || 'Evening Campus Return Shuttle',
        busNumber: body.busNumber || 'CG-04-IIMR-01',
        driverId: driver?.id || 'user-driver-1',
        driverName: body.driverName || driver?.name || 'Ramesh Verma',
        driverPhone: body.driverPhone || driver?.phone || '+91 98260 55441',
        departureWindow: body.departureWindow || '19:30 - 20:30',
        status: 'OPEN',
        launchedAt,
        targetedOutCount: totalOutStudents,
        stops: body.stops,
      };

      const stopSummary = newTrip.stops.map(s => `${s.code} (${s.name})`).join(', ');
      const broadcastNotif: NotificationLog = {
        id: `notif-shuttle-${Date.now()}`,
        recipientName: `Outside-Campus Students (${totalOutStudents} OUT)`,
        recipientContact: 'Active GatePass Holders',
        channel: 'SMS',
        title: `Shuttle Stop Check-In Open: ${newTrip.busNumber}`,
        message: `${newTrip.driverName} launched "${newTrip.routeName}" (${newTrip.departureWindow}). Stops: ${stopSummary}. Select your pickup stop & arrival time in Student Portal so the bus does not wait or skip your stop.`,
        timestamp: launchedAt,
        status: 'DELIVERED',
      };

      commitMutation(draft => {
        draft.shuttleTrips = [
          newTrip,
          ...draft.shuttleTrips.map(t =>
            t.status === 'OPEN' || t.status === 'IN_TRANSIT'
              ? { ...t, status: 'COMPLETED' as const }
              : t
          ),
        ];
        draft.notifications.unshift(broadcastNotif);
        appendAuditLog(draft, {
          actorId: req.authUser!.id,
          actorName: req.authUser!.name,
          actorRole: req.authUser!.role,
          action: 'SHUTTLE_TRIP_LAUNCHED',
          targetType: 'SHUTTLE',
          targetId: newTrip.id,
          summary: `Launched shuttle "${newTrip.routeName}" (${newTrip.busNumber}) targeting ${totalOutStudents} OUT students.`,
          timestamp: launchedAt,
        });
      });

      res.json({ trip: newTrip, state: sanitizeStateForClient(db) });
    }
  );

  app.post(
    '/api/shuttle/trips/:tripId/stops/:stopId/status',
    requireAuth,
    requireRole('DRIVER', 'MASTER', 'WARDEN'),
    blockIfMaintenance,
    (req: AuthedRequest, res: Response) => {
      const { tripId, stopId } = req.params;
      const { status, timestamp } = req.body as {
        status: ShuttleStopStatus;
        timestamp?: string;
      };

      if (!VALID_STOP_STATUSES.includes(status)) {
        res.status(400).json({ error: 'Invalid shuttle stop status.' });
        return;
      }

      const ts = timestamp || new Date().toISOString();
      const trip = db.shuttleTrips.find(t => t.id === tripId);
      if (!trip) {
        res.status(404).json({ error: 'Shuttle trip not found' });
        return;
      }
      const targetStop = trip.stops.find(s => s.id === stopId);
      if (!targetStop) {
        res.status(404).json({ error: 'Shuttle stop not found' });
        return;
      }

      commitMutation(draft => {
        draft.shuttleTrips = draft.shuttleTrips.map(t => {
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
          const nextTripStatus: ShuttleTrip['status'] = allDone
            ? 'COMPLETED'
            : status === 'ARRIVED' || status === 'DEPARTED'
            ? 'IN_TRANSIT'
            : t.status;

          return { ...t, stops: updatedStops, status: nextTripStatus };
        });

        if (status === 'ARRIVED') {
          const waitingStudents = draft.shuttleRegistrations.filter(
            r =>
              r.tripId === tripId &&
              r.stopId === stopId &&
              r.status !== 'BOARDED' &&
              r.status !== 'CANCELLED'
          );
          draft.notifications.unshift({
            id: `notif-stop-${Date.now()}`,
            recipientName: `${targetStop.code} Passengers (${waitingStudents.length})`,
            recipientContact: targetStop.name,
            channel: 'SMS',
            title: `Shuttle Arrived at ${targetStop.code}: ${targetStop.name}`,
            message: `Bus ${trip.busNumber} has reached ${targetStop.landmark}. Please board with your GatePass QR/OTP code.`,
            timestamp: ts,
            status: 'DELIVERED',
          });
        }
      });

      res.json({ state: sanitizeStateForClient(db) });
    }
  );

  app.post('/api/shuttle/register', requireAuth, blockIfMaintenance, (req: AuthedRequest, res: Response) => {
    const body = req.body as {
      id?: string;
      tripId: string;
      studentId: string;
      stopId: string;
      expectedArrivalTime: string;
      passId?: string;
      passCode?: string;
      notes?: string;
      registeredAt?: string;
    };

    const resolved = resolveTargetUser(req, body.studentId);
    if (!resolved.user) {
      res.status(resolved.errorStatus || 403).json({ error: resolved.errorMsg });
      return;
    }
    const student = resolved.user;
    const trip = db.shuttleTrips.find(t => t.id === body.tripId);
    if (!trip) {
      res.status(404).json({ error: 'Trip not found' });
      return;
    }
    if (!body.expectedArrivalTime || !body.expectedArrivalTime.trim()) {
      res.status(400).json({ error: 'Expected arrival time at stop is required.' });
      return;
    }

    const stop = trip.stops.find(s => s.id === body.stopId);
    if (!stop) {
      res.status(404).json({ error: 'Selected bus stop not found' });
      return;
    }

    const activePass =
      db.sameDayPasses.find(
        p => p.studentId === student.id && (p.status === 'OUT' || p.status === 'APPROVED')
      ) ||
      db.multiDayPasses.find(
        p => p.studentId === student.id && (p.status === 'OUT' || p.status === 'APPROVED')
      );

    const registeredAt = body.registeredAt || new Date().toISOString();
    const existing = db.shuttleRegistrations.find(
      r => r.tripId === body.tripId && r.studentId === student.id && r.status !== 'CANCELLED'
    );

    let savedReg: ShuttleRegistration;

    if (existing) {
      savedReg = {
        ...existing,
        stopId: stop.id,
        stopCode: stop.code,
        stopName: stop.name,
        expectedArrivalTime: body.expectedArrivalTime,
        passId: body.passId || activePass?.id || existing.passId,
        passCode: body.passCode || activePass?.passCode || existing.passCode,
        notes: body.notes ?? existing.notes,
        registeredAt,
      };
      commitMutation(draft => {
        draft.shuttleRegistrations = draft.shuttleRegistrations.map(r =>
          r.id === existing.id ? savedReg : r
        );
      });
    } else {
      savedReg = {
        id: body.id || `sreg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        tripId: body.tripId,
        studentId: student.id,
        studentName: student.name,
        studentCode: student.studentId || 'STU-000',
        phone: student.phone,
        passId: body.passId || activePass?.id || 'walk-on',
        passCode: body.passCode || activePass?.passCode || '000000',
        stopId: stop.id,
        stopCode: stop.code,
        stopName: stop.name,
        expectedArrivalTime: body.expectedArrivalTime,
        status: 'REGISTERED',
        registeredAt,
        notes: body.notes,
      };
      commitMutation(draft => {
        draft.shuttleRegistrations.unshift(savedReg);
      });
    }

    res.json({ registration: savedReg, state: sanitizeStateForClient(db) });
  });

  app.post('/api/shuttle/registrations/:id/status', requireAuth, blockIfMaintenance, (req: AuthedRequest, res: Response) => {
    const regId = req.params.id;
    const { status, timestamp } = req.body as {
      status: ShuttleRegistrationStatus;
      timestamp?: string;
    };

    if (!VALID_REG_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid shuttle registration status.' });
      return;
    }

    const target = db.shuttleRegistrations.find(r => r.id === regId);
    if (!target) {
      res.status(404).json({ error: 'Shuttle registration not found.' });
      return;
    }

    const actorRole = req.authUser!.role;
    const isTransitAuthority = actorRole === 'DRIVER' || actorRole === 'MASTER' || actorRole === 'WARDEN';
    if (status === 'BOARDED' && !isTransitAuthority) {
      res.status(403).json({ error: 'Only Bus Driver, Warden, or Master can mark passengers as BOARDED.' });
      return;
    }
    if (!isTransitAuthority && target.studentId !== req.authUser!.id) {
      res.status(403).json({ error: 'You can only update your own shuttle pickup registration.' });
      return;
    }

    const ts = timestamp || new Date().toISOString();

    commitMutation(draft => {
      draft.shuttleRegistrations = draft.shuttleRegistrations.map(r =>
        r.id === regId
          ? {
              ...r,
              status,
              boardedAt: status === 'BOARDED' ? ts : r.boardedAt,
            }
          : r
      );
    });

    res.json({ state: sanitizeStateForClient(db) });
  });

  app.post(
    '/api/shuttle/board-by-code',
    requireAuth,
    requireRole('DRIVER', 'MASTER', 'WARDEN'),
    blockIfMaintenance,
    (req: Request, res: Response) => {
      const { tripId, stopId, passCode, timestamp } = req.body as {
        tripId: string;
        stopId: string;
        passCode: string;
        timestamp?: string;
      };

      const cleanCode = (passCode || '').trim().replace(/-/g, '');
      const ts = timestamp || new Date().toISOString();

      if (!cleanCode) {
        res.status(400).json({ success: false, message: 'Enter a 6-digit GatePass OTP code.' });
        return;
      }

      const trip = db.shuttleTrips.find(t => t.id === tripId);
      const stop = trip?.stops.find(s => s.id === stopId);
      if (!trip || !stop) {
        res.status(404).json({ success: false, message: 'Active shuttle trip or stop not found.' });
        return;
      }

      const existingReg = db.shuttleRegistrations.find(
        r => r.tripId === tripId && r.passCode === cleanCode && r.status !== 'CANCELLED'
      );

      if (existingReg) {
        commitMutation(draft => {
          draft.shuttleRegistrations = draft.shuttleRegistrations.map(r =>
            r.id === existingReg.id ? { ...r, status: 'BOARDED', boardedAt: ts } : r
          );
        });
        res.json({
          success: true,
          message: `${existingReg.studentName} (${existingReg.studentCode}) verified & boarded at ${existingReg.stopCode}.`,
          state: sanitizeStateForClient(db),
        });
        return;
      }

      if (!db.systemSettings.allowDriverWalkOnBoarding) {
        res.json({
          success: false,
          message: 'Walk-on shuttle boarding is currently disabled by Master Policy.',
        });
        return;
      }

      const sdPass = db.sameDayPasses.find(p => p.passCode === cleanCode);
      const mdPass = db.multiDayPasses.find(p => p.passCode === cleanCode);
      const matchedPass = sdPass || mdPass;

      if (!matchedPass) {
        res.json({
          success: false,
          message: `No active GatePass found matching code #${cleanCode}.`,
        });
        return;
      }

      const walkOnReg: ShuttleRegistration = {
        id: `sreg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        tripId,
        studentId: matchedPass.studentId,
        studentName: matchedPass.studentName,
        studentCode: matchedPass.studentCode,
        phone: matchedPass.phone,
        passId: matchedPass.id,
        passCode: matchedPass.passCode,
        stopId: stop.id,
        stopCode: stop.code,
        stopName: stop.name,
        expectedArrivalTime: new Date(ts).toTimeString().slice(0, 5),
        status: 'BOARDED',
        registeredAt: ts,
        boardedAt: ts,
        notes: 'Verified walk-on via GatePass QR/OTP',
      };

      commitMutation(draft => {
        draft.shuttleRegistrations.unshift(walkOnReg);
      });

      res.json({
        success: true,
        message: `${matchedPass.studentName} (${matchedPass.studentCode}) checked in via GatePass #${cleanCode} and boarded at ${stop.code}.`,
        state: sanitizeStateForClient(db),
      });
    }
  );

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
    if (err) {
      console.error('Unhandled API error:', err);
      res.status(500).json({ error: 'Internal server error.' });
      return;
    }
    next();
  });

  // Vite dev middleware or static dist serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const assetsDir = path.resolve(__dirname, 'src', 'assets');
    app.use('/src/assets', express.static(assetsDir));
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`IIMR GatePass live server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start IIMR GatePass server:', err);
  process.exit(1);
});
