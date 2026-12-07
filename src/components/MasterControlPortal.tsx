import React, { useState, useMemo, useEffect } from 'react';
import { useGate } from '../context/GateContext';
import { PassType, SystemSettings, User, UserRole } from '../types';
import { formatDate, formatTime24 } from '../utils/qrGenerator';
import { GatePassPreviewModal, GatePassPreviewInfo } from './GatePassPreviewModal';
import {
  Crown,
  BarChart3,
  Database,
  Users,
  Sliders,
  FileText,
  Download,
  RefreshCw,
  Search,
  UserPlus,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  KeyRound,
  Trash2,
  Eye,
  Lock,
  Unlock,
  Bus,
  Activity,
  DollarSign,
  Clock,
  Mail,
} from 'lucide-react';

type MasterTab = 'overview' | 'explorer' | 'users' | 'policies' | 'audit';
type ExplorerDataset = 'passes' | 'logs' | 'defaulters' | 'shuttle' | 'notifications';

export const MasterControlPortal: React.FC = () => {
  const {
    currentUser,
    allUsers,
    sameDayPasses,
    multiDayPasses,
    visitorPasses,
    gateLogs,
    defaulters,
    notifications,
    shuttleTrips,
    shuttleRegistrations,
    systemSettings,
    auditLogs,
    analytics,
    refreshAnalytics,
    createMasterUser,
    updateMasterUser,
    deleteMasterUser,
    updateSystemSettings,
    exportMasterData,
    approvePass,
    rejectPass,
    waiveFine,
    payFine,
  } = useGate();

  const [activeTab, setActiveTab] = useState<MasterTab>('overview');
  const [previewPass, setPreviewPass] = useState<GatePassPreviewInfo | null>(null);
  const [hoveredHourIndex, setHoveredHourIndex] = useState<number | null>(null);

  // Explorer state
  const [explorerDataset, setExplorerDataset] = useState<ExplorerDataset>('passes');
  const [explorerSearch, setExplorerSearch] = useState('');
  const [passTypeFilter, setPassTypeFilter] = useState<'ALL' | PassType>('ALL');
  const [passStatusFilter, setPassStatusFilter] = useState<string>('ALL');

  // Users RBAC state
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [resetSecretUserId, setResetSecretUserId] = useState<string | null>(null);
  const [resetSecretValue, setResetSecretValue] = useState('');
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    phone: '+91 ',
    role: 'STUDENT' as UserRole,
    studentId: '',
    department: 'Computer Science',
    hostelBlock: 'Block A',
    roomNumber: 'A-101',
    parentName: '',
    parentPhone: '',
    initialSecret: '',
  });
  const [isCreatingUser, setIsCreatingUser] = useState(false);

  // Policy Rules draft state
  const [policyDraft, setPolicyDraft] = useState<SystemSettings>(systemSettings);
  const [isSavingPolicy, setIsSavingPolicy] = useState(false);

  useEffect(() => {
    setPolicyDraft(systemSettings);
  }, [systemSettings]);

  // Audit filter
  const [auditFilter, setAuditFilter] = useState<string>('ALL');
  const [auditSearch, setAuditSearch] = useState('');

  // Unified passes list for All-Data Explorer
  const unifiedPasses = useMemo(() => {
    const items = [
      ...sameDayPasses.map(p => ({
        id: p.id,
        passType: 'SAME_DAY' as PassType,
        passCode: p.passCode,
        subjectName: p.studentName,
        subjectMeta: `${p.studentCode} · ${p.department}`,
        detail: `${p.validDate} (${p.expectedExitTime} - ${p.expectedReturnTime})`,
        reason: p.reason,
        status: p.status,
        createdAt: p.createdAt,
        raw: p,
      })),
      ...multiDayPasses.map(p => ({
        id: p.id,
        passType: 'MULTI_DAY' as PassType,
        passCode: p.passCode,
        subjectName: p.studentName,
        subjectMeta: `${p.studentCode} · ${p.department}`,
        detail: `${formatDate(p.departureDate)} -> ${formatDate(p.returnDate)} · ${p.destinationAddress}`,
        reason: p.reason,
        status: p.status,
        createdAt: p.createdAt,
        raw: p,
      })),
      ...visitorPasses.map(p => ({
        id: p.id,
        passType: 'VISITOR' as PassType,
        passCode: p.passCode,
        subjectName: p.visitorName,
        subjectMeta: `${p.relationship} · Host: ${p.hostStudentName}`,
        detail: `${formatDate(p.arrivalScheduled)} · ${p.idProofType}`,
        reason: p.purpose,
        status: p.status,
        createdAt: p.createdAt,
        raw: p,
      })),
    ];

    return items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [sameDayPasses, multiDayPasses, visitorPasses]);

  const filteredPasses = useMemo(() => {
    const q = explorerSearch.toLowerCase().trim();
    return unifiedPasses.filter(item => {
      if (passTypeFilter !== 'ALL' && item.passType !== passTypeFilter) return false;
      if (passStatusFilter !== 'ALL' && item.status !== passStatusFilter) return false;
      if (!q) return true;
      return (
        item.passCode.toLowerCase().includes(q) ||
        item.subjectName.toLowerCase().includes(q) ||
        item.subjectMeta.toLowerCase().includes(q) ||
        item.reason.toLowerCase().includes(q)
      );
    });
  }, [unifiedPasses, passTypeFilter, passStatusFilter, explorerSearch]);

  const filteredLogs = useMemo(() => {
    const q = explorerSearch.toLowerCase().trim();
    if (!q) return gateLogs;
    return gateLogs.filter(
      l =>
        l.passCode.toLowerCase().includes(q) ||
        l.subjectName.toLowerCase().includes(q) ||
        l.guardName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        (l.notes || '').toLowerCase().includes(q)
    );
  }, [gateLogs, explorerSearch]);

  const filteredDefaulters = useMemo(() => {
    const q = explorerSearch.toLowerCase().trim();
    if (!q) return defaulters;
    return defaulters.filter(
      d =>
        d.studentName.toLowerCase().includes(q) ||
        d.studentCode.toLowerCase().includes(q) ||
        d.passCode.toLowerCase().includes(q) ||
        d.status.toLowerCase().includes(q)
    );
  }, [defaulters, explorerSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.toLowerCase().trim();
    return allUsers.filter(u => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.studentId || '').toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q)
      );
    });
  }, [allUsers, roleFilter, userSearch]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.toLowerCase().trim();
    return auditLogs.filter(a => {
      if (auditFilter !== 'ALL' && a.targetType !== auditFilter) return false;
      if (!q) return true;
      return (
        a.actorName.toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.targetId.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditFilter, auditSearch]);

  const handleCreateUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingUser(true);
    const res = await createMasterUser(newUserForm);
    setIsCreatingUser(false);
    if (res.ok) {
      setShowCreateUser(false);
      setNewUserForm({
        name: '',
        email: '',
        phone: '+91 ',
        role: 'STUDENT',
        studentId: '',
        department: 'Computer Science',
        hostelBlock: 'Block A',
        roomNumber: 'A-101',
        parentName: '',
        parentPhone: '',
        initialSecret: '',
      });
    }
  };

  const handleSavePolicies = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPolicy(true);
    await updateSystemSettings(policyDraft);
    setIsSavingPolicy(false);
  };

  const handleResetSecretSubmit = async (userId: string) => {
    if (resetSecretValue.trim().length < 4) return;
    const res = await updateMasterUser(userId, { resetSecret: resetSecretValue.trim() });
    if (res.ok) {
      setResetSecretUserId(null);
      setResetSecretValue('');
    }
  };

  const roleBadgeClass = (role: UserRole) => {
    switch (role) {
      case 'MASTER':
        return 'bg-[#4B7BE5]/20 text-[#86A9FF] border-[#4B7BE5]/40';
      case 'WARDEN':
        return 'bg-[#E9B44C]/15 text-[#F4CA73] border-[#E9B44C]/35';
      case 'GUARD':
        return 'bg-[#2FB68D]/15 text-[#66D8B4] border-[#2FB68D]/35';
      case 'DRIVER':
        return 'bg-[#FF6F61]/15 text-[#FF978D] border-[#FF6F61]/35';
      default:
        return 'bg-[#222731] text-[#A6B0C0] border-[#323846]';
    }
  };

  const statusBadgeClass = (status: string) => {
    if (status === 'APPROVED' || status === 'RETURNED' || status === 'PAID' || status === 'BOARDED') {
      return 'bg-[#2FB68D]/15 text-[#66D8B4] border-[#2FB68D]/35';
    }
    if (status === 'OUT' || status === 'IN_CAMPUS' || status === 'OPEN' || status === 'IN_TRANSIT') {
      return 'bg-[#4B7BE5]/20 text-[#86A9FF] border-[#4B7BE5]/40';
    }
    if (status === 'PENDING_APPROVAL' || status === 'WAIVED_BY_ADMIN' || status === 'REGISTERED') {
      return 'bg-[#E9B44C]/15 text-[#F4CA73] border-[#E9B44C]/35';
    }
    return 'bg-[#E2525C]/15 text-[#FF8A92] border-[#E2525C]/35';
  };

  // Fallback KPI numbers if analytics request is still loading
  const ov = analytics?.overview || {
    totalUsers: allUsers.length,
    activeUsers: allUsers.filter(u => u.isActive !== false).length,
    suspendedUsers: allUsers.filter(u => u.isActive === false).length,
    totalPasses: unifiedPasses.length,
    currentlyOutCount:
      sameDayPasses.filter(p => p.status === 'OUT').length +
      multiDayPasses.filter(p => p.status === 'OUT').length,
    visitorsInCampusCount: visitorPasses.filter(p => p.status === 'IN_CAMPUS').length,
    pendingApprovalsCount:
      sameDayPasses.filter(p => p.status === 'PENDING_APPROVAL').length +
      multiDayPasses.filter(p => p.status === 'PENDING_APPROVAL').length +
      visitorPasses.filter(p => p.status === 'PENDING_APPROVAL').length,
    curfewComplianceRate: 100,
    totalFinesAssessed: defaulters.reduce((s, d) => s + d.fineAmount, 0),
    finesCollected: defaulters.filter(d => d.status === 'PAID').reduce((s, d) => s + d.fineAmount, 0),
    finesPending: defaulters.filter(d => d.status === 'UNPAID').reduce((s, d) => s + d.fineAmount, 0),
    finesWaived: defaulters
      .filter(d => d.status === 'WAIVED_BY_ADMIN')
      .reduce((s, d) => s + d.fineAmount, 0),
    totalGateMovements: gateLogs.length,
    shuttleDemandFulfillmentRate: 100,
  };

  const hourlyData = analytics?.hourlyGateActivity || [];
  const maxHourlyVal = Math.max(
    4,
    ...hourlyData.flatMap(h => [h.exits, h.entries, h.violations])
  );

  return (
    <div className="space-y-6">
      {/* Executive Masthead */}
      <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#4B7BE5]/15 border border-[#4B7BE5]/35 text-[#86A9FF] flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold text-[#F2F4F8] tracking-tight">
                Master Access Control &amp; Telemetry
              </h1>
              {systemSettings.maintenanceReadOnlyMode && (
                <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider rounded bg-[#E2525C]/20 text-[#FF8A92] border border-[#E2525C]/40">
                  Read-Only Maintenance Active
                </span>
              )}
            </div>
            <p className="text-xs text-[#A6B0C0] mt-1">
              Root oversight by <strong className="text-[#F2F4F8]">{currentUser?.name}</strong> · Live RBAC directory, policy engine, audit ledger, and analytics across all campus portals.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshAnalytics()}
            className="px-3 py-1.5 rounded-lg bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] text-xs font-medium text-[#F2F4F8] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#4B7BE5]" />
            <span>Refresh Telemetry</span>
          </button>
          <button
            type="button"
            onClick={() => void exportMasterData('json', 'all')}
            className="px-3 py-1.5 rounded-lg bg-[#4B7BE5] hover:bg-[#3B6BD5] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON Snapshot</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#171A20] border border-[#2B303C] rounded-xl">
        {[
          { id: 'overview' as MasterTab, label: 'Overview & Analytics', icon: BarChart3 },
          { id: 'explorer' as MasterTab, label: 'All-Data Explorer', icon: Database },
          { id: 'users' as MasterTab, label: `Users & RBAC (${allUsers.length})`, icon: Users },
          { id: 'policies' as MasterTab, label: 'System Policy Rules', icon: Sliders },
          { id: 'audit' as MasterTab, label: `Audit Trail & Exports (${auditLogs.length})`, icon: FileText },
        ].map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#4B7BE5] text-white'
                  : 'text-[#A6B0C0] hover:text-[#F2F4F8] hover:bg-[#1F232B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* =====================================================================
          TAB 1: OVERVIEW & ANALYTICS
         ===================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* 6 KPI Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
            <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-4">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#A6B0C0] font-semibold">
                <span>Campus Accounts</span>
                <Users className="w-3.5 h-3.5 text-[#4B7BE5]" />
              </div>
              <div className="text-2xl font-mono font-bold text-[#F2F4F8] mt-2 tabular-nums">
                {ov.totalUsers}
              </div>
              <div className="text-[11px] text-[#6F7889] mt-1 font-mono tabular-nums">
                {ov.activeUsers} active · {ov.suspendedUsers} suspended
              </div>
            </div>

            <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-4">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#A6B0C0] font-semibold">
                <span>Total Passes</span>
                <FileText className="w-3.5 h-3.5 text-[#4B7BE5]" />
              </div>
              <div className="text-2xl font-mono font-bold text-[#F2F4F8] mt-2 tabular-nums">
                {ov.totalPasses}
              </div>
              <div className="text-[11px] text-[#E9B44C] mt-1 font-mono tabular-nums">
                {ov.pendingApprovalsCount} awaiting clearance
              </div>
            </div>

            <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-4">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#A6B0C0] font-semibold">
                <span>Live Mobility</span>
                <Activity className="w-3.5 h-3.5 text-[#FF6F61]" />
              </div>
              <div className="text-2xl font-mono font-bold text-[#F2F4F8] mt-2 tabular-nums">
                {ov.currentlyOutCount} <span className="text-xs text-[#A6B0C0] font-normal">OUT</span>
              </div>
              <div className="text-[11px] text-[#6F7889] mt-1 font-mono tabular-nums">
                {ov.visitorsInCampusCount} visitors inside campus
              </div>
            </div>

            <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-4">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#A6B0C0] font-semibold">
                <span>Curfew Compliance</span>
                <Clock className="w-3.5 h-3.5 text-[#2FB68D]" />
              </div>
              <div className="text-2xl font-mono font-bold text-[#2FB68D] mt-2 tabular-nums">
                {ov.curfewComplianceRate}%
              </div>
              <div className="text-[11px] text-[#6F7889] mt-1 font-mono tabular-nums">
                {ov.totalGateMovements} verified gate scans
              </div>
            </div>

            <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-4">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#A6B0C0] font-semibold">
                <span>Penalty Ledger</span>
                <DollarSign className="w-3.5 h-3.5 text-[#E9B44C]" />
              </div>
              <div className="text-2xl font-mono font-bold text-[#F2F4F8] mt-2 tabular-nums">
                ${ov.totalFinesAssessed}
              </div>
              <div className="text-[11px] text-[#6F7889] mt-1 font-mono tabular-nums">
                ${ov.finesCollected} paid · ${ov.finesPending} due
              </div>
            </div>

            <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-4">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#A6B0C0] font-semibold">
                <span>Shuttle Match</span>
                <Bus className="w-3.5 h-3.5 text-[#4B7BE5]" />
              </div>
              <div className="text-2xl font-mono font-bold text-[#F2F4F8] mt-2 tabular-nums">
                {ov.shuttleDemandFulfillmentRate}%
              </div>
              <div className="text-[11px] text-[#6F7889] mt-1 font-mono tabular-nums">
                Curfew cutoff {systemSettings.curfewTime}
              </div>
            </div>
          </div>

          {/* Analytics Visual Row 1: SVG Gate Activity Chart + Pass Mix */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* SVG Hourly Gate Activity */}
            <div className="lg:col-span-7 bg-[#171A20] border border-[#2B303C] rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm font-bold text-[#F2F4F8]">
                    Gate Movement &amp; Curfew Violation Windows
                  </h2>
                  <p className="text-xs text-[#A6B0C0]">
                    4-hour movement distribution across physical campus gates
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#A6B0C0]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#4B7BE5]" /> Exits
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#2FB68D]" /> Entries
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#E2525C]" /> Late
                  </span>
                </div>
              </div>

              <div className="relative bg-[#1F232B] border border-[#2B303C] rounded-lg p-4">
                <svg viewBox="0 0 540 210" className="w-full h-52 overflow-visible" role="img" aria-label="Hourly gate traffic bar chart">
                  {[0, 0.25, 0.5, 0.75, 1].map((step, i) => {
                    const y = 170 - step * 140;
                    const labelVal = Math.round(maxHourlyVal * step);
                    return (
                      <g key={i}>
                        <line x1="36" x2="524" y1={y} y2={y} stroke="#2B303C" strokeDasharray="3 3" />
                        <text x="28" y={y + 4} textAnchor="end" fill="#6F7889" fontSize="10" fontFamily="JetBrains Mono">
                          {labelVal}
                        </text>
                      </g>
                    );
                  })}

                  {hourlyData.map((bucket, idx) => {
                    const groupWidth = 92;
                    const baseX = 56 + idx * groupWidth;
                    const exitH = (bucket.exits / maxHourlyVal) * 140;
                    const entryH = (bucket.entries / maxHourlyVal) * 140;
                    const violH = (bucket.violations / maxHourlyVal) * 140;
                    const isHovered = hoveredHourIndex === idx;

                    return (
                      <g
                        key={bucket.hourLabel}
                        onMouseEnter={() => setHoveredHourIndex(idx)}
                        onMouseLeave={() => setHoveredHourIndex(null)}
                        className="cursor-pointer"
                      >
                        {isHovered && (
                          <rect
                            x={baseX - 8}
                            y={20}
                            width={74}
                            height={152}
                            rx={6}
                            fill="#262B35"
                            opacity={0.7}
                          />
                        )}
                        <rect
                          x={baseX}
                          y={170 - exitH}
                          width={16}
                          height={Math.max(2, exitH)}
                          rx={3}
                          fill="#4B7BE5"
                        />
                        <rect
                          x={baseX + 20}
                          y={170 - entryH}
                          width={16}
                          height={Math.max(2, entryH)}
                          rx={3}
                          fill="#2FB68D"
                        />
                        <rect
                          x={baseX + 40}
                          y={170 - violH}
                          width={16}
                          height={Math.max(2, violH)}
                          rx={3}
                          fill="#E2525C"
                        />
                        <text
                          x={baseX + 28}
                          y={192}
                          textAnchor="middle"
                          fill={isHovered ? '#F2F4F8' : '#A6B0C0'}
                          fontSize="11"
                          fontFamily="JetBrains Mono"
                        >
                          {bucket.hourLabel}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {hoveredHourIndex !== null && hourlyData[hoveredHourIndex] && (
                  <div className="mt-2 px-3 py-1.5 bg-[#171A20] border border-[#2B303C] rounded-md text-xs font-mono text-[#F2F4F8] flex items-center justify-between">
                    <span>Window {hourlyData[hoveredHourIndex].hourLabel}</span>
                    <span className="text-[#A6B0C0]">
                      Exits: <strong className="text-[#86A9FF]">{hourlyData[hoveredHourIndex].exits}</strong> · Entries:{' '}
                      <strong className="text-[#66D8B4]">{hourlyData[hoveredHourIndex].entries}</strong> · Violations:{' '}
                      <strong className="text-[#FF8A92]">{hourlyData[hoveredHourIndex].violations}</strong>
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Pass Breakdown & Penalty Distribution */}
            <div className="lg:col-span-5 bg-[#171A20] border border-[#2B303C] rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-[#F2F4F8]">
                  Pass Volume by Category
                </h2>
                <p className="text-xs text-[#A6B0C0] mb-4">
                  Active OUT vs completed return cycles per pass workflow
                </p>

                <div className="space-y-3.5">
                  {(analytics?.passesByType || []).map(row => {
                    const total = Math.max(1, ov.totalPasses);
                    const pct = Math.round((row.count / total) * 100);
                    return (
                      <div key={row.type} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#F2F4F8]">{row.type} Passes</span>
                          <span className="font-mono text-[#A6B0C0] tabular-nums">
                            {row.count} total ({row.outCount} active · {row.returnedCount} closed)
                          </span>
                        </div>
                        <div className="h-2.5 bg-[#1F232B] rounded-full overflow-hidden border border-[#2B303C]">
                          <div
                            className="h-full bg-[#4B7BE5] rounded-full transition-all"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Strikes Risk Distribution */}
              <div className="pt-4 border-t border-[#2B303C]">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#A6B0C0] mb-3">
                  Three-Strike Curfew Standing
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {(analytics?.strikesDistribution || []).map(tier => (
                    <div
                      key={tier.label}
                      className="bg-[#1F232B] border border-[#2B303C] rounded-lg px-3 py-2 flex items-center justify-between"
                    >
                      <span className="text-[11px] text-[#A6B0C0]">{tier.label}</span>
                      <span className="text-sm font-mono font-bold text-[#F2F4F8] tabular-nums">
                        {tier.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Analytics Visual Row 2: Department Mobility + Shuttle Stop Demand */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Department Breakdown Table */}
            <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-5">
              <h2 className="text-sm font-bold text-[#F2F4F8]">Department Mobility &amp; Risk Matrix</h2>
              <p className="text-xs text-[#A6B0C0] mb-4">
                Aggregated pass volume, active outside counts, and curfew strikes by department
              </p>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#1F232B] text-[#A6B0C0] uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 rounded-l-lg">Department</th>
                      <th className="py-2.5 px-3 text-right">Students</th>
                      <th className="py-2.5 px-3 text-right">Passes</th>
                      <th className="py-2.5 px-3 text-right">Active Out</th>
                      <th className="py-2.5 px-3 text-right rounded-r-lg">Strikes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2B303C]">
                    {(analytics?.departmentBreakdown || []).map(dept => (
                      <tr key={dept.department} className="hover:bg-[#1F232B]/60">
                        <td className="py-2.5 px-3 font-medium text-[#F2F4F8]">{dept.department}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-[#A6B0C0] tabular-nums">
                          {dept.students}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[#F2F4F8] tabular-nums">
                          {dept.totalPasses}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[#86A9FF] tabular-nums">
                          {dept.activeOut}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          <span
                            className={
                              dept.strikes > 0 ? 'text-[#FF8A92] font-bold' : 'text-[#66D8B4]'
                            }
                          >
                            {dept.strikes}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Shuttle Stop Demand Utilization */}
            <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-5">
              <h2 className="text-sm font-bold text-[#F2F4F8]">
                Active Shuttle Stop Demand vs Boarded
              </h2>
              <p className="text-xs text-[#A6B0C0] mb-4">
                Real-time pickup registration matching per stop to prevent unnecessary delays or skipped stops
              </p>

              <div className="space-y-3">
                {(analytics?.shuttleStopDemand || []).length === 0 ? (
                  <div className="text-xs text-[#6F7889] py-8 text-center bg-[#1F232B] rounded-lg border border-[#2B303C]">
                    No active shuttle manifest recorded yet.
                  </div>
                ) : (
                  (analytics?.shuttleStopDemand || []).map(stop => {
                    const boardedPct =
                      stop.registered > 0 ? Math.round((stop.boarded / stop.registered) * 100) : 0;
                    return (
                      <div
                        key={stop.stopCode}
                        className="bg-[#1F232B] border border-[#2B303C] rounded-lg p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-xs font-bold text-[#F2F4F8]">
                              {stop.stopCode} · {stop.stopName}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded border ${statusBadgeClass(
                              stop.status
                            )}`}
                          >
                            {stop.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono text-[#A6B0C0] tabular-nums">
                          <span>Registered: {stop.registered}</span>
                          <span className="text-[#66D8B4]">Boarded: {stop.boarded}</span>
                          <span className="text-[#F4CA73]">Waiting: {stop.waiting}</span>
                        </div>
                        <div className="h-2 bg-[#171A20] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#2FB68D] rounded-full transition-all"
                            style={{ width: `${boardedPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: ALL-DATA EXPLORER
         ===================================================================== */}
      {activeTab === 'explorer' && (
        <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-5 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'passes' as ExplorerDataset, label: `All Passes (${unifiedPasses.length})` },
                { id: 'logs' as ExplorerDataset, label: `Gate Logs (${gateLogs.length})` },
                { id: 'defaulters' as ExplorerDataset, label: `Defaulters (${defaulters.length})` },
                { id: 'shuttle' as ExplorerDataset, label: `Shuttle (${shuttleRegistrations.length} riders)` },
                { id: 'notifications' as ExplorerDataset, label: `SMS/Email (${notifications.length})` },
              ].map(ds => (
                <button
                  key={ds.id}
                  type="button"
                  onClick={() => setExplorerDataset(ds.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    explorerDataset === ds.id
                      ? 'bg-[#4B7BE5] text-white'
                      : 'bg-[#1F232B] text-[#A6B0C0] hover:text-[#F2F4F8] border border-[#2B303C]'
                  }`}
                >
                  {ds.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={explorerSearch}
                  onChange={e => setExplorerSearch(e.target.value)}
                  placeholder="Filter by code, name, reason..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                />
              </div>

              {(explorerDataset === 'passes' ||
                explorerDataset === 'logs' ||
                explorerDataset === 'defaulters') && (
                <button
                  type="button"
                  onClick={() =>
                    void exportMasterData(
                      'csv',
                      explorerDataset === 'passes'
                        ? 'all'
                        : explorerDataset === 'logs'
                        ? 'logs'
                        : 'defaulters'
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] text-xs font-semibold text-[#F2F4F8] flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#2FB68D]" />
                  <span>CSV</span>
                </button>
              )}
            </div>
          </div>

          {explorerDataset === 'passes' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2 items-center">
                <select
                  value={passTypeFilter}
                  onChange={e => setPassTypeFilter(e.target.value as 'ALL' | PassType)}
                  className="px-2.5 py-1.5 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none"
                >
                  <option value="ALL" className="bg-[#171A20] text-[#F2F4F8]">All Pass Types</option>
                  <option value="SAME_DAY" className="bg-[#171A20] text-[#F2F4F8]">Same-Day</option>
                  <option value="MULTI_DAY" className="bg-[#171A20] text-[#F2F4F8]">Multi-Day</option>
                  <option value="VISITOR" className="bg-[#171A20] text-[#F2F4F8]">Visitor</option>
                </select>
                <select
                  value={passStatusFilter}
                  onChange={e => setPassStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none"
                >
                  <option value="ALL" className="bg-[#171A20] text-[#F2F4F8]">All Statuses</option>
                  <option value="PENDING_APPROVAL" className="bg-[#171A20] text-[#F2F4F8]">PENDING_APPROVAL</option>
                  <option value="APPROVED" className="bg-[#171A20] text-[#F2F4F8]">APPROVED</option>
                  <option value="OUT" className="bg-[#171A20] text-[#F2F4F8]">OUT</option>
                  <option value="IN_CAMPUS" className="bg-[#171A20] text-[#F2F4F8]">IN_CAMPUS</option>
                  <option value="RETURNED" className="bg-[#171A20] text-[#F2F4F8]">RETURNED</option>
                  <option value="LATE_RETURN" className="bg-[#171A20] text-[#F2F4F8]">LATE_RETURN</option>
                  <option value="REJECTED" className="bg-[#171A20] text-[#F2F4F8]">REJECTED</option>
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#1F232B] text-[#A6B0C0] uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 rounded-l-lg">OTP / Type</th>
                      <th className="py-2.5 px-3">Subject</th>
                      <th className="py-2.5 px-3">Schedule &amp; Reason</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right rounded-r-lg">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2B303C]">
                    {filteredPasses.map(item => (
                      <tr key={item.id} className="hover:bg-[#1F232B]/60">
                        <td className="py-3 px-3">
                          <div className="font-mono font-bold text-[#F2F4F8] tabular-nums">
                            #{item.passCode}
                          </div>
                          <div className="text-[10px] font-mono text-[#6F7889]">{item.passType}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#F2F4F8]">{item.subjectName}</div>
                          <div className="text-[11px] text-[#A6B0C0]">{item.subjectMeta}</div>
                        </td>
                        <td className="py-3 px-3 max-w-xs">
                          <div className="text-[#F2F4F8] truncate">{item.detail}</div>
                          <div className="text-[11px] text-[#6F7889] truncate">{item.reason}</div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded border ${statusBadgeClass(
                              item.status
                            )}`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewPass({ passType: item.passType, pass: item.raw })}
                              className="px-2 py-1 rounded bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] text-[#A6B0C0] hover:text-[#F2F4F8] flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Inspect</span>
                            </button>
                            {item.status === 'PENDING_APPROVAL' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    approvePass(item.id, item.passType, 'Approved by Master Control')
                                  }
                                  className="px-2 py-1 rounded bg-[#2FB68D]/20 hover:bg-[#2FB68D]/30 border border-[#2FB68D]/40 text-[#66D8B4] cursor-pointer"
                                  title="Approve"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    rejectPass(item.id, item.passType, 'Declined by Master Control')
                                  }
                                  className="px-2 py-1 rounded bg-[#E2525C]/20 hover:bg-[#E2525C]/30 border border-[#E2525C]/40 text-[#FF8A92] cursor-pointer"
                                  title="Reject"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {explorerDataset === 'logs' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#1F232B] text-[#A6B0C0] uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 rounded-l-lg">Time</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">Subject &amp; OTP</th>
                    <th className="py-2.5 px-3">Guard / Gate</th>
                    <th className="py-2.5 px-3 rounded-r-lg">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2B303C]">
                  {filteredLogs.map(log => (
                    <tr key={log.id} className="hover:bg-[#1F232B]/60">
                      <td className="py-2.5 px-3 font-mono text-[#A6B0C0] whitespace-nowrap">
                        {formatDate(log.timestamp)} · {formatTime24(log.timestamp)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                            log.isCurfewViolation
                              ? 'bg-[#E2525C]/15 text-[#FF8A92] border-[#E2525C]/35'
                              : statusBadgeClass(
                                  log.action.includes('ENTRY') ? 'RETURNED' : 'OUT'
                                )
                          }`}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#F2F4F8]">{log.subjectName}</div>
                        <div className="font-mono text-[10px] text-[#6F7889]">
                          #{log.passCode} · {log.subjectIdentifier}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[#A6B0C0]">
                        {log.guardName} · {log.gateName}
                      </td>
                      <td className="py-2.5 px-3 text-[#A6B0C0]">{log.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {explorerDataset === 'defaulters' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#1F232B] text-[#A6B0C0] uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 rounded-l-lg">Student</th>
                    <th className="py-2.5 px-3">Pass / Delay</th>
                    <th className="py-2.5 px-3">Strike</th>
                    <th className="py-2.5 px-3">Fine</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right rounded-r-lg">Override</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2B303C]">
                  {filteredDefaulters.map(def => (
                    <tr key={def.id} className="hover:bg-[#1F232B]/60">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#F2F4F8]">{def.studentName}</div>
                        <div className="text-[11px] font-mono text-[#6F7889]">
                          {def.studentCode} · {def.hostelRoom}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-mono text-[#F2F4F8]">#{def.passCode}</div>
                        <div className="text-[11px] text-[#FF8A92]">{def.delayMinutes} mins late</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#E9B44C]">
                        Strike {def.strikeCount}/{systemSettings.maxStrikes}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#F2F4F8]">
                        ${def.fineAmount}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded border ${statusBadgeClass(
                            def.status
                          )}`}
                        >
                          {def.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {def.status === 'UNPAID' ? (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => payFine(def.id)}
                              className="px-2.5 py-1 rounded bg-[#2FB68D]/20 hover:bg-[#2FB68D]/30 border border-[#2FB68D]/40 text-[#66D8B4] text-[11px] font-semibold cursor-pointer"
                            >
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              onClick={() => waiveFine(def.id, 'Waived by Master Access Control')}
                              className="px-2.5 py-1 rounded bg-[#E9B44C]/20 hover:bg-[#E9B44C]/30 border border-[#E9B44C]/40 text-[#F4CA73] text-[11px] font-semibold cursor-pointer"
                            >
                              Waive
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#6F7889]">Settled</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {explorerDataset === 'shuttle' && (
            <div className="space-y-4">
              {shuttleTrips.map(trip => {
                const tripRegs = shuttleRegistrations.filter(r => r.tripId === trip.id);
                return (
                  <div
                    key={trip.id}
                    className="bg-[#1F232B] border border-[#2B303C] rounded-xl p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#F2F4F8]">
                          {trip.routeName} · <span className="font-mono text-[#86A9FF]">{trip.busNumber}</span>
                        </div>
                        <div className="text-xs text-[#A6B0C0]">
                          Driver: {trip.driverName} · Window: {trip.departureWindow} · {tripRegs.length} registrations
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded border ${statusBadgeClass(
                          trip.status
                        )}`}
                      >
                        {trip.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {trip.stops.map(s => {
                        const count = tripRegs.filter(
                          r => r.stopId === s.id && r.status !== 'CANCELLED'
                        ).length;
                        const boarded = tripRegs.filter(
                          r => r.stopId === s.id && r.status === 'BOARDED'
                        ).length;
                        return (
                          <div
                            key={s.id}
                            className="bg-[#171A20] border border-[#2B303C] rounded-lg p-3 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-[#F2F4F8]">{s.code}</span>
                              <span className="font-mono text-[10px] text-[#A6B0C0]">{s.scheduledTime}</span>
                            </div>
                            <div className="text-[#A6B0C0] truncate mt-0.5">{s.name}</div>
                            <div className="mt-2 font-mono text-[11px] text-[#66D8B4]">
                              {boarded}/{count} boarded · {s.status}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {explorerDataset === 'notifications' && (
            <div className="space-y-2">
              {notifications.map(n => (
                <div
                  key={n.id}
                  className="bg-[#1F232B] border border-[#2B303C] rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded font-mono text-[10px] bg-[#4B7BE5]/20 text-[#86A9FF] border border-[#4B7BE5]/30">
                        {n.channel}
                      </span>
                      <span className="font-semibold text-[#F2F4F8]">{n.title}</span>
                    </div>
                    <p className="text-[#A6B0C0]">{n.message}</p>
                    <div className="text-[11px] font-mono text-[#6F7889]">
                      To: {n.recipientName} ({n.recipientContact})
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-[#6F7889] shrink-0">
                    {formatDate(n.timestamp)} · {formatTime24(n.timestamp)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 3: USERS & RBAC MATRIX
         ===================================================================== */}
      {activeTab === 'users' && (
        <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-5 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(['ALL', 'STUDENT', 'WARDEN', 'GUARD', 'DRIVER', 'MASTER'] as const).map(role => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setRoleFilter(role)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    roleFilter === role
                      ? 'bg-[#4B7BE5] text-white'
                      : 'bg-[#1F232B] text-[#A6B0C0] hover:text-[#F2F4F8] border border-[#2B303C]'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={e => setUserSearch(e.target.value)}
                  placeholder="Search roster..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowCreateUser(!showCreateUser)}
                className="px-3 py-1.5 rounded-lg bg-[#4B7BE5] hover:bg-[#3B6BD5] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{showCreateUser ? 'Close Form' : 'Provision Account'}</span>
              </button>
            </div>
          </div>

          {showCreateUser && (
            <form
              onSubmit={handleCreateUserSubmit}
              className="bg-[#1F232B] border border-[#2B303C] rounded-xl p-4 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#F2F4F8]">
                  Provision New Institutional Account
                </h3>
                <span className="text-[11px] text-[#6F7889]">Hashed securely server-side</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] text-[#A6B0C0] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={newUserForm.name}
                    onChange={e => setNewUserForm({ ...newUserForm, name: e.target.value })}
                    placeholder="e.g., Priya Nair"
                    className="w-full px-3 py-1.5 text-xs rounded-lg bg-[#171A20] border border-[#2B303C] text-[#F2F4F8]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A6B0C0] mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={newUserForm.email}
                    onChange={e => setNewUserForm({ ...newUserForm, email: e.target.value })}
                    placeholder="user@campus.edu"
                    className="w-full px-3 py-1.5 text-xs rounded-lg bg-[#171A20] border border-[#2B303C] text-[#F2F4F8]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A6B0C0] mb-1">Phone</label>
                  <input
                    type="tel"
                    required
                    value={newUserForm.phone}
                    onChange={e => setNewUserForm({ ...newUserForm, phone: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-lg bg-[#171A20] border border-[#2B303C] text-[#F2F4F8] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#A6B0C0] mb-1">Access Role</label>
                  <select
                    value={newUserForm.role}
                    onChange={e => setNewUserForm({ ...newUserForm, role: e.target.value as UserRole })}
                    className="w-full px-3 py-1.5 text-xs rounded-lg bg-[#171A20] border border-[#2B303C] text-[#F2F4F8]"
                  >
                    <option value="STUDENT" className="bg-[#171A20] text-[#F2F4F8]">STUDENT</option>
                    <option value="WARDEN" className="bg-[#171A20] text-[#F2F4F8]">WARDEN</option>
                    <option value="GUARD" className="bg-[#171A20] text-[#F2F4F8]">GUARD</option>
                    <option value="DRIVER" className="bg-[#171A20] text-[#F2F4F8]">DRIVER</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[#A6B0C0] mb-1">Department / Unit</label>
                  <input
                    type="text"
                    value={newUserForm.department}
                    onChange={e => setNewUserForm({ ...newUserForm, department: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-lg bg-[#171A20] border border-[#2B303C] text-[#F2F4F8]"
                  />
                </div>

                {newUserForm.role === 'STUDENT' && (
                  <>
                    <div>
                      <label className="block text-[11px] text-[#A6B0C0] mb-1">Roll Number</label>
                      <input
                        type="text"
                        value={newUserForm.studentId}
                        onChange={e => setNewUserForm({ ...newUserForm, studentId: e.target.value })}
                        placeholder="CS2024-019"
                        className="w-full px-3 py-1.5 text-xs rounded-lg bg-[#171A20] border border-[#2B303C] text-[#F2F4F8] font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#A6B0C0] mb-1">Hostel Block / Room</label>
                      <input
                        type="text"
                        value={`${newUserForm.hostelBlock} ${newUserForm.roomNumber}`}
                        onChange={e => {
                          const parts = e.target.value.split(' ');
                          setNewUserForm({
                            ...newUserForm,
                            hostelBlock: parts[0] || 'Block',
                            roomNumber: parts.slice(1).join(' ') || '101',
                          });
                        }}
                        className="w-full px-3 py-1.5 text-xs rounded-lg bg-[#171A20] border border-[#2B303C] text-[#F2F4F8]"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-[11px] text-[#A6B0C0] mb-1">
                    Initial Password / PIN
                  </label>
                  <input
                    type="password"
                    value={newUserForm.initialSecret}
                    onChange={e => setNewUserForm({ ...newUserForm, initialSecret: e.target.value })}
                    placeholder="Optional custom PIN"
                    className="w-full px-3 py-1.5 text-xs rounded-lg bg-[#171A20] border border-[#2B303C] text-[#F2F4F8] font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={isCreatingUser}
                  className="px-4 py-1.5 rounded-lg bg-[#2FB68D] hover:bg-[#259E79] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isCreatingUser ? 'Provisioning...' : 'Create Institutional Account'}
                </button>
              </div>
            </form>
          )}

          {/* Users Roster Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#1F232B] text-[#A6B0C0] uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-2.5 px-3 rounded-l-lg">Identity</th>
                  <th className="py-2.5 px-3">Role Assignment</th>
                  <th className="py-2.5 px-3">Unit / Strikes</th>
                  <th className="py-2.5 px-3">Access State</th>
                  <th className="py-2.5 px-3 text-right rounded-r-lg">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B303C]">
                {filteredUsers.map((user: User) => {
                  const isSelf = user.id === currentUser?.id;
                  const active = user.isActive !== false;
                  return (
                    <tr key={user.id} className="hover:bg-[#1F232B]/60">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#F2F4F8] flex items-center gap-2">
                          <span>{user.name}</span>
                          {isSelf && (
                            <span className="text-[10px] font-mono text-[#86A9FF]">(You)</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#A6B0C0] flex items-center gap-2 mt-0.5">
                          <Mail className="w-3 h-3 text-[#6F7889]" />
                          <span>{user.email}</span>
                          <span className="font-mono text-[#6F7889]">· {user.phone}</span>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        {user.role === 'MASTER' ? (
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded border ${roleBadgeClass(
                              user.role
                            )}`}
                          >
                            MASTER
                          </span>
                        ) : (
                          <select
                            value={user.role}
                            onChange={e =>
                              void updateMasterUser(user.id, { role: e.target.value as UserRole })
                            }
                            className="px-2 py-1 text-[11px] font-mono rounded bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8]"
                          >
                            <option value="STUDENT" className="bg-[#171A20] text-[#F2F4F8]">STUDENT</option>
                            <option value="WARDEN" className="bg-[#171A20] text-[#F2F4F8]">WARDEN</option>
                            <option value="GUARD" className="bg-[#171A20] text-[#F2F4F8]">GUARD</option>
                            <option value="DRIVER" className="bg-[#171A20] text-[#F2F4F8]">DRIVER</option>
                          </select>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <div className="text-[#F2F4F8]">{user.department || 'Campus Unit'}</div>
                        {user.role === 'STUDENT' && (
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] font-mono">
                            <span className="text-[#6F7889]">{user.studentId}</span>
                            <span
                              className={
                                (user.strikesCount || 0) >= systemSettings.maxStrikes
                                  ? 'text-[#FF8A92] font-bold'
                                  : (user.strikesCount || 0) > 0
                                  ? 'text-[#E9B44C]'
                                  : 'text-[#66D8B4]'
                              }
                            >
                              Strikes: {user.strikesCount || 0}/{systemSettings.maxStrikes}
                            </span>
                            {(user.strikesCount || 0) > 0 && (
                              <button
                                type="button"
                                onClick={() => void updateMasterUser(user.id, { strikesCount: 0 })}
                                className="text-[10px] text-[#86A9FF] hover:underline cursor-pointer"
                              >
                                Reset
                              </button>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                            active
                              ? 'bg-[#2FB68D]/15 text-[#66D8B4] border-[#2FB68D]/35'
                              : 'bg-[#E2525C]/15 text-[#FF8A92] border-[#E2525C]/35'
                          }`}
                        >
                          {active ? 'ACTIVE' : 'SUSPENDED'}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {resetSecretUserId === user.id ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="password"
                                value={resetSecretValue}
                                onChange={e => setResetSecretValue(e.target.value)}
                                placeholder="New PIN/Pass"
                                className="w-24 px-2 py-1 text-[11px] rounded bg-[#1F232B] border border-[#4B7BE5] text-[#F2F4F8] font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => void handleResetSecretSubmit(user.id)}
                                className="px-2 py-1 rounded bg-[#4B7BE5] text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetSecretUserId(null);
                                  setResetSecretValue('');
                                }}
                                className="px-2 py-1 rounded bg-[#1F232B] text-[#A6B0C0] text-[11px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setResetSecretUserId(user.id);
                                setResetSecretValue('');
                              }}
                              className="px-2 py-1 rounded bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] text-[#A6B0C0] hover:text-[#F2F4F8] flex items-center gap-1 cursor-pointer"
                              title="Reset Password / PIN"
                            >
                              <KeyRound className="w-3 h-3" />
                              <span>Key</span>
                            </button>
                          )}

                          {!isSelf && user.role !== 'MASTER' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void updateMasterUser(user.id, { isActive: !active })
                                }
                                className={`px-2 py-1 rounded border text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                                  active
                                    ? 'bg-[#E9B44C]/15 hover:bg-[#E9B44C]/25 border-[#E9B44C]/35 text-[#F4CA73]'
                                    : 'bg-[#2FB68D]/15 hover:bg-[#2FB68D]/25 border-[#2FB68D]/35 text-[#66D8B4]'
                                }`}
                              >
                                {active ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                                <span>{active ? 'Suspend' : 'Restore'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => void deleteMasterUser(user.id)}
                                className="p-1.5 rounded bg-[#E2525C]/15 hover:bg-[#E2525C]/25 border border-[#E2525C]/35 text-[#FF8A92] cursor-pointer"
                                title="Remove account"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 4: SYSTEM POLICY RULES
         ===================================================================== */}
      {activeTab === 'policies' && (
        <form
          onSubmit={handleSavePolicies}
          className="grid grid-cols-1 lg:grid-cols-2 gap-5"
        >
          {/* Curfew & Penalty Thresholds */}
          <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#F2F4F8]">Curfew &amp; Penalty Policy</h2>
              <p className="text-xs text-[#A6B0C0]">
                Enforced dynamically across Student pass forms, Guard scanners, and server gate actions
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                  Daily Curfew Cutoff (24h HH:mm)
                </label>
                <input
                  type="time"
                  value={policyDraft.curfewTime}
                  onChange={e => setPolicyDraft({ ...policyDraft, curfewTime: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                  Earliest Campus Exit (HH:mm)
                </label>
                <input
                  type="time"
                  value={policyDraft.earliestExitTime}
                  onChange={e =>
                    setPolicyDraft({ ...policyDraft, earliestExitTime: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                  Fixed Late Return Fine ($ USD)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={policyDraft.lateFineAmount}
                  onChange={e =>
                    setPolicyDraft({
                      ...policyDraft,
                      lateFineAmount: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                  Disciplinary Max Strikes
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={policyDraft.maxStrikes}
                  onChange={e =>
                    setPolicyDraft({
                      ...policyDraft,
                      maxStrikes: Math.max(1, Number(e.target.value) || 3),
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] font-mono"
                />
              </div>
            </div>
          </div>

          {/* Workflow & Security Governance Toggles */}
          <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#F2F4F8]">Workflow &amp; Master Lock Toggles</h2>
              <p className="text-xs text-[#A6B0C0]">
                Instant campus-wide permission controls synced via SSE stream
              </p>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  key: 'autoApproveSameDay' as const,
                  title: 'Auto-Approve Same-Day Out Passes',
                  desc: 'When off, all same-day requests pause in the Warden review queue.',
                },
                {
                  key: 'requireParentOtpForMultiDay' as const,
                  title: 'Mandate Parent OTP for Multi-Day Leave',
                  desc: 'Requires guardian 6-digit SMS code verification before departure.',
                },
                {
                  key: 'allowGuardManualOverride' as const,
                  title: 'Allow Gate Guard Manual Remarks Override',
                  desc: 'Permits security officers to record gate notes during edge check-ins.',
                },
                {
                  key: 'allowDriverWalkOnBoarding' as const,
                  title: 'Allow Shuttle Walk-On Boarding by Pass OTP',
                  desc: 'Permits drivers to board students via 6-digit pass code even without prior reservation.',
                },
                {
                  key: 'maintenanceReadOnlyMode' as const,
                  title: 'Master Lock: Maintenance Read-Only Mode',
                  desc: 'Blocks all non-Master mutations across Student, Warden, Guard, and Driver terminals.',
                  danger: true,
                },
              ].map(item => {
                const checked = Boolean(policyDraft[item.key]);
                return (
                  <label
                    key={item.key}
                    className={`flex items-start justify-between gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      item.danger && checked
                        ? 'bg-[#E2525C]/10 border-[#E2525C]/40'
                        : 'bg-[#1F232B] border-[#2B303C] hover:border-[#394050]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#F2F4F8] flex items-center gap-1.5">
                        {item.danger && <ShieldAlert className="w-3.5 h-3.5 text-[#E2525C]" />}
                        <span>{item.title}</span>
                      </div>
                      <div className="text-[11px] text-[#A6B0C0] mt-0.5">{item.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={e =>
                        setPolicyDraft({ ...policyDraft, [item.key]: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 accent-[#4B7BE5] rounded cursor-pointer"
                    />
                  </label>
                );
              })}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSavingPolicy}
                className="px-5 py-2 rounded-lg bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSavingPolicy ? 'Enforcing Policies...' : 'Save & Enforce Policy Rules'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* =====================================================================
          TAB 5: AUDIT TRAIL & EXPORTS
         ===================================================================== */}
      {activeTab === 'audit' && (
        <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-5 space-y-5">
          {/* Export Action Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#2B303C]">
            <div>
              <h2 className="text-sm font-bold text-[#F2F4F8]">Institutional Exports &amp; Audit Ledger</h2>
              <p className="text-xs text-[#A6B0C0]">
                Download sanitized JSON database snapshots or CSV reports with formula-injection protection
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void exportMasterData('json', 'all')}
                className="px-3 py-1.5 rounded-lg bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Full JSON Snapshot</span>
              </button>
              {(
                [
                  ['all', 'Passes CSV'],
                  ['users', 'Roster CSV'],
                  ['logs', 'Gate Logs CSV'],
                  ['defaulters', 'Defaulters CSV'],
                  ['audit', 'Audit CSV'],
                ] as const
              ).map(([dataset, label]) => (
                <button
                  key={dataset}
                  type="button"
                  onClick={() => void exportMasterData('csv', dataset)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] text-[#F2F4F8] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3 h-3 text-[#2FB68D]" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Audit Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {['ALL', 'AUTH', 'USER', 'PASS', 'DEFAULTER', 'SHUTTLE', 'SETTINGS'].map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setAuditFilter(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold cursor-pointer ${
                    auditFilter === cat
                      ? 'bg-[#4B7BE5] text-white'
                      : 'bg-[#1F232B] text-[#A6B0C0] border border-[#2B303C]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={e => setAuditSearch(e.target.value)}
                placeholder="Search audit events..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889]"
              />
            </div>
          </div>

          {/* Audit Feed */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#1F232B] text-[#A6B0C0] uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-2.5 px-3 rounded-l-lg">Timestamp</th>
                  <th className="py-2.5 px-3">Actor</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3 rounded-r-lg">Audit Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B303C]">
                {filteredAuditLogs.map(entry => (
                  <tr key={entry.id} className="hover:bg-[#1F232B]/60">
                    <td className="py-2.5 px-3 font-mono text-[#A6B0C0] whitespace-nowrap">
                      {formatDate(entry.timestamp)} · {formatTime24(entry.timestamp)}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[#F2F4F8]">{entry.actorName}</div>
                      <div className="text-[10px] font-mono text-[#6F7889]">{entry.actorRole}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-[#1F232B] border border-[#2B303C] text-[#86A9FF]">
                        {entry.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[#A6B0C0]">{entry.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Gate Pass Preview Modal */}
      <GatePassPreviewModal passInfo={previewPass} onClose={() => setPreviewPass(null)} />
    </div>
  );
};
