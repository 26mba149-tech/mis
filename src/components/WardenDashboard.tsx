import React, { useState } from 'react';
import { useGate } from '../context/GateContext';
import { formatTime24, formatDate } from '../utils/qrGenerator';
import visitorIdFallbackImg from '../assets/images/visitor_govt_id_card_1796488518902.jpg';
import {
  Clock,
  AlertTriangle,
  CheckCircle,
  Search,
  Sparkles,
  Check,
  Eye,
  MessageSquareText,
  Bus,
  MapPin,
} from 'lucide-react';
import { MultiDayPass, VisitorPass, DefaulterRecord, PassType, SameDayPass } from '../types';
import { CountdownBadge } from './CountdownBadge';
import { GatePassPreviewModal } from './GatePassPreviewModal';

const formatCurfewLabel = (hhmm: string) => {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = mStr || '00';
  if (Number.isNaN(h)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
};

export const WardenDashboard: React.FC = () => {
  const {
    multiDayPasses,
    visitorPasses,
    sameDayPasses,
    gateLogs,
    defaulters,
    systemSettings,
    approvePass,
    rejectPass,
    runAiAssessment,
    waiveFine,
    shuttleTrips,
    shuttleRegistrations,
  } = useGate();

  const [activeTab, setActiveTab] = useState<'PENDING' | 'ACTIVE_PASSES' | 'DEFAULTERS' | 'LOGS' | 'SHUTTLE'>('PENDING');
  const [pendingType, setPendingType] = useState<'MULTI_DAY' | 'VISITOR'>('MULTI_DAY');

  const [searchQuery, setSearchQuery] = useState('');
  const [loadingAiId, setLoadingAiId] = useState<string | null>(null);
  const [deptRemarks, setDeptRemarks] = useState<Record<string, string>>({});

  const [waiverTarget, setWaiverTarget] = useState<DefaulterRecord | null>(null);
  const [waiverReason, setWaiverReason] = useState('Medical emergency / verified transit delay');

  const [previewIdUrl, setPreviewIdUrl] = useState<string | null>(null);
  const [previewPass, setPreviewPass] = useState<{
    passType: PassType;
    pass: SameDayPass | MultiDayPass | VisitorPass;
  } | null>(null);

  const curfewLabel = formatCurfewLabel(systemSettings.curfewTime);
  const maxStrikes = systemSettings.maxStrikes || 3;

  const pendingLeaves = multiDayPasses.filter(p => p.status === 'PENDING_APPROVAL');
  const pendingVisitors = visitorPasses.filter(p => p.status === 'PENDING_APPROVAL');

  const activeSameDayOut = sameDayPasses.filter(p => p.status === 'OUT').length;
  const activeMultiDayOut = multiDayPasses.filter(p => p.status === 'OUT').length;
  const totalStudentsOut = activeSameDayOut + activeMultiDayOut;

  const unpaidFinesCount = defaulters.filter(d => d.status === 'UNPAID').length;

  const activeShuttleTrip =
    shuttleTrips.find(t => t.status === 'OPEN' || t.status === 'IN_TRANSIT') || shuttleTrips[0];
  const activeTripRegistrations = activeShuttleTrip
    ? shuttleRegistrations.filter(
        r => r.tripId === activeShuttleTrip.id && r.status !== 'CANCELLED'
      )
    : [];

  const resolveIdProofSrc = (url?: string) => {
    if (!url || url.includes('unsplash.com')) return visitorIdFallbackImg;
    return url;
  };

  const handleAiAssess = async (passId: string, type: 'MULTI_DAY' | 'VISITOR') => {
    setLoadingAiId(passId);
    try {
      await runAiAssessment(passId, type);
    } finally {
      setLoadingAiId(null);
    }
  };

  const findPassByLog = (passId: string, passType: PassType, passCode: string) => {
    if (passType === 'SAME_DAY') {
      return sameDayPasses.find(p => p.id === passId || p.passCode === passCode) || null;
    }
    if (passType === 'MULTI_DAY') {
      return multiDayPasses.find(p => p.id === passId || p.passCode === passCode) || null;
    }
    return visitorPasses.find(p => p.id === passId || p.passCode === passCode) || null;
  };

  const handleWaiveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!waiverTarget) return;
    waiveFine(waiverTarget.id, waiverReason);
    setWaiverTarget(null);
  };

  return (
    <div className="space-y-6">
      {/* Executive KPI Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#171A20] p-5 rounded-xl border border-[#2B303C]">
          <div className="text-[11px] font-semibold text-[#A6B0C0] uppercase tracking-wider">
            Pending Approvals
          </div>
          <div className="text-2xl font-bold font-mono text-[#F2F4F8] mt-1.5 tabular-nums">
            {pendingLeaves.length + pendingVisitors.length}
          </div>
          <div className="text-[11px] text-[#6F7889] mt-1">
            {pendingLeaves.length} leaves · {pendingVisitors.length} visitors
          </div>
        </div>

        <div className="bg-[#171A20] p-5 rounded-xl border border-[#2B303C]">
          <div className="text-[11px] font-semibold text-[#A6B0C0] uppercase tracking-wider">
            Students Currently OUT
          </div>
          <div className="text-2xl font-bold font-mono text-[#86A9FF] mt-1.5 tabular-nums">
            {totalStudentsOut}
          </div>
          <div className="text-[11px] text-[#6F7889] mt-1">
            {activeSameDayOut} same-day · {activeMultiDayOut} multi-day
          </div>
        </div>

        <div className="bg-[#171A20] p-5 rounded-xl border border-[#2B303C]">
          <div className="text-[11px] font-semibold text-[#A6B0C0] uppercase tracking-wider">
            Curfew Defaulters
          </div>
          <div className="text-2xl font-bold font-mono text-[#FF8A92] mt-1.5 tabular-nums">
            {unpaidFinesCount}
          </div>
          <div className="text-[11px] text-[#6F7889] mt-1">
            Late returns past {curfewLabel} curfew
          </div>
        </div>

        <div className="bg-[#171A20] p-5 rounded-xl border border-[#2B303C]">
          <div className="text-[11px] font-semibold text-[#A6B0C0] uppercase tracking-wider">
            Total Gate Passages
          </div>
          <div className="text-2xl font-bold font-mono text-[#7CE5C3] mt-1.5 tabular-nums">
            {gateLogs.length}
          </div>
          <div className="text-[11px] text-[#6F7889] mt-1">
            Recorded by gate security personnel
          </div>
        </div>
      </div>

      {/* Main Admin Navigation Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#2B303C] pb-4">
        <div className="flex items-center gap-1 p-1 bg-[#171A20] border border-[#2B303C] rounded-xl overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('PENDING')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'PENDING'
                ? 'bg-[#4B7BE5] text-white'
                : 'text-[#A6B0C0] hover:text-[#F2F4F8] hover:bg-[#1F232B]'
            }`}
          >
            Pending Requests ({pendingLeaves.length + pendingVisitors.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ACTIVE_PASSES')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'ACTIVE_PASSES'
                ? 'bg-[#4B7BE5] text-white'
                : 'text-[#A6B0C0] hover:text-[#F2F4F8] hover:bg-[#1F232B]'
            }`}
          >
            Active &amp; Reviewed ({sameDayPasses.length + multiDayPasses.length + visitorPasses.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('DEFAULTERS')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'DEFAULTERS'
                ? 'bg-[#4B7BE5] text-white'
                : 'text-[#A6B0C0] hover:text-[#F2F4F8] hover:bg-[#1F232B]'
            }`}
          >
            Defaulter &amp; {maxStrikes}-Strikes Hub ({defaulters.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('LOGS')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'LOGS'
                ? 'bg-[#4B7BE5] text-white'
                : 'text-[#A6B0C0] hover:text-[#F2F4F8] hover:bg-[#1F232B]'
            }`}
          >
            Master Gate Logs ({gateLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('SHUTTLE')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'SHUTTLE'
                ? 'bg-[#4B7BE5] text-white'
                : 'text-[#A6B0C0] hover:text-[#F2F4F8] hover:bg-[#1F232B]'
            }`}
          >
            <Bus className="w-3.5 h-3.5" />
            <span>Shuttle Demand ({activeTripRegistrations.length})</span>
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by student, ID or pass code..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="pl-9 pr-4 py-2 text-xs rounded-lg bg-[#171A20] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5] w-full lg:w-64"
          />
        </div>
      </div>

      {/* TAB 1: PENDING APPROVALS */}
      {activeTab === 'PENDING' && (
        <div className="space-y-5">
          <div className="flex items-center gap-4 border-b border-[#2B303C]">
            <button
              type="button"
              onClick={() => setPendingType('MULTI_DAY')}
              className={`text-xs font-semibold pb-2.5 border-b-2 transition-colors cursor-pointer ${
                pendingType === 'MULTI_DAY'
                  ? 'border-[#4B7BE5] text-[#F2F4F8]'
                  : 'border-transparent text-[#6F7889] hover:text-[#A6B0C0]'
              }`}
            >
              Multi-Day Leaves ({pendingLeaves.length})
            </button>
            <button
              type="button"
              onClick={() => setPendingType('VISITOR')}
              className={`text-xs font-semibold pb-2.5 border-b-2 transition-colors cursor-pointer ${
                pendingType === 'VISITOR'
                  ? 'border-[#4B7BE5] text-[#F2F4F8]'
                  : 'border-transparent text-[#6F7889] hover:text-[#A6B0C0]'
              }`}
            >
              Visitor Entry Requests ({pendingVisitors.length})
            </button>
          </div>

          {/* MULTI-DAY LEAVES LIST */}
          {pendingType === 'MULTI_DAY' && (
            <div className="space-y-4">
              {pendingLeaves.length === 0 ? (
                <div className="py-12 text-center bg-[#171A20] border border-dashed border-[#2B303C] rounded-xl">
                  <CheckCircle className="w-8 h-8 text-[#2FB68D] mx-auto mb-2" />
                  <div className="text-xs font-semibold text-[#F2F4F8]">Inbox is Clear</div>
                  <div className="text-[11px] text-[#A6B0C0] mt-0.5">
                    No pending multi-day leave passes awaiting review.
                  </div>
                </div>
              ) : (
                pendingLeaves.map(pass => (
                  <div
                    key={pass.id}
                    className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#2B303C]">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-[#F2F4F8]">
                            {pass.studentName}
                          </h3>
                          <span className="text-xs font-mono font-medium text-[#A6B0C0] bg-[#1F232B] border border-[#2B303C] px-2 py-0.5 rounded">
                            {pass.studentCode}
                          </span>
                          <span className="text-xs text-[#A6B0C0]">
                            {pass.department} · {pass.hostelRoom}
                          </span>
                        </div>
                        <div className="text-xs text-[#A6B0C0] mt-1">
                          Pass Code: <span className="font-mono font-bold text-[#F2F4F8]">#{pass.passCode}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {pass.parentVerified ? (
                          <div className="px-2.5 py-1 bg-[#2FB68D]/15 text-[#7CE5C3] text-xs font-medium rounded-md border border-[#2FB68D]/35 flex items-center gap-1.5">
                            <Check className="w-3.5 h-3.5" />
                            <span>Parent Consent Verified ({pass.parentPhone})</span>
                          </div>
                        ) : (
                          <div className="px-2.5 py-1 bg-[#E9B44C]/15 text-[#F5D084] text-xs font-medium rounded-md border border-[#E9B44C]/35 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Parent OTP Awaiting Confirmation ({pass.parentPhone})</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-4 text-xs">
                      <div className="space-y-2 bg-[#1F232B] p-3.5 rounded-lg border border-[#2B303C]">
                        <div>
                          <span className="text-[#6F7889]">Destination Address:</span>
                          <div className="font-semibold text-[#F2F4F8] mt-0.5">{pass.destinationAddress}</div>
                        </div>
                        <div>
                          <span className="text-[#6F7889]">Stated Reason:</span>
                          <div className="text-[#D4DCEB] mt-0.5">{pass.reason}</div>
                        </div>
                      </div>

                      <div className="space-y-2 bg-[#1F232B] p-3.5 rounded-lg border border-[#2B303C]">
                        <div className="flex justify-between">
                          <span className="text-[#6F7889]">Departure:</span>
                          <span className="font-mono font-semibold text-[#F2F4F8]">{formatDate(pass.departureDate)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#6F7889]">Expected Return:</span>
                          <span className="font-mono font-semibold text-[#F2F4F8]">{formatDate(pass.returnDate)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#6F7889]">Registered Guardian:</span>
                          <span className="font-medium text-[#F2F4F8]">{pass.parentName} ({pass.parentPhone})</span>
                        </div>
                      </div>
                    </div>

                    {/* AI Assessment Box */}
                    {pass.aiRiskAnalysis ? (
                      <div className="my-3 p-3.5 bg-[#4B7BE5]/10 border border-[#4B7BE5]/30 rounded-lg text-xs space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#F2F4F8] flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-[#86A9FF]" />
                            Security Risk Evaluation: {pass.aiRiskAnalysis.riskScore} RISK
                          </span>
                          <span className="font-medium text-[#86A9FF]">
                            Recommended Action: {pass.aiRiskAnalysis.recommendation}
                          </span>
                        </div>
                        <p className="text-[#D4DCEB] leading-relaxed">{pass.aiRiskAnalysis.summary}</p>
                      </div>
                    ) : (
                      <div className="mb-3">
                        <button
                          type="button"
                          onClick={() => handleAiAssess(pass.id, 'MULTI_DAY')}
                          disabled={loadingAiId === pass.id}
                          className="px-3 py-1.5 bg-[#4B7BE5]/15 hover:bg-[#4B7BE5]/25 text-[#86A9FF] text-xs font-semibold rounded-lg border border-[#4B7BE5]/35 flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {loadingAiId === pass.id ? 'Analyzing Risk...' : 'Run Security Risk Assessment'}
                        </button>
                      </div>
                    )}

                    {/* Department Remarks Input */}
                    <div className="mt-3 pt-3 border-t border-[#2B303C]">
                      <label
                        htmlFor={`dept-remarks-${pass.id}`}
                        className="text-[11px] font-semibold text-[#A6B0C0] mb-1.5 flex items-center gap-1.5"
                      >
                        <MessageSquareText className="w-3.5 h-3.5 text-[#86A9FF]" />
                        Department Review Remarks (Optional for Approval, Recommended for Rejection)
                      </label>
                      <input
                        id={`dept-remarks-${pass.id}`}
                        type="text"
                        value={deptRemarks[pass.id] || ''}
                        onChange={e =>
                          setDeptRemarks(prev => ({ ...prev, [pass.id]: e.target.value }))
                        }
                        placeholder="e.g., Guardian confirmed over call; ensure return before scheduled slot."
                        className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                      />
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
                      <button
                        type="button"
                        onClick={() => setPreviewPass({ passType: 'MULTI_DAY', pass })}
                        className="px-3 py-2 text-xs font-semibold text-[#F2F4F8] bg-[#1F232B] hover:bg-[#262B35] rounded-lg border border-[#2B303C] transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#86A9FF]" />
                        <span>Preview Gate Pass</span>
                      </button>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => rejectPass(pass.id, 'MULTI_DAY', deptRemarks[pass.id])}
                          className="px-4 py-2 text-xs font-semibold text-[#FF8A92] bg-[#E2525C]/15 hover:bg-[#E2525C]/25 rounded-lg border border-[#E2525C]/35 transition-colors cursor-pointer"
                        >
                          Reject Leave
                        </button>
                        <button
                          type="button"
                          onClick={() => approvePass(pass.id, 'MULTI_DAY', deptRemarks[pass.id])}
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#2FB68D] hover:bg-[#259F7A] rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          Approve &amp; Issue Gate Pass
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* VISITOR REQUESTS LIST */}
          {pendingType === 'VISITOR' && (
            <div className="space-y-4">
              {pendingVisitors.length === 0 ? (
                <div className="py-12 text-center bg-[#171A20] border border-dashed border-[#2B303C] rounded-xl">
                  <CheckCircle className="w-8 h-8 text-[#2FB68D] mx-auto mb-2" />
                  <div className="text-xs font-semibold text-[#F2F4F8]">No Visitor Requests</div>
                  <div className="text-[11px] text-[#A6B0C0] mt-0.5">
                    No pending family or guest entry passes awaiting review.
                  </div>
                </div>
              ) : (
                pendingVisitors.map(pass => {
                  const idSrc = resolveIdProofSrc(pass.idProofUrl);
                  return (
                    <div
                      key={pass.id}
                      className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#2B303C]">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-[#F2F4F8]">
                              {pass.visitorName}
                            </h3>
                            <span className="text-xs font-medium text-[#A6B0C0] bg-[#1F232B] border border-[#2B303C] px-2 py-0.5 rounded">
                              {pass.relationship}
                            </span>
                            <span className="text-xs text-[#A6B0C0]">
                              Host: {pass.hostStudentName} ({pass.hostStudentCode} · {pass.hostRoom})
                            </span>
                          </div>
                          <div className="text-xs text-[#A6B0C0] mt-1">
                            Pass Key: <span className="font-mono font-bold text-[#F2F4F8]">#{pass.passCode}</span>
                          </div>
                        </div>

                        <div className="text-xs text-[#A6B0C0]">
                          Phone: <span className="font-mono font-medium text-[#F2F4F8]">{pass.visitorPhone}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 my-4 text-xs">
                        <div className="md:col-span-8 space-y-2 bg-[#1F232B] p-3.5 rounded-lg border border-[#2B303C]">
                          <div>
                            <span className="text-[#6F7889]">Purpose of Visit:</span>
                            <div className="font-semibold text-[#F2F4F8] mt-0.5">{pass.purpose}</div>
                          </div>
                          <div>
                            <span className="text-[#6F7889]">Permanent Address:</span>
                            <div className="text-[#D4DCEB] mt-0.5">{pass.address}</div>
                          </div>
                          <div className="flex justify-between pt-1">
                            <span className="text-[#6F7889]">Scheduled Arrival:</span>
                            <span className="font-mono font-semibold text-[#F2F4F8]">{formatDate(pass.arrivalScheduled)}</span>
                          </div>
                        </div>

                        {/* Government ID Preview Tile */}
                        <div className="md:col-span-4 bg-[#1F232B] p-3.5 rounded-lg border border-[#2B303C] flex flex-col justify-between">
                          <div>
                            <div className="font-semibold text-[#F2F4F8] text-[11px] mb-1.5">
                              {pass.idProofType}
                            </div>
                            <img
                              src={idSrc}
                              alt="Govt ID Proof"
                              referrerPolicy="no-referrer"
                              className="w-full h-20 object-cover rounded cursor-pointer border border-[#2B303C] hover:opacity-90 transition-opacity"
                              onClick={() => setPreviewIdUrl(idSrc)}
                              onError={e => {
                                e.currentTarget.src = visitorIdFallbackImg;
                              }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setPreviewIdUrl(idSrc)}
                            className="mt-2 text-[11px] text-[#86A9FF] hover:text-[#B4CAFF] underline text-center cursor-pointer"
                          >
                            Enlarge ID Proof Document
                          </button>
                        </div>
                      </div>

                      {/* AI Assessment Box */}
                      {pass.aiRiskAnalysis ? (
                        <div className="my-3 p-3.5 bg-[#4B7BE5]/10 border border-[#4B7BE5]/30 rounded-lg text-xs space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#F2F4F8] flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5 text-[#86A9FF]" />
                              Security Risk Evaluation: {pass.aiRiskAnalysis.riskScore} RISK
                            </span>
                            <span className="font-medium text-[#86A9FF]">
                              Recommended Action: {pass.aiRiskAnalysis.recommendation}
                            </span>
                          </div>
                          <p className="text-[#D4DCEB] leading-relaxed">{pass.aiRiskAnalysis.summary}</p>
                        </div>
                      ) : (
                        <div className="mb-3">
                          <button
                            type="button"
                            onClick={() => handleAiAssess(pass.id, 'VISITOR')}
                            disabled={loadingAiId === pass.id}
                            className="px-3 py-1.5 bg-[#4B7BE5]/15 hover:bg-[#4B7BE5]/25 text-[#86A9FF] text-xs font-semibold rounded-lg border border-[#4B7BE5]/35 flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            {loadingAiId === pass.id ? 'Analyzing Risk...' : 'Run Security Risk Assessment'}
                          </button>
                        </div>
                      )}

                      {/* Department Remarks Input */}
                      <div className="mt-3 pt-3 border-t border-[#2B303C]">
                        <label
                          htmlFor={`dept-remarks-${pass.id}`}
                          className="text-[11px] font-semibold text-[#A6B0C0] mb-1.5 flex items-center gap-1.5"
                        >
                          <MessageSquareText className="w-3.5 h-3.5 text-[#86A9FF]" />
                          Department Security Remarks
                        </label>
                        <input
                          id={`dept-remarks-${pass.id}`}
                          type="text"
                          value={deptRemarks[pass.id] || ''}
                          onChange={e =>
                            setDeptRemarks(prev => ({ ...prev, [pass.id]: e.target.value }))
                          }
                          placeholder="e.g., ID verified; visitor permitted until 7:00 PM at Academic Block."
                          className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
                        <button
                          type="button"
                          onClick={() => setPreviewPass({ passType: 'VISITOR', pass })}
                          className="px-3 py-2 text-xs font-semibold text-[#F2F4F8] bg-[#1F232B] hover:bg-[#262B35] rounded-lg border border-[#2B303C] transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#86A9FF]" />
                          <span>Preview Gate Pass</span>
                        </button>

                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => rejectPass(pass.id, 'VISITOR', deptRemarks[pass.id])}
                            className="px-4 py-2 text-xs font-semibold text-[#FF8A92] bg-[#E2525C]/15 hover:bg-[#E2525C]/25 rounded-lg border border-[#E2525C]/35 transition-colors cursor-pointer"
                          >
                            Reject Visitor
                          </button>
                          <button
                            type="button"
                            onClick={() => approvePass(pass.id, 'VISITOR', deptRemarks[pass.id])}
                            className="px-4 py-2 text-xs font-semibold text-white bg-[#2FB68D] hover:bg-[#259F7A] rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                            Approve Visitor Pass
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB: ACTIVE & REVIEWED PASSES */}
      {activeTab === 'ACTIVE_PASSES' && (
        <div className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6 space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-[#2B303C]">
            <div>
              <h3 className="text-base font-bold text-[#F2F4F8]">
                Active &amp; Reviewed Gate Passes
              </h3>
              <p className="text-xs text-[#A6B0C0] mt-0.5">
                Monitor live {curfewLabel} curfew countdowns, inspect department remarks, and preview official gate passes.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#2B303C] text-[#6F7889] font-semibold uppercase text-[10px]">
                  <th className="py-3 px-3">Pass Key</th>
                  <th className="py-3 px-3">Subject</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Live Curfew / Return Timer</th>
                  <th className="py-3 px-3">Department Remarks</th>
                  <th className="py-3 px-3 text-right">Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B303C]">
                {[
                  ...sameDayPasses.map(p => ({ passType: 'SAME_DAY' as PassType, pass: p, name: p.studentName, code: p.studentCode })),
                  ...multiDayPasses.map(p => ({ passType: 'MULTI_DAY' as PassType, pass: p, name: p.studentName, code: p.studentCode })),
                  ...visitorPasses.map(p => ({ passType: 'VISITOR' as PassType, pass: p, name: p.visitorName, code: p.hostStudentCode })),
                ]
                  .filter(item => {
                    if (!searchQuery.trim()) return true;
                    const q = searchQuery.toLowerCase();
                    return (
                      item.name.toLowerCase().includes(q) ||
                      item.code.toLowerCase().includes(q) ||
                      item.pass.passCode.includes(q)
                    );
                  })
                  .map(item => (
                    <tr key={item.pass.id} className="hover:bg-[#1F232B]/70 transition-colors">
                      <td className="py-3 px-3 font-mono font-bold text-[#F2F4F8]">
                        #{item.pass.passCode}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#F2F4F8]">{item.name}</div>
                        <div className="font-mono text-[10px] text-[#6F7889]">{item.code}</div>
                      </td>
                      <td className="py-3 px-3 text-[#A6B0C0] font-medium">
                        {item.passType.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded ${
                            item.pass.status === 'APPROVED' || item.pass.status === 'RETURNED'
                              ? 'bg-[#2FB68D]/15 text-[#7CE5C3]'
                              : item.pass.status === 'OUT' || item.pass.status === 'IN_CAMPUS'
                              ? 'bg-[#4B7BE5]/15 text-[#86A9FF]'
                              : item.pass.status === 'LATE_RETURN' || item.pass.status === 'REJECTED'
                              ? 'bg-[#E2525C]/15 text-[#FF8A92]'
                              : 'bg-[#E9B44C]/15 text-[#F5D084]'
                          }`}
                        >
                          {item.pass.status}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <CountdownBadge passType={item.passType} pass={item.pass} variant="inline" />
                      </td>
                      <td className="py-3 px-3 text-[#A6B0C0] max-w-xs truncate">
                        {'approvalNotes' in item.pass && item.pass.approvalNotes
                          ? item.pass.approvalNotes
                          : item.passType === 'SAME_DAY'
                          ? `Auto-approved (${curfewLabel} curfew)`
                          : '—'}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setPreviewPass({ passType: item.passType, pass: item.pass })}
                          className="px-2.5 py-1 text-[11px] font-semibold text-[#F2F4F8] bg-[#1F232B] hover:bg-[#262B35] rounded border border-[#2B303C] inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3 h-3 text-[#86A9FF]" />
                          <span>Preview Pass</span>
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: DEFAULTER & STRIKES DISCIPLINE HUB */}
      {activeTab === 'DEFAULTERS' && (
        <div className="space-y-4">
          <div className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#2B303C] mb-4">
              <div>
                <h3 className="text-base font-bold text-[#F2F4F8]">
                  Late Return Curfew Defaulters &amp; Fines
                </h3>
                <p className="text-xs text-[#A6B0C0] mt-0.5">
                  Automated curfew enforcement: Flat ${systemSettings.lateFineAmount} fine applied per late entry past {curfewLabel}, with {maxStrikes}-strikes warning governance.
                </p>
              </div>
            </div>

            {defaulters.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-[#2B303C] rounded-lg">
                <CheckCircle className="w-8 h-8 text-[#2FB68D] mx-auto mb-2" />
                <div className="text-xs font-semibold text-[#F2F4F8]">Zero Defaulters</div>
                <div className="text-[11px] text-[#A6B0C0] mt-0.5">
                  All students have strictly adhered to the {curfewLabel} curfew.
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#2B303C] text-[#6F7889] font-semibold uppercase text-[10px]">
                      <th className="py-3 px-3">Student</th>
                      <th className="py-3 px-3">Hostel</th>
                      <th className="py-3 px-3">Curfew Breach</th>
                      <th className="py-3 px-3">Delay</th>
                      <th className="py-3 px-3">Fine</th>
                      <th className="py-3 px-3">{maxStrikes}-Strikes Status</th>
                      <th className="py-3 px-3">Fine Status</th>
                      <th className="py-3 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2B303C]">
                    {defaulters.map(record => (
                      <tr key={record.id} className="hover:bg-[#1F232B]/70 transition-colors">
                        <td className="py-3 px-3">
                          <div className="font-bold text-[#F2F4F8]">{record.studentName}</div>
                          <div className="font-mono text-[11px] text-[#6F7889]">{record.studentCode}</div>
                        </td>
                        <td className="py-3 px-3 text-[#A6B0C0]">{record.hostelRoom}</td>
                        <td className="py-3 px-3 font-mono text-[#D4DCEB]">{record.actualReturn}</td>
                        <td className="py-3 px-3 font-mono font-semibold text-[#FF8A92]">
                          +{record.delayMinutes} min
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-[#F2F4F8] tabular-nums">
                          ${record.fineAmount}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            {Array.from({ length: maxStrikes }, (_, i) => i + 1).map(s => (
                              <div
                                key={s}
                                className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-mono font-bold ${
                                  s <= record.strikeCount
                                    ? 'bg-[#E2525C] text-white'
                                    : 'bg-[#1F232B] border border-[#2B303C] text-[#6F7889]'
                                }`}
                              >
                                {s}
                              </div>
                            ))}
                            <span className="text-[11px] text-[#A6B0C0] ml-1">
                              Strike {record.strikeCount} of {maxStrikes}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded ${
                              record.status === 'PAID'
                                ? 'bg-[#2FB68D]/15 text-[#7CE5C3]'
                                : record.status === 'WAIVED_BY_ADMIN'
                                ? 'bg-[#1F232B] text-[#A6B0C0] border border-[#2B303C]'
                                : 'bg-[#E2525C]/15 text-[#FF8A92]'
                            }`}
                          >
                            {record.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          {record.status === 'UNPAID' && (
                            <button
                              type="button"
                              onClick={() => setWaiverTarget(record)}
                              className="px-2.5 py-1 text-[11px] font-medium text-[#F2F4F8] bg-[#1F232B] hover:bg-[#262B35] rounded border border-[#2B303C] transition-colors cursor-pointer"
                            >
                              Waive / Excuse
                            </button>
                          )}
                          {record.status === 'WAIVED_BY_ADMIN' && (
                            <span className="text-[10px] text-[#6F7889] italic">
                              Waived: {record.waiverReason}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: MASTER GATE LOGS */}
      {activeTab === 'LOGS' && (
        <div className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6 space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-[#2B303C]">
            <div>
              <h3 className="text-base font-bold text-[#F2F4F8]">
                Gate Passage Audit Trail
              </h3>
              <p className="text-xs text-[#A6B0C0] mt-0.5">
                Real-time security gate passage stamps with exact guard identity signature.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#2B303C] text-[#6F7889] font-semibold uppercase text-[10px]">
                  <th className="py-3 px-3">Timestamp</th>
                  <th className="py-3 px-3">Pass Code</th>
                  <th className="py-3 px-3">Subject</th>
                  <th className="py-3 px-3">Action</th>
                  <th className="py-3 px-3">Gate &amp; Guard</th>
                  <th className="py-3 px-3">Curfew Compliance</th>
                  <th className="py-3 px-3">Security Notes</th>
                  <th className="py-3 px-3 text-right">Pass</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B303C]">
                {gateLogs.map(log => {
                  const matchedPass = findPassByLog(log.passId, log.passType, log.passCode);
                  return (
                    <tr key={log.id} className="hover:bg-[#1F232B]/70 transition-colors">
                      <td className="py-3 px-3 font-mono text-[#D4DCEB] whitespace-nowrap">
                        {formatTime24(log.timestamp)}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-[#F2F4F8]">
                        #{log.passCode}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#F2F4F8]">{log.subjectName}</div>
                        <div className="font-mono text-[10px] text-[#6F7889]">{log.subjectIdentifier}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded ${
                            log.action === 'EXIT'
                              ? 'bg-[#4B7BE5]/15 text-[#86A9FF]'
                              : log.action === 'ENTRY'
                              ? 'bg-[#2FB68D]/15 text-[#7CE5C3]'
                              : 'bg-[#FF6F61]/15 text-[#FFA69D]'
                          }`}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#A6B0C0]">
                        <div>{log.gateName}</div>
                        <div className="text-[10px] text-[#6F7889]">{log.guardName}</div>
                      </td>
                      <td className="py-3 px-3">
                        {log.isCurfewViolation ? (
                          <span className="font-semibold text-[#FF8A92] flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Curfew Breach
                          </span>
                        ) : (
                          <span className="text-[#7CE5C3]">Compliant</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[#6F7889] max-w-xs truncate">
                        {log.notes || '—'}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {matchedPass ? (
                          <button
                            type="button"
                            onClick={() => setPreviewPass({ passType: log.passType, pass: matchedPass })}
                            className="px-2 py-1 text-[11px] font-semibold text-[#F2F4F8] bg-[#1F232B] hover:bg-[#262B35] rounded border border-[#2B303C] inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3 h-3 text-[#86A9FF]" />
                            <span>Preview</span>
                          </button>
                        ) : (
                          <span className="text-[10px] text-[#6F7889]">Archived</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: SHUTTLE DEMAND OVERSIGHT */}
      {activeTab === 'SHUTTLE' && (
        <div className="space-y-6">
          <div className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#2B303C]">
              <div>
                <h3 className="text-base font-bold text-[#F2F4F8]">
                  Live Campus Shuttle Supply &amp; Demand
                </h3>
                <p className="text-xs text-[#A6B0C0] mt-0.5">
                  Correlates GatePass OUT headcount with student-selected pickup stops so drivers never over-wait or skip stranded riders.
                </p>
              </div>
              {activeShuttleTrip && (
                <div className="text-xs bg-[#1F232B] border border-[#2B303C] rounded-lg px-3.5 py-2">
                  <div className="font-bold text-[#F2F4F8]">{activeShuttleTrip.routeName}</div>
                  <div className="text-[11px] text-[#A6B0C0] font-mono tabular-nums mt-0.5">
                    {activeShuttleTrip.busNumber} · {activeShuttleTrip.driverName} · {activeShuttleTrip.departureWindow}
                  </div>
                </div>
              )}
            </div>

            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg border border-[#2B303C] bg-[#1F232B]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A6B0C0]">
                  GatePass Students Outside
                </div>
                <div className="text-2xl font-bold font-mono text-[#F2F4F8] tabular-nums mt-1">
                  {totalStudentsOut}
                </div>
                <div className="text-[11px] text-[#6F7889] mt-0.5">
                  Eligible for return shuttle notification
                </div>
              </div>
              <div className="p-4 rounded-lg border border-[#2B303C] bg-[#1F232B]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A6B0C0]">
                  Confirmed Stop Check-Ins
                </div>
                <div className="text-2xl font-bold font-mono text-[#86A9FF] tabular-nums mt-1">
                  {activeTripRegistrations.length}
                </div>
                <div className="text-[11px] text-[#6F7889] mt-0.5">
                  Waiting:{' '}
                  {activeTripRegistrations.filter(r => r.status !== 'BOARDED').length}
                </div>
              </div>
              <div className="p-4 rounded-lg border border-[#2B303C] bg-[#1F232B]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A6B0C0]">
                  Boarded on Shuttle
                </div>
                <div className="text-2xl font-bold font-mono text-[#7CE5C3] tabular-nums mt-1">
                  {activeTripRegistrations.filter(r => r.status === 'BOARDED').length}
                </div>
                <div className="text-[11px] text-[#6F7889] mt-0.5">
                  Verified via GatePass OTP/QR
                </div>
              </div>
            </div>

            {/* Stop-by-Stop Demand Table */}
            {!activeShuttleTrip ? (
              <div className="py-12 text-center border border-dashed border-[#2B303C] rounded-lg text-xs text-[#A6B0C0]">
                No shuttle trips currently scheduled.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#2B303C] text-[#6F7889] font-semibold uppercase text-[10px]">
                      <th className="py-3 px-3">Stop</th>
                      <th className="py-3 px-3">Volume Profile</th>
                      <th className="py-3 px-3">Scheduled</th>
                      <th className="py-3 px-3">Registered</th>
                      <th className="py-3 px-3">Waiting (Registered / At Stop)</th>
                      <th className="py-3 px-3">Boarded</th>
                      <th className="py-3 px-3">Driver Guidance</th>
                      <th className="py-3 px-3">Stop Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2B303C]">
                    {activeShuttleTrip.stops.map(stop => {
                      const stopRegs = activeTripRegistrations.filter(r => r.stopId === stop.id);
                      const waitingCount = stopRegs.filter(r => r.status !== 'BOARDED').length;
                      const boardedCount = stopRegs.filter(r => r.status === 'BOARDED').length;
                      const guidance =
                        stopRegs.length === 0
                          ? '0 demand — safe to skip'
                          : waitingCount === 0
                          ? 'All boarded — depart immediately'
                          : `${waitingCount} waiting — do not skip`;

                      return (
                        <tr key={stop.id} className="hover:bg-[#1F232B]/70 transition-colors">
                          <td className="py-3 px-3">
                            <div className="font-bold text-[#F2F4F8] flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-[#86A9FF]" />
                              <span>{stop.code} · {stop.name}</span>
                            </div>
                            <div className="text-[11px] text-[#6F7889] pl-5">{stop.landmark}</div>
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] text-[#A6B0C0]">
                            {stop.stopVolumeType === 'HIGH_VOLUME' ? 'High Volume' : 'Low Volume'}
                          </td>
                          <td className="py-3 px-3 font-mono font-semibold text-[#F2F4F8] tabular-nums">
                            {stop.scheduledTime}
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-[#F2F4F8] tabular-nums">
                            {stopRegs.length}
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-[#F5D084] tabular-nums">
                            {waitingCount}
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-[#7CE5C3] tabular-nums">
                            {boardedCount}
                          </td>
                          <td className="py-3 px-3 text-[#D4DCEB] font-medium">{guidance}</td>
                          <td className="py-3 px-3">
                            <span
                              className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded ${
                                stop.status === 'ARRIVED'
                                  ? 'bg-[#2FB68D]/15 text-[#7CE5C3]'
                                  : stop.status === 'DEPARTED'
                                  ? 'bg-[#1F232B] text-[#6F7889] border border-[#2B303C]'
                                  : stop.status === 'SKIPPED'
                                  ? 'bg-[#E9B44C]/15 text-[#F5D084]'
                                  : 'bg-[#4B7BE5]/15 text-[#86A9FF]'
                              }`}
                            >
                              {stop.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Waive Fine Modal */}
      {waiverTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#171A20] rounded-xl max-w-md w-full p-6 border border-[#2B303C]">
            <div className="flex items-center justify-between pb-3 border-b border-[#2B303C]">
              <h3 className="text-base font-bold text-[#F2F4F8]">
                Waive Curfew Penalty
              </h3>
              <button
                type="button"
                onClick={() => setWaiverTarget(null)}
                className="text-[#A6B0C0] hover:text-[#F2F4F8] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-[#A6B0C0] mt-3">
              Waive ${waiverTarget.fineAmount} late penalty for{' '}
              <strong className="text-[#F2F4F8]">{waiverTarget.studentName}</strong> ({waiverTarget.studentCode}).
            </p>

            <form onSubmit={handleWaiveSubmit} className="space-y-4 mt-4">
              <div>
                <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                  Warden Exemption Justification
                </label>
                <input
                  type="text"
                  value={waiverReason}
                  onChange={e => setWaiverReason(e.target.value)}
                  required
                  placeholder="e.g., Verified transit delay, hospital emergency"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setWaiverTarget(null)}
                  className="flex-1 py-2 text-xs font-semibold text-[#F2F4F8] bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 text-xs font-semibold text-white bg-[#4B7BE5] hover:bg-[#3B6BD5] rounded-lg cursor-pointer"
                >
                  Confirm Fine Waiver
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ID Proof Lightbox Modal */}
      {previewIdUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewIdUrl(null)}
        >
          <div
            className="bg-[#171A20] rounded-xl p-4 max-w-2xl w-full border border-[#2B303C]"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#2B303C]">
              <span className="text-xs font-bold text-[#F2F4F8]">
                Government Identity Proof Document
              </span>
              <button
                type="button"
                onClick={() => setPreviewIdUrl(null)}
                className="text-[#A6B0C0] hover:text-[#F2F4F8] text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <img
              src={previewIdUrl}
              alt="Enlarged ID proof"
              referrerPolicy="no-referrer"
              className="w-full h-80 object-cover rounded-lg border border-[#2B303C]"
              onError={e => {
                e.currentTarget.src = visitorIdFallbackImg;
              }}
            />
          </div>
        </div>
      )}

      {/* Official Digital Gate Pass Preview Modal */}
      <GatePassPreviewModal
        passInfo={previewPass}
        onClose={() => setPreviewPass(null)}
      />
    </div>
  );
};
