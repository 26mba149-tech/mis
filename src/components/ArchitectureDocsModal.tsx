import React, { useState } from 'react';
import { Database, FileCode, Server, Layers, Check, Copy, X } from 'lucide-react';

interface ArchitectureDocsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ArchitectureDocsModal: React.FC<ArchitectureDocsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'POSTGRES' | 'PRISMA' | 'API' | 'CRON'>('POSTGRES');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const copyToClipboard = (text: string) => {
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const postgresDDL = `-- ========================================================
-- IIMR GatePass: Unified PostgreSQL & RBAC Schema
-- ========================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(120) NOT NULL,
    email VARCHAR(160) UNIQUE NOT NULL,
    phone VARCHAR(25) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('STUDENT', 'WARDEN', 'GUARD', 'DRIVER', 'MASTER')),
    student_id VARCHAR(30) UNIQUE,
    department VARCHAR(80),
    hostel_block VARCHAR(60),
    room_number VARCHAR(20),
    strikes_count INT DEFAULT 0 CHECK (strikes_count >= 0),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE system_settings (
    id VARCHAR(32) PRIMARY KEY DEFAULT 'system-settings',
    curfew_time VARCHAR(5) NOT NULL DEFAULT '23:00',
    earliest_exit_time VARCHAR(5) NOT NULL DEFAULT '08:00',
    late_fine_amount DECIMAL(10,2) NOT NULL DEFAULT 15.00,
    max_strikes INT NOT NULL DEFAULT 3,
    auto_approve_same_day BOOLEAN DEFAULT TRUE,
    require_parent_otp_multi_day BOOLEAN DEFAULT TRUE,
    maintenance_read_only_mode BOOLEAN DEFAULT FALSE
);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_id UUID REFERENCES users(id),
    actor_role VARCHAR(20) NOT NULL,
    action VARCHAR(64) NOT NULL,
    target_type VARCHAR(32) NOT NULL,
    target_id VARCHAR(80) NOT NULL,
    summary TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);`;

  const prismaSchema = `// prisma/schema.prisma
enum Role {
  STUDENT
  WARDEN
  GUARD
  DRIVER
  MASTER
}

model User {
  id           String   @id @default(uuid()) @db.Uuid
  name         String
  email        String   @unique
  phone        String
  role         Role
  studentId    String?  @unique
  department   String?
  strikesCount Int      @default(0)
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())
}

model SystemSettings {
  id                         String  @id @default("system-settings")
  curfewTime                 String  @default("23:00")
  lateFineAmount             Decimal @default(15.00)
  maxStrikes                 Int     @default(3)
  autoApproveSameDay         Boolean @default(true)
  requireParentOtpForMultiDay Boolean @default(true)
  maintenanceReadOnlyMode    Boolean @default(false)
}`;

  const restApiDoc = `Live Express REST + SSE Endpoints (server.ts + .gatepass-db.json)
======================================================================

1. Authentication & Master Bootstrap (scrypt + HMAC-SHA256 Bearer)
   GET  /api/auth/master-status   -> { envConfigured, claimed }
   POST /api/auth/master-claim    -> Claim first-run Master passcode -> { token, user }
   POST /api/auth/login           -> Role-scoped credential auth -> { token, user }
   POST /api/auth/demo-login      -> Active non-MASTER demo quick sign-in -> { token, user }
   GET  /api/auth/me              -> Revalidate active Bearer session
   POST /api/auth/logout          -> Revokes active Bearer session token

2. Master Access Control & Analytics (RBAC-Protected)
   POST   /api/master/users       -> Provision account with scrypt password hash (MASTER)
   PATCH  /api/master/users/:id   -> Update role, status, strikes, or reset secrets (MASTER)
   DELETE /api/master/users/:id   -> Revoke non-MASTER account (MASTER)
   PATCH  /api/master/settings    -> Enforce curfew, penalty, and lock rules live (MASTER)
   GET    /api/master/export      -> Sanitized JSON snapshot or CSV export (MASTER / WARDEN)
   GET    /api/analytics          -> Aggregated telemetry & charts (MASTER / WARDEN)
   GET    /api/audit-logs         -> Filterable immutable audit log feed (MASTER / WARDEN)

3. Real-Time Mobility, Guard & Shuttle Endpoints
   GET  /api/health               -> Live server version & database timestamp
   GET  /api/state                -> Live sanitized database snapshot
   GET  /api/events               -> SSE real-time state:sync stream
   GET  /api/gate/lookup/:code    -> Server-verified QR/OTP pass lookup (GUARD / WARDEN / DRIVER)
   POST /api/passes/same-day | multi-day | visitor
   POST /api/gate/action          -> Guard EXIT / ENTRY + dynamic curfew penalty engine
   POST /api/shuttle/trips | register | board-by-code`;

  const cronJobCode = `// Curfew & Penalty Policy Engine (Dynamic Master Governance)
const [curfewHour, curfewMinute] = systemSettings.curfewTime.split(':').map(Number);
const configuredFine = systemSettings.lateFineAmount;
const maxStrikes = systemSettings.maxStrikes;

const isLate =
  currentSimHour > curfewHour ||
  (currentSimHour === curfewHour && currentSimMinute > curfewMinute) ||
  currentSimHour < 6;

if (isLate) {
  // Levies configured flat fine, increments strike counter (up to maxStrikes governance),
  // records DefaulterRecord, dispatches SMS/Email alerts, and logs immutable AuditLogEntry.
}`;

  const currentContent =
    activeTab === 'POSTGRES'
      ? postgresDDL
      : activeTab === 'PRISMA'
      ? prismaSchema
      : activeTab === 'API'
      ? restApiDoc
      : cronJobCode;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0A0C0F]/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#171A20] rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-[#2B303C] overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#2B303C] bg-[#1F232B] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#4B7BE5]/20 border border-[#4B7BE5]/40 text-[#86A9FF] flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#F2F4F8]">
                System Blueprint &amp; Backend Architecture
              </h2>
              <div className="text-xs text-[#A6B0C0]">
                RBAC Schema · REST API Endpoints · SSE Stream · Policy Engine
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyToClipboard(currentContent)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#F2F4F8] bg-[#171A20] hover:bg-[#262B35] border border-[#2B303C] rounded-lg transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#2FB68D]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#A6B0C0]" />
                  <span>Copy</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-[#A6B0C0] hover:text-[#F2F4F8] p-1.5 rounded-lg bg-[#171A20] border border-[#2B303C] cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-6 pt-3 border-b border-[#2B303C] flex gap-4 overflow-x-auto bg-[#171A20]">
          {[
            { id: 'POSTGRES' as const, label: 'PostgreSQL DDL', icon: Database },
            { id: 'PRISMA' as const, label: 'Prisma Models', icon: FileCode },
            { id: 'API' as const, label: 'REST & SSE Routes', icon: Server },
            { id: 'CRON' as const, label: 'Policy Engine', icon: Layers },
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[#4B7BE5] text-[#F2F4F8]'
                    : 'border-transparent text-[#6F7889] hover:text-[#A6B0C0]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-auto p-6 bg-[#101216] font-mono text-xs text-[#A6B0C0]">
          <pre className="whitespace-pre leading-relaxed">{currentContent}</pre>
        </div>
      </div>
    </div>
  );
};
