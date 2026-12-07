import React, { useState } from 'react';
import { useGate } from '../context/GateContext';
import { QRCodeSVG, formatTime24, formatDate } from '../utils/qrGenerator';
import visitorIdImg from '../assets/images/visitor_govt_id_card_1796488518902.jpg';
import {
  Clock,
  Calendar,
  Users,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  FileText,
  Sparkles,
  Phone,
  Check,
  Eye,
  MessageSquareText,
  Bus,
  MapPin,
} from 'lucide-react';
import { MultiDayPass, PassType, SameDayPass, VisitorPass } from '../types';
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

export const StudentPortal: React.FC = () => {
  const {
    currentUser,
    sameDayPasses,
    multiDayPasses,
    visitorPasses,
    defaulters,
    systemSettings,
    createSameDayPass,
    createMultiDayPass,
    verifyParentOtp,
    resendParentOtp,
    createVisitorPass,
    payFine,
    simulatedTime,
    shuttleTrips,
    shuttleRegistrations,
    registerForShuttle,
    updateShuttleRegistrationStatus,
    showToast,
  } = useGate();

  const [activeModule, setActiveModule] = useState<'SAME_DAY' | 'MULTI_DAY' | 'VISITOR' | 'SHUTTLE'>('SAME_DAY');
  const [previewPass, setPreviewPass] = useState<{
    passType: PassType;
    pass: SameDayPass | MultiDayPass | VisitorPass;
  } | null>(null);

  // Form states: Campus Shuttle Pickup
  const [shuttleStopId, setShuttleStopId] = useState('stop-a');
  const [shuttleArrivalTime, setShuttleArrivalTime] = useState('19:30');
  const [shuttleNotes, setShuttleNotes] = useState('');
  const [isEditingShuttle, setIsEditingShuttle] = useState(false);

  // Form states: Same-Day
  const [sdExitTime, setSdExitTime] = useState('14:00');
  const [sdReturnTime, setSdReturnTime] = useState('22:00');
  const [sdReason, setSdReason] = useState('Academic project research and lab library book return');
  const [sdSuccessMsg, setSdSuccessMsg] = useState<string | null>(null);
  const [sdErrorMsg, setSdErrorMsg] = useState<string | null>(null);

  // Form states: Multi-Day
  const todayStr = simulatedTime.toISOString().split('T')[0];
  const [mdDeparture, setMdDeparture] = useState(`${todayStr}T17:00`);
  const [mdReturn, setMdReturn] = useState(
    new Date(simulatedTime.getTime() + 86400000 * 2).toISOString().slice(0, 16)
  );
  const [mdDestination, setMdDestination] = useState('Flat 204, Green Heights, Pune, Maharashtra');
  const [mdReason, setMdReason] = useState('Family festival celebration and sister convocation');
  const [activeParentOtpPass, setActiveParentOtpPass] = useState<MultiDayPass | null>(null);
  const [parentOtpInput, setParentOtpInput] = useState('');
  const [parentOtpError, setParentOtpError] = useState<string | null>(null);

  // Form states: Visitor
  const [visName, setVisName] = useState('Ramesh Sharma');
  const [visPhone, setVisPhone] = useState('+91 98111 22334');
  const [visRelation, setVisRelation] = useState('Father');
  const [visAddress, setVisAddress] = useState('Sector 14, Urban Estate, Gurgaon, Haryana');
  const [visPurpose, setVisPurpose] = useState('Delivering project supplies, winter clothing, and prescription medicines');
  const [visArrival, setVisArrival] = useState(`${todayStr}T15:30`);
  const [visIdType] = useState('Aadhaar / National ID');
  const [visIdUrl] = useState(visitorIdImg);
  const [visSuccessMsg, setVisSuccessMsg] = useState<string | null>(null);

  if (!currentUser) return null;

  const curfewLabel = formatCurfewLabel(systemSettings.curfewTime);
  const earliestExitLabel = formatCurfewLabel(systemSettings.earliestExitTime);
  const maxStrikes = systemSettings.maxStrikes || 3;

  // Filter passes belonging to current student
  const studentSameDayPasses = sameDayPasses.filter(p => p.studentId === currentUser.id);
  const studentMultiDayPasses = multiDayPasses.filter(p => p.studentId === currentUser.id);
  const studentVisitorPasses = visitorPasses.filter(p => p.hostStudentId === currentUser.id);
  const studentFines = defaulters.filter(d => d.studentId === currentUser.id);
  const unpaidFines = studentFines.filter(d => d.status === 'UNPAID');

  const handleCreateSameDay = (e: React.FormEvent) => {
    e.preventDefault();
    setSdSuccessMsg(null);
    setSdErrorMsg(null);

    if (systemSettings.maintenanceReadOnlyMode && currentUser.role !== 'MASTER') {
      setSdErrorMsg('System is currently in Master Read-Only Maintenance Mode. Pass creation is paused.');
      return;
    }

    const [exitHour, exitMin] = sdExitTime.split(':').map(Number);
    const [earliestHour, earliestMin] = systemSettings.earliestExitTime.split(':').map(Number);
    if (exitHour < earliestHour || (exitHour === earliestHour && exitMin < earliestMin)) {
      const msg = `Exit time cannot be earlier than institutional gate opening (${earliestExitLabel} / ${systemSettings.earliestExitTime}).`;
      setSdErrorMsg(msg);
      showToast('Gate Schedule Policy', msg, 'error');
      return;
    }

    const [returnHour, returnMin] = sdReturnTime.split(':').map(Number);
    const [curfewHour, curfewMin] = systemSettings.curfewTime.split(':').map(Number);
    if (returnHour > curfewHour || (returnHour === curfewHour && returnMin > curfewMin)) {
      const msg = `Return time cannot exceed mandatory ${curfewLabel} curfew (${systemSettings.curfewTime}).`;
      setSdErrorMsg(msg);
      showToast('Curfew Policy Violation', msg, 'error');
      return;
    }

    if (returnHour < exitHour || (returnHour === exitHour && returnMin <= exitMin)) {
      const msg = 'Expected return time must be later than expected exit time.';
      setSdErrorMsg(msg);
      showToast('Invalid Time Window', msg, 'error');
      return;
    }

    const created = createSameDayPass({
      expectedExitTime: sdExitTime,
      expectedReturnTime: sdReturnTime,
      reason: sdReason,
    });

    setSdSuccessMsg(
      created.status === 'APPROVED'
        ? `Out Pass #${created.passCode} generated and automatically approved! Present to gate guard.`
        : `Out Pass #${created.passCode} submitted and awaiting Warden approval.`
    );
    setTimeout(() => setSdSuccessMsg(null), 6000);
  };

  const handleCreateMultiDay = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createMultiDayPass({
      departureDate: mdDeparture,
      returnDate: mdReturn,
      destinationAddress: mdDestination,
      reason: mdReason,
    });
    if (
      systemSettings.requireParentOtpForMultiDay &&
      !(systemSettings.maintenanceReadOnlyMode && currentUser.role !== 'MASTER')
    ) {
      setActiveParentOtpPass(created);
    }
  };

  const handleVerifyParentOtpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeParentOtpPass) return;
    setParentOtpError(null);
    const verified = verifyParentOtp(activeParentOtpPass.id, parentOtpInput);
    if (verified) {
      setActiveParentOtpPass(null);
      setParentOtpInput('');
    } else {
      setParentOtpError(`Invalid OTP code. Please enter the 6-digit code sent to ${activeParentOtpPass.parentPhone}.`);
    }
  };

  const handleCreateVisitor = (e: React.FormEvent) => {
    e.preventDefault();
    setVisSuccessMsg(null);
    const created = createVisitorPass({
      visitorName: visName,
      visitorPhone: visPhone,
      relationship: visRelation,
      address: visAddress,
      purpose: visPurpose,
      arrivalScheduled: visArrival,
      idProofType: visIdType,
      idProofUrl: visIdUrl,
    });
    if (!(systemSettings.maintenanceReadOnlyMode && currentUser.role !== 'MASTER')) {
      setVisSuccessMsg(`Visitor pass request #${created.passCode} submitted for Warden security clearance.`);
      setTimeout(() => setVisSuccessMsg(null), 6000);
    }
  };

  const strikesCount = currentUser.strikesCount || 0;

  // Active Shuttle Trip & Student Pickup Registration
  const activeShuttleTrip =
    shuttleTrips.find(t => t.status === 'OPEN' || t.status === 'IN_TRANSIT') || shuttleTrips[0];
  const activeOutPass =
    studentSameDayPasses.find(p => p.status === 'OUT' || p.status === 'APPROVED') ||
    studentMultiDayPasses.find(p => p.status === 'OUT' || p.status === 'APPROVED');
  const myShuttleRegistration = activeShuttleTrip
    ? shuttleRegistrations.find(
        r =>
          r.tripId === activeShuttleTrip.id &&
          r.studentId === currentUser.id &&
          r.status !== 'CANCELLED'
      )
    : undefined;

  const handleSubmitShuttlePickup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShuttleTrip) return;
    const validStop =
      activeShuttleTrip.stops.find(s => s.id === shuttleStopId) || activeShuttleTrip.stops[0];
    if (!validStop) return;
    registerForShuttle({
      tripId: activeShuttleTrip.id,
      stopId: validStop.id,
      expectedArrivalTime: shuttleArrivalTime,
      passId: activeOutPass?.id,
      passCode: activeOutPass?.passCode,
      notes: shuttleNotes.trim() || undefined,
    });
    setIsEditingShuttle(false);
  };

  return (
    <div className="space-y-6">
      {/* Student Profile & Disciplinary Status Header */}
      <div className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-[#4B7BE5]/15 border border-[#4B7BE5]/40 text-[#86A9FF] font-bold text-xl flex items-center justify-center shrink-0">
              {currentUser.name.charAt(0)}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-[#F2F4F8] tracking-tight">{currentUser.name}</h1>
                <span className="text-xs font-mono font-medium text-[#A6B0C0] bg-[#1F232B] border border-[#2B303C] px-2 py-0.5 rounded">
                  {currentUser.studentId}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#A6B0C0] mt-1">
                <span>{currentUser.department}</span>
                <span aria-hidden="true" className="text-[#6F7889]">·</span>
                <span>{currentUser.hostelBlock}</span>
                <span aria-hidden="true" className="text-[#6F7889]">·</span>
                <span>Room {currentUser.roomNumber}</span>
                <span aria-hidden="true" className="text-[#6F7889]">·</span>
                <span className="font-mono">{currentUser.phone}</span>
              </div>
            </div>
          </div>

          {/* Strikes Defaulter Status Indicator */}
          <div className="flex items-center gap-4 bg-[#1F232B] p-3.5 rounded-lg border border-[#2B303C]">
            <div>
              <div className="text-[11px] font-semibold text-[#F2F4F8] uppercase tracking-wider">
                Curfew Discipline Status
              </div>
              <div className="text-xs text-[#A6B0C0] mt-0.5">
                {strikesCount === 0 && 'Clear Standing · Zero Violations'}
                {strikesCount === 1 && 'First Warning · 1 Strike Recorded'}
                {strikesCount === 2 && 'Urgent Warning · 2 Strikes Recorded'}
                {strikesCount >= maxStrikes && `Critical Defaulter · ${strikesCount} Strikes Action`}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {Array.from({ length: maxStrikes }, (_, i) => i + 1).map(strike => (
                <div
                  key={strike}
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-bold ${
                    strike <= strikesCount
                      ? 'bg-[#E2525C] text-white'
                      : 'bg-[#171A20] border border-[#2B303C] text-[#6F7889]'
                  }`}
                  title={
                    strike <= strikesCount
                      ? `Strike ${strike} recorded for late curfew return`
                      : `Strike slot ${strike} clean`
                  }
                >
                  {strike}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Unpaid Fine Banner if any */}
        {unpaidFines.length > 0 && (
          <div className="mt-4 p-3.5 bg-[#E9B44C]/10 border border-[#E9B44C]/35 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-xs text-[#F5D084]">
              <AlertCircle className="w-4 h-4 text-[#E9B44C] shrink-0" />
              <span>
                <strong className="text-[#F2F4F8]">Unpaid Curfew Fine:</strong> You have {unpaidFines.length} unpaid late-entry
                penalty totaling{' '}
                <strong className="font-mono text-[#F2F4F8]">${unpaidFines.reduce((acc, f) => acc + f.fineAmount, 0)}</strong>. Please
                clear before semester clearance.
              </span>
            </div>
            <button
              type="button"
              onClick={() => payFine(unpaidFines[0].id)}
              className="px-3.5 py-1.5 bg-[#E9B44C] hover:bg-[#D9A33D] text-[#101216] text-xs font-bold rounded-lg whitespace-nowrap transition-colors cursor-pointer"
            >
              Pay Online (${unpaidFines[0].fineAmount})
            </button>
          </div>
        )}
      </div>

      {/* Live Shuttle Pickup Dispatch Banner for Outside Students */}
      {activeShuttleTrip &&
        (activeShuttleTrip.status === 'OPEN' || activeShuttleTrip.status === 'IN_TRANSIT') &&
        !myShuttleRegistration && (
          <div className="bg-[#171A20] border border-[#4B7BE5]/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#4B7BE5]/20 border border-[#4B7BE5]/40 text-[#86A9FF] flex items-center justify-center shrink-0">
                <Bus className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#F2F4F8]">
                  Shuttle Pickup Check-In Open: {activeShuttleTrip.routeName}
                </div>
                <div className="text-[11px] text-[#A6B0C0] mt-0.5">
                  Driver {activeShuttleTrip.driverName} ({activeShuttleTrip.busNumber}) ·{' '}
                  <span className="font-mono tabular-nums text-[#F2F4F8]">{activeShuttleTrip.departureWindow}</span>. Select your
                  pickup stop (Stop A / B / C) so the bus knows to wait for you.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('SHUTTLE')}
              className="px-3.5 py-2 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold rounded-lg whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Select Pickup Stop</span>
            </button>
          </div>
        )}

      {/* Main Grid: Pass Request Generation + Active Passes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Pass Request Engine (7 Cols) */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6">
            {/* Tabbed Module Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-[#1F232B] border border-[#2B303C] rounded-lg mb-6">
              <button
                type="button"
                onClick={() => setActiveModule('SAME_DAY')}
                className={`py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeModule === 'SAME_DAY'
                    ? 'bg-[#4B7BE5] text-white'
                    : 'text-[#A6B0C0] hover:text-[#F2F4F8] hover:bg-[#262B35]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                Same-Day Out Pass
              </button>
              <button
                type="button"
                onClick={() => setActiveModule('MULTI_DAY')}
                className={`py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeModule === 'MULTI_DAY'
                    ? 'bg-[#4B7BE5] text-white'
                    : 'text-[#A6B0C0] hover:text-[#F2F4F8] hover:bg-[#262B35]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                Multi-Day Leave
              </button>
              <button
                type="button"
                onClick={() => setActiveModule('VISITOR')}
                className={`py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeModule === 'VISITOR'
                    ? 'bg-[#4B7BE5] text-white'
                    : 'text-[#A6B0C0] hover:text-[#F2F4F8] hover:bg-[#262B35]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Visitor Entry
              </button>
              <button
                type="button"
                onClick={() => setActiveModule('SHUTTLE')}
                className={`py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeModule === 'SHUTTLE'
                    ? 'bg-[#4B7BE5] text-white'
                    : 'text-[#A6B0C0] hover:text-[#F2F4F8] hover:bg-[#262B35]'
                }`}
              >
                <Bus className="w-3.5 h-3.5" />
                Campus Shuttle
              </button>
            </div>

            {/* MODULE 1: SAME-DAY OUT PASS */}
            {activeModule === 'SAME_DAY' && (
              <form onSubmit={handleCreateSameDay} className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[#F2F4F8]">
                    Same-Day Campus Out Pass
                  </h2>
                  <p className="text-xs text-[#A6B0C0] mt-0.5">
                    {systemSettings.autoApproveSameDay
                      ? `Instant automated approval. Exit begins at ${earliestExitLabel}; mandated curfew return by ${curfewLabel}.`
                      : `Requires Warden review. Mandated curfew return by ${curfewLabel}.`}
                  </p>
                </div>

                <div className="p-3.5 bg-[#4B7BE5]/10 border border-[#4B7BE5]/30 rounded-lg text-xs text-[#C7D7FF] space-y-1">
                  <div className="font-semibold text-[#F2F4F8] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-[#86A9FF]" />
                    Automated Curfew Enforcement Policy
                  </div>
                  <div className="text-[11px] text-[#A6B0C0] leading-relaxed">
                    Pass generates with a verified 6-digit OTP &amp; QR. Returning past{' '}
                    <strong className="text-[#F2F4F8]">{curfewLabel}</strong> marks your record as{' '}
                    <strong className="text-[#FF8A92]">LATE_RETURN</strong>, levies a flat{' '}
                    <strong className="text-[#F2F4F8]">${systemSettings.lateFineAmount} fine</strong>, and increments disciplinary strikes (max {maxStrikes}).
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                      Expected Exit Time (Min: {earliestExitLabel})
                    </label>
                    <input
                      type="time"
                      value={sdExitTime}
                      onChange={e => setSdExitTime(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                      Expected Return Time (Max: {systemSettings.curfewTime} / {curfewLabel})
                    </label>
                    <input
                      type="time"
                      value={sdReturnTime}
                      max={systemSettings.curfewTime}
                      onChange={e => setSdReturnTime(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                    Reason for Outing
                  </label>
                  <input
                    type="text"
                    value={sdReason}
                    onChange={e => setSdReason(e.target.value)}
                    required
                    placeholder="e.g., Medical pharmacy visit, City reference library, Stationery supplies"
                    className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                  />
                </div>

                {sdErrorMsg && (
                  <div className="p-3 bg-[#E2525C]/15 border border-[#E2525C]/40 text-[#FF8A92] text-xs rounded-lg flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{sdErrorMsg}</span>
                  </div>
                )}

                {sdSuccessMsg && (
                  <div className="p-3 bg-[#2FB68D]/15 border border-[#2FB68D]/40 text-[#7CE5C3] text-xs rounded-lg flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{sdSuccessMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  Generate Instant Gate Pass
                </button>
              </form>
            )}

            {/* MODULE 2: MULTI-DAY LEAVE PASS */}
            {activeModule === 'MULTI_DAY' && (
              <form onSubmit={handleCreateMultiDay} className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[#F2F4F8]">
                    Multi-Day Leave / Hometown Out Pass
                  </h2>
                  <p className="text-xs text-[#A6B0C0] mt-0.5">
                    {systemSettings.requireParentOtpForMultiDay
                      ? 'Requires 2-step verification: Parent SMS/OTP consent confirmation followed by Warden approval.'
                      : 'Submitted directly to Warden review queue.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                      Departure Date &amp; Time
                    </label>
                    <input
                      type="datetime-local"
                      value={mdDeparture}
                      onChange={e => setMdDeparture(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                      Expected Return Date &amp; Time
                    </label>
                    <input
                      type="datetime-local"
                      value={mdReturn}
                      onChange={e => setMdReturn(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                    Destination Full Address
                  </label>
                  <input
                    type="text"
                    value={mdDestination}
                    onChange={e => setMdDestination(e.target.value)}
                    required
                    placeholder="Full residential or event address"
                    className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                    Reason for Leave
                  </label>
                  <textarea
                    rows={2}
                    value={mdReason}
                    onChange={e => setMdReason(e.target.value)}
                    required
                    placeholder="Provide specific reason for absence from campus"
                    className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                  />
                </div>

                <div className="p-3 bg-[#1F232B] border border-[#2B303C] rounded-lg text-xs space-y-1">
                  <div className="font-semibold text-[#F2F4F8] flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#86A9FF]" />
                    Parent / Guardian Contact Record
                  </div>
                  <div className="text-[#A6B0C0] flex flex-wrap items-center gap-3">
                    <span>Name: {currentUser.parentName || 'Rajesh Sharma'}</span>
                    <span aria-hidden="true" className="text-[#6F7889]">·</span>
                    <span className="font-mono">Contact: {currentUser.parentPhone || '+91 98111 22334'}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldAlert className="w-4 h-4" />
                  Submit Leave &amp; Request Parent Verification OTP
                </button>
              </form>
            )}

            {/* MODULE 3: VISITOR & FAMILY ENTRY */}
            {activeModule === 'VISITOR' && (
              <form onSubmit={handleCreateVisitor} className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[#F2F4F8]">
                    Visitor &amp; Family Campus Entry Request
                  </h2>
                  <p className="text-xs text-[#A6B0C0] mt-0.5">
                    Pre-register visiting parents, family, or academic guests for security gate check-in.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                      Visitor Full Name
                    </label>
                    <input
                      type="text"
                      value={visName}
                      onChange={e => setVisName(e.target.value)}
                      required
                      placeholder="e.g., Ramesh Sharma"
                      className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                      Visitor Phone Number
                    </label>
                    <input
                      type="tel"
                      value={visPhone}
                      onChange={e => setVisPhone(e.target.value)}
                      required
                      placeholder="+91 98111 22334"
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                      Relationship to Student
                    </label>
                    <select
                      value={visRelation}
                      onChange={e => setVisRelation(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5]"
                    >
                      <option value="Father" className="bg-[#171A20] text-[#F2F4F8]">Father</option>
                      <option value="Mother" className="bg-[#171A20] text-[#F2F4F8]">Mother</option>
                      <option value="Sibling" className="bg-[#171A20] text-[#F2F4F8]">Sibling (Brother / Sister)</option>
                      <option value="Legal Guardian" className="bg-[#171A20] text-[#F2F4F8]">Legal Guardian</option>
                      <option value="Academic Mentor" className="bg-[#171A20] text-[#F2F4F8]">Academic / Research Guest</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                      Scheduled Arrival Time
                    </label>
                    <input
                      type="datetime-local"
                      value={visArrival}
                      onChange={e => setVisArrival(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                    Visitor Permanent Address
                  </label>
                  <input
                    type="text"
                    value={visAddress}
                    onChange={e => setVisAddress(e.target.value)}
                    required
                    placeholder="Residential address"
                    className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                    Purpose of Campus Visit
                  </label>
                  <input
                    type="text"
                    value={visPurpose}
                    onChange={e => setVisPurpose(e.target.value)}
                    required
                    placeholder="Specific purpose for entering campus"
                    className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                  />
                </div>

                {/* Identity Proof Document Preview */}
                <div className="border border-dashed border-[#2B303C] rounded-lg p-3.5 bg-[#1F232B]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-[#F2F4F8] flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#86A9FF]" />
                      Government Identity Proof
                    </span>
                    <span className="text-[11px] font-mono text-[#A6B0C0]">{visIdType}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <img
                      src={visIdUrl}
                      alt="Visitor ID Preview"
                      referrerPolicy="no-referrer"
                      className="w-16 h-12 object-cover rounded border border-[#2B303C]"
                    />
                    <div className="text-[11px] text-[#A6B0C0] space-y-1">
                      <div className="font-medium text-[#F2F4F8]">Govt ID Proof Attached</div>
                      <div className="text-[#6F7889]">
                        Will be matched at gate with physical card before entry.
                      </div>
                    </div>
                  </div>
                </div>

                {visSuccessMsg && (
                  <div className="p-3 bg-[#2FB68D]/15 border border-[#2FB68D]/40 text-[#7CE5C3] text-xs rounded-lg flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{visSuccessMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  Submit Visitor Entry Request
                </button>
              </form>
            )}

            {/* MODULE 4: CAMPUS SHUTTLE PICKUP CHECK-IN */}
            {activeModule === 'SHUTTLE' && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-base font-bold text-[#F2F4F8]">
                    Campus Shuttle Return Pickup Check-In
                  </h2>
                  <p className="text-xs text-[#A6B0C0] mt-0.5">
                    Reserve your pickup stop and arrival time so the shuttle driver knows exact headcount at Stop A, Stop B, and Stop C.
                  </p>
                </div>

                {!activeShuttleTrip ? (
                  <div className="py-10 text-center border border-dashed border-[#2B303C] rounded-lg">
                    <Bus className="w-8 h-8 text-[#6F7889] mx-auto mb-2" />
                    <div className="text-xs font-semibold text-[#F2F4F8]">No Active Shuttle Dispatch</div>
                    <div className="text-[11px] text-[#A6B0C0] mt-0.5">
                      You will receive a notification as soon as the driver launches a return trip.
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Active Trip Details */}
                    <div className="p-4 bg-[#1F232B] border border-[#2B303C] rounded-lg space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-[#F2F4F8]">
                            {activeShuttleTrip.routeName}
                          </div>
                          <div className="text-[11px] text-[#A6B0C0] mt-0.5">
                            Driver: <span className="font-semibold text-[#F2F4F8]">{activeShuttleTrip.driverName}</span> ({activeShuttleTrip.driverPhone})
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs font-mono font-bold text-[#86A9FF] tabular-nums">
                            {activeShuttleTrip.busNumber}
                          </div>
                          <div className="text-[11px] font-mono text-[#A6B0C0] tabular-nums">
                            Window: {activeShuttleTrip.departureWindow}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2.5 border-t border-[#2B303C]">
                        {activeShuttleTrip.stops.map(stop => (
                          <div
                            key={stop.id}
                            className="bg-[#171A20] border border-[#2B303C] rounded-md px-2.5 py-2 text-[11px]"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-[#F2F4F8]">{stop.code}</span>
                              <span className="font-mono text-[#A6B0C0] tabular-nums">
                                {stop.scheduledTime}
                              </span>
                            </div>
                            <div className="text-[#A6B0C0] truncate mt-0.5">{stop.name}</div>
                            <div
                              className={`text-[10px] font-mono font-semibold mt-1 ${
                                stop.status === 'ARRIVED'
                                  ? 'text-[#7CE5C3]'
                                  : stop.status === 'DEPARTED'
                                  ? 'text-[#6F7889]'
                                  : stop.status === 'SKIPPED'
                                  ? 'text-[#E9B44C]'
                                  : 'text-[#86A9FF]'
                              }`}
                            >
                              {stop.status === 'ARRIVED'
                                ? 'BUS AT STOP'
                                : stop.status === 'DEPARTED'
                                ? 'DEPARTED'
                                : stop.status === 'SKIPPED'
                                ? 'SKIPPED'
                                : 'UPCOMING'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Existing Pickup Registration View */}
                    {myShuttleRegistration && !isEditingShuttle ? (
                      <div className="p-4 rounded-xl border border-[#2B303C] bg-[#1F232B] space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6F7889]">
                              Your Confirmed Shuttle Pickup
                            </div>
                            <div className="text-sm font-bold text-[#F2F4F8] mt-0.5">
                              {myShuttleRegistration.stopCode} — {myShuttleRegistration.stopName}
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-mono font-semibold px-2.5 py-1 rounded ${
                              myShuttleRegistration.status === 'BOARDED'
                                ? 'bg-[#2FB68D]/15 text-[#7CE5C3] border border-[#2FB68D]/35'
                                : myShuttleRegistration.status === 'AT_STOP'
                                ? 'bg-[#4B7BE5]/15 text-[#86A9FF] border border-[#4B7BE5]/35'
                                : 'bg-[#E9B44C]/15 text-[#F5D084] border border-[#E9B44C]/35'
                            }`}
                          >
                            {myShuttleRegistration.status === 'AT_STOP'
                              ? 'WAITING AT STOP'
                              : myShuttleRegistration.status}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-3 bg-[#171A20] p-3 rounded-lg border border-[#2B303C] text-xs">
                          <div>
                            <div className="text-[11px] text-[#A6B0C0]">Expected Arrival</div>
                            <div className="font-mono font-bold text-[#F2F4F8] tabular-nums mt-0.5">
                              {myShuttleRegistration.expectedArrivalTime}
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] text-[#A6B0C0]">Linked GatePass OTP</div>
                            <div className="font-mono font-bold text-[#F2F4F8] tabular-nums mt-0.5">
                              #{myShuttleRegistration.passCode}
                            </div>
                          </div>
                        </div>

                        {myShuttleRegistration.notes && (
                          <div className="text-xs text-[#A6B0C0]">
                            <span className="font-semibold text-[#F2F4F8]">Note to Driver:</span>{' '}
                            {myShuttleRegistration.notes}
                          </div>
                        )}

                        {myShuttleRegistration.status === 'BOARDED' ? (
                          <div className="p-3 bg-[#2FB68D]/15 border border-[#2FB68D]/35 rounded-lg text-xs text-[#7CE5C3] flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>
                              Boarded on {activeShuttleTrip.busNumber}
                              {myShuttleRegistration.boardedAt
                                ? ` at ${formatTime24(myShuttleRegistration.boardedAt)}`
                                : ''}
                              . Present your GatePass QR upon campus arrival.
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {myShuttleRegistration.status === 'REGISTERED' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateShuttleRegistrationStatus(myShuttleRegistration.id, 'AT_STOP')
                                }
                                className="flex-1 py-2 px-3 bg-[#2FB68D] hover:bg-[#259F7A] text-[#101216] text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>I&apos;m Waiting at Stop</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setShuttleStopId(myShuttleRegistration.stopId);
                                setShuttleArrivalTime(myShuttleRegistration.expectedArrivalTime);
                                setShuttleNotes(myShuttleRegistration.notes || '');
                                setIsEditingShuttle(true);
                              }}
                              className="py-2 px-3 bg-[#171A20] hover:bg-[#262B35] text-[#F2F4F8] text-xs font-semibold rounded-lg border border-[#2B303C] transition-colors cursor-pointer"
                            >
                              Change Stop / Time
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateShuttleRegistrationStatus(myShuttleRegistration.id, 'CANCELLED')
                              }
                              className="py-2 px-3 bg-[#E2525C]/15 hover:bg-[#E2525C]/25 text-[#FF8A92] text-xs font-semibold rounded-lg border border-[#E2525C]/35 transition-colors cursor-pointer"
                            >
                              Cancel Pickup
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Stop Selection & Arrival Check-In Form */
                      <form onSubmit={handleSubmitShuttlePickup} className="space-y-4">
                        <div>
                          <label className="block text-xs font-medium text-[#A6B0C0] mb-2">
                            Select Your Pickup Stop
                          </label>
                          <div className="space-y-2">
                            {activeShuttleTrip.stops.map(stop => {
                              const isUnavailable =
                                stop.status === 'DEPARTED' || stop.status === 'SKIPPED';
                              const isSelected = shuttleStopId === stop.id;
                              return (
                                <button
                                  key={stop.id}
                                  type="button"
                                  disabled={isUnavailable}
                                  onClick={() => {
                                    setShuttleStopId(stop.id);
                                    setShuttleArrivalTime(stop.scheduledTime);
                                  }}
                                  className={`w-full text-left p-3 rounded-lg border transition-colors flex items-center justify-between gap-3 ${
                                    isUnavailable
                                      ? 'bg-[#1F232B]/50 border-[#2B303C] opacity-50 cursor-not-allowed'
                                      : isSelected
                                      ? 'bg-[#4B7BE5]/15 border-[#4B7BE5] cursor-pointer'
                                      : 'bg-[#1F232B] border-[#2B303C] hover:border-[#3D4454] cursor-pointer'
                                  }`}
                                >
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-bold text-[#F2F4F8]">
                                        {stop.code} · {stop.name}
                                      </span>
                                      <span className="text-[10px] font-mono text-[#A6B0C0]">
                                        {stop.stopVolumeType === 'HIGH_VOLUME' ? 'High Volume' : 'Low Volume'}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-[#6F7889] mt-0.5">
                                      Landmark: {stop.landmark}
                                    </div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className="text-xs font-mono font-bold text-[#F2F4F8] tabular-nums">
                                      {stop.scheduledTime}
                                    </div>
                                    <div className="text-[10px] font-mono text-[#A6B0C0]">
                                      {stop.status}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                              Expected Arrival at Stop
                            </label>
                            <input
                              type="time"
                              value={shuttleArrivalTime}
                              onChange={e => setShuttleArrivalTime(e.target.value)}
                              required
                              className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                              Linked GatePass Code
                            </label>
                            <div className="px-3 py-2 text-xs font-mono font-semibold rounded-lg border border-[#2B303C] bg-[#1F232B] text-[#F2F4F8]">
                              {activeOutPass
                                ? `#${activeOutPass.passCode} (${activeOutPass.status})`
                                : systemSettings.allowDriverWalkOnBoarding
                                ? 'No active OUT pass (Walk-on allowed)'
                                : 'Active OUT pass required'}
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                            Optional Note for Driver
                          </label>
                          <input
                            type="text"
                            value={shuttleNotes}
                            onChange={e => setShuttleNotes(e.target.value)}
                            placeholder="e.g., Walking from library, will reach stop 5 mins prior"
                            className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          {isEditingShuttle && (
                            <button
                              type="button"
                              onClick={() => setIsEditingShuttle(false)}
                              className="px-4 py-2.5 bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] text-[#F2F4F8] text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                          <button
                            type="submit"
                            className="flex-1 py-2.5 px-4 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <Bus className="w-4 h-4" />
                            <span>
                              {isEditingShuttle
                                ? 'Update Pickup Stop & Time'
                                : 'Confirm Shuttle Pickup Stop'}
                            </span>
                          </button>
                        </div>
                      </form>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Active Digital Passes & Live Pass Key (5 Cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6">
            <h2 className="text-base font-bold text-[#F2F4F8] mb-1">
              Active Digital Passes &amp; QR Keys
            </h2>
            <p className="text-xs text-[#A6B0C0] mb-4">
              Present your 6-digit OTP or digital QR code at any gate terminal.
            </p>

            {studentSameDayPasses.length === 0 &&
            studentMultiDayPasses.length === 0 &&
            studentVisitorPasses.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-[#2B303C] rounded-lg">
                <FileText className="w-8 h-8 text-[#6F7889] mx-auto mb-2" />
                <div className="text-xs font-semibold text-[#F2F4F8]">No active passes</div>
                <div className="text-[11px] text-[#A6B0C0] mt-0.5">
                  Generate a same-day pass or submit leave request to view your gate QR.
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Same-Day Passes */}
                {studentSameDayPasses.map(pass => (
                  <div
                    key={pass.id}
                    className="border border-[#2B303C] rounded-xl p-4 bg-[#1F232B]"
                  >
                    <div className="flex items-center justify-between pb-3 border-b border-[#2B303C]">
                      <div>
                        <div className="text-[10px] font-semibold tracking-wider uppercase text-[#6F7889]">
                          Same-Day Out Pass
                        </div>
                        <div className="text-xs font-bold text-[#F2F4F8] mt-0.5">
                          {pass.reason}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded ${
                          pass.status === 'APPROVED'
                            ? 'bg-[#2FB68D]/15 text-[#7CE5C3] border border-[#2FB68D]/35'
                            : pass.status === 'OUT'
                            ? 'bg-[#4B7BE5]/15 text-[#86A9FF] border border-[#4B7BE5]/35'
                            : pass.status === 'LATE_RETURN'
                            ? 'bg-[#E2525C]/15 text-[#FF8A92] border border-[#E2525C]/35'
                            : 'bg-[#171A20] text-[#A6B0C0] border border-[#2B303C]'
                        }`}
                      >
                        {pass.status}
                      </span>
                    </div>

                    <div className="my-4 flex items-center justify-center">
                      <div className="text-center">
                        <div className="inline-block p-2.5 bg-white rounded-xl">
                          <QRCodeSVG value={`IIMR-GATEPASS:${pass.passCode}:${pass.studentCode}`} size={136} />
                        </div>
                        <div className="mt-2.5">
                          <div className="text-[10px] text-[#A6B0C0] uppercase tracking-wider font-semibold">
                            Gate OTP Code
                          </div>
                          <div className="text-2xl font-mono font-bold tracking-widest text-[#F2F4F8] tabular-nums">
                            {pass.passCode.slice(0, 3)}-{pass.passCode.slice(3)}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mb-3">
                      <CountdownBadge passType="SAME_DAY" pass={pass} variant="banner" />
                    </div>

                    <div className="bg-[#171A20] border border-[#2B303C] rounded-lg p-3 text-xs text-[#A6B0C0] space-y-1.5">
                      <div className="flex justify-between">
                        <span>Expected Exit:</span>
                        <span className="font-mono font-semibold text-[#F2F4F8]">{pass.expectedExitTime}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Curfew Return Deadline:</span>
                        <span className="font-mono font-semibold text-[#FF8A92]">{curfewLabel} Sharp</span>
                      </div>
                      {pass.actualExitAt && (
                        <div className="flex justify-between text-[#86A9FF]">
                          <span>Exit Recorded At:</span>
                          <span className="font-mono font-semibold">{formatTime24(pass.actualExitAt)}</span>
                        </div>
                      )}
                      {pass.actualReturnAt && (
                        <div className="flex justify-between text-[#7CE5C3]">
                          <span>Return Recorded At:</span>
                          <span className="font-mono font-semibold">{formatTime24(pass.actualReturnAt)}</span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewPass({ passType: 'SAME_DAY', pass })}
                      className="mt-3 w-full py-2 px-3 bg-[#171A20] hover:bg-[#262B35] text-[#F2F4F8] border border-[#2B303C] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#86A9FF]" />
                      <span>Preview Official Gate Pass</span>
                    </button>
                  </div>
                ))}

                {/* Multi-Day Leave Passes */}
                {studentMultiDayPasses.map(pass => (
                  <div
                    key={pass.id}
                    className="border border-[#2B303C] rounded-xl p-4 bg-[#1F232B]"
                  >
                    <div className="flex items-center justify-between pb-3 border-b border-[#2B303C]">
                      <div>
                        <div className="text-[10px] font-semibold tracking-wider uppercase text-[#6F7889]">
                          Multi-Day Leave Pass
                        </div>
                        <div className="text-xs font-bold text-[#F2F4F8] mt-0.5">
                          {pass.destinationAddress}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded ${
                          pass.status === 'APPROVED'
                            ? 'bg-[#2FB68D]/15 text-[#7CE5C3] border border-[#2FB68D]/35'
                            : pass.status === 'PENDING_APPROVAL'
                            ? 'bg-[#E9B44C]/15 text-[#F5D084] border border-[#E9B44C]/35'
                            : pass.status === 'REJECTED' || pass.status === 'LATE_RETURN'
                            ? 'bg-[#E2525C]/15 text-[#FF8A92] border border-[#E2525C]/35'
                            : 'bg-[#171A20] text-[#A6B0C0] border border-[#2B303C]'
                        }`}
                      >
                        {pass.status}
                      </span>
                    </div>

                    {!pass.parentVerified && (
                      <div className="my-3 p-3 bg-[#E9B44C]/10 border border-[#E9B44C]/35 rounded-lg flex items-center justify-between gap-2">
                        <div className="text-xs text-[#F5D084]">
                          <div className="font-semibold">Parent Consent Pending</div>
                          <div className="text-[11px] text-[#A6B0C0]">
                            Sent to {pass.parentPhone}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveParentOtpPass(pass)}
                          className="px-2.5 py-1 bg-[#E9B44C] hover:bg-[#D9A33D] text-[#101216] text-xs font-bold rounded cursor-pointer"
                        >
                          Enter Parent OTP
                        </button>
                      </div>
                    )}

                    {pass.parentVerified && (
                      <div className="my-3 p-2.5 bg-[#2FB68D]/10 border border-[#2FB68D]/30 rounded-lg flex items-center gap-2 text-xs text-[#7CE5C3]">
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>Guardian SMS verified ({pass.parentPhone})</span>
                      </div>
                    )}

                    {(pass.status === 'APPROVED' || pass.status === 'OUT') && (
                      <div className="my-4 flex flex-col items-center justify-center gap-3">
                        <div className="text-center">
                          <div className="inline-block p-2.5 bg-white rounded-xl">
                            <QRCodeSVG value={`IIMR-GATEPASS:${pass.passCode}:${pass.studentCode}`} size={136} />
                          </div>
                          <div className="mt-2.5">
                            <div className="text-[10px] text-[#A6B0C0] uppercase tracking-wider font-semibold">
                              Gate OTP Code
                            </div>
                            <div className="text-2xl font-mono font-bold tracking-widest text-[#F2F4F8] tabular-nums">
                              {pass.passCode.slice(0, 3)}-{pass.passCode.slice(3)}
                            </div>
                          </div>
                        </div>
                        <div className="w-full">
                          <CountdownBadge passType="MULTI_DAY" pass={pass} variant="banner" />
                        </div>
                      </div>
                    )}

                    {(pass.approvalNotes || pass.approvedBy) && (
                      <div
                        className={`mb-3 p-3 rounded-lg border text-xs space-y-1 ${
                          pass.status === 'REJECTED'
                            ? 'bg-[#E2525C]/10 border-[#E2525C]/35 text-[#FF8A92]'
                            : 'bg-[#4B7BE5]/10 border-[#4B7BE5]/30 text-[#C7D7FF]'
                        }`}
                      >
                        <div className="font-semibold flex items-center justify-between text-[#F2F4F8]">
                          <span className="flex items-center gap-1.5">
                            <MessageSquareText className="w-3.5 h-3.5 text-[#86A9FF]" />
                            Department Remarks
                          </span>
                          {pass.reviewedAt && <span className="font-mono text-[10px] text-[#A6B0C0]">{pass.reviewedAt}</span>}
                        </div>
                        {pass.approvalNotes && <p className="text-[#D4DCEB]">{pass.approvalNotes}</p>}
                        {pass.approvedBy && <div className="text-[10px] text-[#A6B0C0]">Reviewed by {pass.approvedBy}</div>}
                      </div>
                    )}

                    <div className="bg-[#171A20] border border-[#2B303C] rounded-lg p-3 text-xs text-[#A6B0C0] space-y-1.5">
                      <div className="flex justify-between">
                        <span>Departure:</span>
                        <span className="font-mono font-semibold text-[#F2F4F8]">{formatDate(pass.departureDate)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Expected Return:</span>
                        <span className="font-mono font-semibold text-[#F2F4F8]">{formatDate(pass.returnDate)}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewPass({ passType: 'MULTI_DAY', pass })}
                      className="mt-3 w-full py-2 px-3 bg-[#171A20] hover:bg-[#262B35] text-[#F2F4F8] border border-[#2B303C] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#86A9FF]" />
                      <span>Preview Official Gate Pass</span>
                    </button>
                  </div>
                ))}

                {/* Visitor Passes */}
                {studentVisitorPasses.map(pass => (
                  <div
                    key={pass.id}
                    className="border border-[#2B303C] rounded-xl p-4 bg-[#1F232B]"
                  >
                    <div className="flex items-center justify-between pb-3 border-b border-[#2B303C]">
                      <div>
                        <div className="text-[10px] font-semibold tracking-wider uppercase text-[#6F7889]">
                          Visitor Pass Request
                        </div>
                        <div className="text-xs font-bold text-[#F2F4F8] mt-0.5">
                          {pass.visitorName} ({pass.relationship})
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded ${
                          pass.status === 'APPROVED'
                            ? 'bg-[#2FB68D]/15 text-[#7CE5C3] border border-[#2FB68D]/35'
                            : pass.status === 'IN_CAMPUS'
                            ? 'bg-[#4B7BE5]/15 text-[#86A9FF] border border-[#4B7BE5]/35'
                            : pass.status === 'PENDING_APPROVAL'
                            ? 'bg-[#E9B44C]/15 text-[#F5D084] border border-[#E9B44C]/35'
                            : 'bg-[#171A20] text-[#A6B0C0] border border-[#2B303C]'
                        }`}
                      >
                        {pass.status}
                      </span>
                    </div>

                    {(pass.status === 'APPROVED' || pass.status === 'IN_CAMPUS') && (
                      <div className="my-4 flex items-center justify-center">
                        <div className="text-center">
                          <div className="inline-block p-2.5 bg-white rounded-xl">
                            <QRCodeSVG value={`IIMR-VISITOR:${pass.passCode}:${pass.visitorPhone}`} size={136} />
                          </div>
                          <div className="mt-2.5">
                            <div className="text-[10px] text-[#A6B0C0] uppercase tracking-wider font-semibold">
                              Visitor Gate Pass Key
                            </div>
                            <div className="text-2xl font-mono font-bold tracking-widest text-[#F2F4F8] tabular-nums">
                              {pass.passCode.slice(0, 3)}-{pass.passCode.slice(3)}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {(pass.approvalNotes || pass.approvedBy) && (
                      <div
                        className={`mb-3 p-3 rounded-lg border text-xs space-y-1 ${
                          pass.status === 'REJECTED'
                            ? 'bg-[#E2525C]/10 border-[#E2525C]/35 text-[#FF8A92]'
                            : 'bg-[#4B7BE5]/10 border-[#4B7BE5]/30 text-[#C7D7FF]'
                        }`}
                      >
                        <div className="font-semibold flex items-center justify-between text-[#F2F4F8]">
                          <span className="flex items-center gap-1.5">
                            <MessageSquareText className="w-3.5 h-3.5 text-[#86A9FF]" />
                            Department Remarks
                          </span>
                          {pass.reviewedAt && <span className="font-mono text-[10px] text-[#A6B0C0]">{pass.reviewedAt}</span>}
                        </div>
                        {pass.approvalNotes && <p className="text-[#D4DCEB]">{pass.approvalNotes}</p>}
                        {pass.approvedBy && <div className="text-[10px] text-[#A6B0C0]">Reviewed by {pass.approvedBy}</div>}
                      </div>
                    )}

                    <div className="bg-[#171A20] border border-[#2B303C] rounded-lg p-3 text-xs text-[#A6B0C0] space-y-1.5">
                      <div className="flex justify-between">
                        <span>Scheduled Arrival:</span>
                        <span className="font-mono font-semibold text-[#F2F4F8]">{formatDate(pass.arrivalScheduled)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Purpose:</span>
                        <span className="text-[#F2F4F8] truncate max-w-[200px]">{pass.purpose}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewPass({ passType: 'VISITOR', pass })}
                      className="mt-3 w-full py-2 px-3 bg-[#171A20] hover:bg-[#262B35] text-[#F2F4F8] border border-[#2B303C] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#86A9FF]" />
                      <span>Preview Official Visitor Pass</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Parent OTP Verification Modal */}
      {activeParentOtpPass && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#171A20] rounded-xl max-w-md w-full p-6 border border-[#2B303C]">
            <div className="flex items-center justify-between pb-3 border-b border-[#2B303C]">
              <h3 className="text-base font-bold text-[#F2F4F8] flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-[#86A9FF]" />
                Parent Verification Consent
              </h3>
              <button
                type="button"
                onClick={() => setActiveParentOtpPass(null)}
                className="text-[#A6B0C0] hover:text-[#F2F4F8] text-sm font-semibold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-[#A6B0C0] mt-3 leading-relaxed">
              A 6-digit confirmation OTP was dispatched to registered guardian{' '}
              <strong className="text-[#F2F4F8]">{activeParentOtpPass.parentName}</strong> ({activeParentOtpPass.parentPhone}).
            </p>

            <div className="p-3 my-4 bg-[#4B7BE5]/10 border border-[#4B7BE5]/30 rounded-lg text-xs text-[#C7D7FF]">
              <div className="font-semibold text-[#F2F4F8]">Simulated SMS Message Received:</div>
              <div className="font-mono text-sm mt-1.5 bg-[#1F232B] p-2.5 rounded border border-[#2B303C] text-[#F2F4F8]">
                OTP: <strong className="text-[#86A9FF]">{activeParentOtpPass.parentOtpCode}</strong> for leave to {activeParentOtpPass.destinationAddress}.
              </div>
            </div>

            <form onSubmit={handleVerifyParentOtpSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                  Enter 6-Digit Guardian OTP
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={parentOtpInput}
                  onChange={e => setParentOtpInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="e.g., 839210"
                  className="w-full px-3 py-2.5 text-center text-lg font-mono font-bold tracking-widest rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                  autoFocus
                />
              </div>

              {parentOtpError && (
                <div className="text-xs text-[#FF8A92] font-medium">{parentOtpError}</div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => resendParentOtp(activeParentOtpPass.id)}
                  className="flex-1 py-2 text-xs font-semibold text-[#F2F4F8] bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] rounded-lg cursor-pointer"
                >
                  Resend SMS OTP
                </button>
                <button
                  type="submit"
                  disabled={parentOtpInput.length !== 6}
                  className="flex-1 py-2 text-xs font-semibold text-white bg-[#4B7BE5] hover:bg-[#3B6BD5] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  Verify Parent Consent
                </button>
              </div>
            </form>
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
