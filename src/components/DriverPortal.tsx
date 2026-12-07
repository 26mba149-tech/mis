import React, { useState } from 'react';
import { useGate } from '../context/GateContext';
import { ShuttleStopConfig } from '../types';
import { formatTime24 } from '../utils/qrGenerator';
import {
  Bus,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Bell,
  KeyRound,
  ArrowRight,
  SkipForward,
  Phone,
  Plus,
  X,
  UserCheck,
} from 'lucide-react';

const DEFAULT_NEW_STOPS: ShuttleStopConfig[] = [
  {
    id: 'stop-a',
    code: 'Stop A',
    name: 'City Center & Magneto Mall',
    landmark: 'Main Porch Gate, GE Road',
    scheduledTime: '19:30',
    stopVolumeType: 'HIGH_VOLUME',
    status: 'UPCOMING',
  },
  {
    id: 'stop-b',
    code: 'Stop B',
    name: 'Telibandha Railway Chowk',
    landmark: 'Marine Drive Metro Pillar 14',
    scheduledTime: '19:55',
    stopVolumeType: 'LOW_VOLUME',
    status: 'UPCOMING',
  },
  {
    id: 'stop-c',
    code: 'Stop C',
    name: 'Naya Raipur Sector 24 Market',
    landmark: 'Central Plaza Bus Bay',
    scheduledTime: '20:15',
    stopVolumeType: 'LOW_VOLUME',
    status: 'UPCOMING',
  },
];

export const DriverPortal: React.FC = () => {
  const {
    currentUser,
    sameDayPasses,
    multiDayPasses,
    shuttleTrips,
    shuttleRegistrations,
    launchShuttleTrip,
    updateShuttleStopStatus,
    updateShuttleRegistrationStatus,
    boardStudentByPassCode,
    showToast,
  } = useGate();

  const [isLauncherOpen, setIsLauncherOpen] = useState(false);
  const [routeName, setRouteName] = useState('Late Evening Campus Return Shuttle');
  const [busNumber, setBusNumber] = useState('CG-04-IIMR-01');
  const [departureWindow, setDepartureWindow] = useState('20:30 - 21:30');
  const [draftStops, setDraftStops] = useState<ShuttleStopConfig[]>(DEFAULT_NEW_STOPS);

  const [boardOtpInput, setBoardOtpInput] = useState('');
  const [selectedBoardStopId, setSelectedBoardStopId] = useState<string>('');
  const [boardFeedback, setBoardFeedback] = useState<{ success: boolean; message: string } | null>(
    null
  );
  const [confirmSkipStopId, setConfirmSkipStopId] = useState<string | null>(null);

  if (!currentUser) return null;

  const outSameDay = sameDayPasses.filter(p => p.status === 'OUT');
  const outMultiDay = multiDayPasses.filter(p => p.status === 'OUT');
  const outStudentsMap = new Map<
    string,
    {
      studentId: string;
      studentName: string;
      studentCode: string;
      phone: string;
      passCode: string;
      passType: string;
      expectedReturn: string;
    }
  >();

  outSameDay.forEach(p => {
    outStudentsMap.set(p.studentId, {
      studentId: p.studentId,
      studentName: p.studentName,
      studentCode: p.studentCode,
      phone: p.phone,
      passCode: p.passCode,
      passType: 'Same-Day',
      expectedReturn: p.expectedReturnTime,
    });
  });

  outMultiDay.forEach(p => {
    if (!outStudentsMap.has(p.studentId)) {
      outStudentsMap.set(p.studentId, {
        studentId: p.studentId,
        studentName: p.studentName,
        studentCode: p.studentCode,
        phone: p.phone,
        passCode: p.passCode,
        passType: 'Multi-Day',
        expectedReturn: p.returnDate.slice(11, 16) || 'Scheduled',
      });
    }
  });

  const allOutStudents = Array.from(outStudentsMap.values());

  const activeTrip =
    shuttleTrips.find(t => t.status === 'OPEN' || t.status === 'IN_TRANSIT') || shuttleTrips[0];

  const tripRegistrations = activeTrip
    ? shuttleRegistrations.filter(r => r.tripId === activeTrip.id && r.status !== 'CANCELLED')
    : [];

  const registeredStudentIds = new Set(tripRegistrations.map(r => r.studentId));
  const unaccountedOutStudents = allOutStudents.filter(s => !registeredStudentIds.has(s.studentId));
  const boardedCount = tripRegistrations.filter(r => r.status === 'BOARDED').length;
  const waitingTotalCount = tripRegistrations.filter(r => r.status !== 'BOARDED').length;

  const stopsRequiredCount = activeTrip
    ? activeTrip.stops.filter(stop => {
        const stopRegs = tripRegistrations.filter(r => r.stopId === stop.id);
        return stopRegs.some(r => r.status !== 'BOARDED');
      }).length
    : 0;

  const effectiveBoardStopId =
    selectedBoardStopId ||
    activeTrip?.stops.find(s => s.status === 'ARRIVED')?.id ||
    activeTrip?.stops[0]?.id ||
    '';

  const handleLaunchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    launchShuttleTrip({
      routeName,
      busNumber,
      departureWindow,
      stops: draftStops.map(s => ({ ...s, status: 'UPCOMING', arrivedAt: undefined, departedAt: undefined })),
    });
    setIsLauncherOpen(false);
  };

  const handleBoardByOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip || !effectiveBoardStopId) return;
    setBoardFeedback(null);
    const outcome = await boardStudentByPassCode(activeTrip.id, effectiveBoardStopId, boardOtpInput);
    setBoardFeedback(outcome);
    if (outcome.success) {
      setBoardOtpInput('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Driver Terminal Banner */}
      <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-lg bg-[#4B7BE5]/15 border border-[#4B7BE5]/35 flex items-center justify-center shrink-0">
            <Bus className="w-5 h-5 text-[#86A9FF]" />
          </div>
          <div>
            <h1 className="text-base font-bold text-[#F2F4F8]">
              Campus Shuttle Dispatch &amp; Stop Demand Console
            </h1>
            <div className="text-xs text-[#A6B0C0] flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
              <span>Driver: {currentUser.name}</span>
              <span aria-hidden="true" className="text-[#6F7889]">·</span>
              <span className="font-mono text-[#F2F4F8]">{activeTrip?.busNumber || 'CG-04-IIMR-01'}</span>
              <span aria-hidden="true" className="text-[#6F7889]">·</span>
              <span>Synced with GatePass QR Outbound Roster</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsLauncherOpen(!isLauncherOpen)}
            className="px-4 py-2 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {isLauncherOpen ? <X className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            <span>{isLauncherOpen ? 'Close Trip Form' : 'Launch Stop Check-In & Notify'}</span>
          </button>
        </div>
      </div>

      {/* Trip Launcher Form */}
      {isLauncherOpen && (
        <form
          onSubmit={handleLaunchSubmit}
          className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6 space-y-5"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[#2B303C]">
            <div>
              <h2 className="text-sm font-bold text-[#F2F4F8]">
                Launch Pickup Check-In Notification
              </h2>
              <p className="text-xs text-[#A6B0C0] mt-0.5">
                Broadcasts a live stop &amp; arrival time selection prompt to all{' '}
                <strong className="font-mono tabular-nums text-[#F2F4F8]">{allOutStudents.length}</strong> students
                currently marked OUT on GatePass.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                Shuttle Route Name
              </label>
              <input
                type="text"
                value={routeName}
                onChange={e => setRouteName(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                Bus Registration Number
              </label>
              <input
                type="text"
                value={busNumber}
                onChange={e => setBusNumber(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A6B0C0] mb-1.5">
                Pickup Window
              </label>
              <input
                type="text"
                value={departureWindow}
                onChange={e => setDepartureWindow(e.target.value)}
                required
                placeholder="e.g., 20:30 - 21:30"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F2F4F8]">
                Configured Route Stops
              </span>
              <button
                type="button"
                onClick={() =>
                  setDraftStops(prev => [
                    ...prev,
                    {
                      id: `stop-${Date.now()}`,
                      code: `Stop ${String.fromCharCode(65 + prev.length)}`,
                      name: 'New Pickup Stop',
                      landmark: 'Main Road Junction',
                      scheduledTime: '20:30',
                      stopVolumeType: 'LOW_VOLUME',
                      status: 'UPCOMING',
                    },
                  ])
                }
                className="text-xs font-semibold text-[#86A9FF] hover:text-[#B4CAFF] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Stop</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {draftStops.map((stop, idx) => (
                <div
                  key={stop.id}
                  className="p-3 bg-[#1F232B] rounded-lg border border-[#2B303C] space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#F2F4F8]">{stop.code}</span>
                    <select
                      value={stop.stopVolumeType}
                      onChange={e => {
                        const val = e.target.value as 'HIGH_VOLUME' | 'LOW_VOLUME';
                        setDraftStops(prev =>
                          prev.map((s, i) => (i === idx ? { ...s, stopVolumeType: val } : s))
                        );
                      }}
                      className="text-[11px] bg-[#171A20] border border-[#2B303C] text-[#F2F4F8] rounded px-1.5 py-0.5"
                    >
                      <option value="HIGH_VOLUME" className="bg-[#171A20] text-[#F2F4F8]">High-Volume Stop</option>
                      <option value="LOW_VOLUME" className="bg-[#171A20] text-[#F2F4F8]">Low-Volume Stop</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={stop.name}
                    onChange={e =>
                      setDraftStops(prev =>
                        prev.map((s, i) => (i === idx ? { ...s, name: e.target.value } : s))
                      )
                    }
                    placeholder="Stop name"
                    className="w-full px-2.5 py-1.5 bg-[#171A20] rounded border border-[#2B303C] text-[#F2F4F8] text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={stop.landmark}
                      onChange={e =>
                        setDraftStops(prev =>
                          prev.map((s, i) => (i === idx ? { ...s, landmark: e.target.value } : s))
                        )
                      }
                      placeholder="Landmark"
                      className="px-2 py-1 bg-[#171A20] rounded border border-[#2B303C] text-[#F2F4F8] text-[11px]"
                    />
                    <input
                      type="time"
                      value={stop.scheduledTime}
                      onChange={e =>
                        setDraftStops(prev =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, scheduledTime: e.target.value } : s
                          )
                        )
                      }
                      className="px-2 py-1 bg-[#171A20] rounded border border-[#2B303C] text-[#F2F4F8] text-[11px] font-mono"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#2B303C]">
            <button
              type="button"
              onClick={() => setIsLauncherOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-[#F2F4F8] bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-[#4B7BE5] hover:bg-[#3B6BD5] rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Send Stop Form to {allOutStudents.length} Out-of-Campus Students</span>
            </button>
          </div>
        </form>
      )}

      {/* Supply vs Demand KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#171A20] p-5 rounded-xl border border-[#2B303C]">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#A6B0C0]">
            Students Outside (GatePass OUT)
          </div>
          <div className="text-2xl font-bold font-mono text-[#F2F4F8] mt-1.5 tabular-nums">
            {allOutStudents.length}
          </div>
          <div className="text-[11px] text-[#6F7889] mt-1">
            {unaccountedOutStudents.length} awaiting stop check-in
          </div>
        </div>

        <div className="bg-[#171A20] p-5 rounded-xl border border-[#2B303C]">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#A6B0C0]">
            Registered for Pickup
          </div>
          <div className="text-2xl font-bold font-mono text-[#86A9FF] mt-1.5 tabular-nums">
            {tripRegistrations.length}
          </div>
          <div className="text-[11px] text-[#6F7889] mt-1">
            Linked to active GatePass QR keys
          </div>
        </div>

        <div className="bg-[#171A20] p-5 rounded-xl border border-[#2B303C]">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#A6B0C0]">
            Boarded on Bus
          </div>
          <div className="text-2xl font-bold font-mono text-[#7CE5C3] mt-1.5 tabular-nums">
            {boardedCount} / {tripRegistrations.length}
          </div>
          <div className="text-[11px] text-[#6F7889] mt-1">
            {waitingTotalCount} still waiting across stops
          </div>
        </div>

        <div className="bg-[#171A20] p-5 rounded-xl border border-[#2B303C]">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#A6B0C0]">
            Stops With Waiting Demand
          </div>
          <div className="text-2xl font-bold font-mono text-[#F5D084] mt-1.5 tabular-nums">
            {stopsRequiredCount} / {activeTrip?.stops.length || 0}
          </div>
          <div className="text-[11px] text-[#6F7889] mt-1">
            Zero guesswork on skip vs wait decisions
          </div>
        </div>
      </div>

      {/* On-Bus GatePass OTP Check-In Bar */}
      {activeTrip && (
        <div className="bg-[#171A20] rounded-xl border border-[#2B303C] p-5 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#F2F4F8]">
                On-Bus GatePass Boarding Scanner
              </h2>
              <p className="text-xs text-[#A6B0C0]">
                Verify a boarding student using their 6-digit GatePass OTP/QR code so Stop A/B counts update live.
              </p>
            </div>
            <div className="text-xs text-[#A6B0C0] font-mono">
              {activeTrip.routeName} · {activeTrip.departureWindow}
            </div>
          </div>

          <form onSubmit={handleBoardByOtp} className="flex flex-col sm:flex-row gap-3">
            <select
              value={effectiveBoardStopId}
              onChange={e => setSelectedBoardStopId(e.target.value)}
              className="px-3 py-2.5 text-xs font-medium rounded-lg border border-[#2B303C] bg-[#1F232B] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5]"
            >
              {activeTrip.stops.map(s => (
                <option key={s.id} value={s.id} className="bg-[#171A20] text-[#F2F4F8]">
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
            <div className="relative flex-1">
              <KeyRound className="w-4 h-4 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                maxLength={6}
                value={boardOtpInput}
                onChange={e => setBoardOtpInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter student 6-digit GatePass OTP (e.g., 847312)"
                className="w-full pl-9 pr-4 py-2.5 text-xs font-mono font-bold tracking-wider rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#2FB68D] hover:bg-[#259F7A] text-[#101216] text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              <span>Verify &amp; Board Student</span>
            </button>
          </form>

          {boardFeedback && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                boardFeedback.success
                  ? 'bg-[#2FB68D]/15 border-[#2FB68D]/35 text-[#7CE5C3]'
                  : 'bg-[#E2525C]/15 border-[#E2525C]/35 text-[#FF8A92]'
              }`}
            >
              {boardFeedback.success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{boardFeedback.message}</span>
            </div>
          )}
        </div>
      )}

      {/* Stop-by-Stop Supply & Demand Manifest */}
      {activeTrip && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#F2F4F8]">
              Live Stop-by-Stop Supply &amp; Demand Board
            </h2>
            <span className="text-xs text-[#A6B0C0]">
              Trip Status: <strong className="font-mono text-[#F2F4F8]">{activeTrip.status}</strong>
            </span>
          </div>

          {activeTrip.stops.map(stop => {
            const stopRegs = tripRegistrations.filter(r => r.stopId === stop.id);
            const stopBoarded = stopRegs.filter(r => r.status === 'BOARDED').length;
            const stopWaiting = stopRegs.filter(r => r.status !== 'BOARDED').length;
            const allBoardedHere = stopRegs.length > 0 && stopWaiting === 0;
            const hasWaitingHere = stopWaiting > 0;
            const isZeroDemand = stopRegs.length === 0;

            return (
              <div
                key={stop.id}
                className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6 space-y-4"
              >
                {/* Stop Header */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#2B303C]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#A6B0C0] mb-1">
                      <span className="font-mono font-semibold text-[#86A9FF]">{stop.code}</span>
                      <span aria-hidden="true" className="text-[#6F7889]">·</span>
                      <span>
                        {stop.stopVolumeType === 'HIGH_VOLUME' ? 'High-Volume Stop' : 'Low-Volume Stop'}
                      </span>
                      <span aria-hidden="true" className="text-[#6F7889]">·</span>
                      <span className="font-mono tabular-nums">Scheduled {stop.scheduledTime}</span>
                      <span aria-hidden="true" className="text-[#6F7889]">·</span>
                      <span>Stop Status: <strong className="text-[#F2F4F8]">{stop.status}</strong></span>
                    </div>
                    <h3 className="text-base font-bold text-[#F2F4F8]">{stop.name}</h3>
                    <div className="text-xs text-[#A6B0C0] flex items-center gap-1.5 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-[#6F7889]" />
                      <span>{stop.landmark}</span>
                    </div>
                  </div>

                  {/* Live Stop Demand Counts */}
                  <div className="flex items-center gap-6 bg-[#1F232B] px-4 py-2.5 rounded-lg border border-[#2B303C]">
                    <div>
                      <div className="text-[11px] text-[#A6B0C0]">Registered</div>
                      <div className="text-lg font-mono font-bold text-[#F2F4F8] tabular-nums">
                        {stopRegs.length}
                      </div>
                    </div>
                    <div className="h-8 w-px bg-[#2B303C]" />
                    <div>
                      <div className="text-[11px] text-[#A6B0C0]">Boarded</div>
                      <div className="text-lg font-mono font-bold text-[#7CE5C3] tabular-nums">
                        {stopBoarded}
                      </div>
                    </div>
                    <div className="h-8 w-px bg-[#2B303C]" />
                    <div>
                      <div className="text-[11px] text-[#A6B0C0]">Waiting</div>
                      <div className="text-lg font-mono font-bold text-[#F5D084] tabular-nums">
                        {stopWaiting}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Actionable Driver Recommendation Banner */}
                <div
                  className={`p-3.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    allBoardedHere
                      ? 'bg-[#2FB68D]/10 border-[#2FB68D]/35 text-[#7CE5C3]'
                      : hasWaitingHere
                      ? 'bg-[#E9B44C]/10 border-[#E9B44C]/35 text-[#F5D084]'
                      : 'bg-[#1F232B] border-[#2B303C] text-[#A6B0C0]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {allBoardedHere ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : hasWaitingHere ? (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    ) : (
                      <SkipForward className="w-4 h-4 shrink-0" />
                    )}
                    <div>
                      <span className="font-bold text-[#F2F4F8]">
                        {allBoardedHere
                          ? `All ${stopBoarded} of ${stopRegs.length} registered students have boarded — Safe to depart ${stop.code} immediately`
                          : hasWaitingHere
                          ? `Mandatory Stop: ${stopWaiting} student(s) scheduled at ${stop.code} — Do not skip`
                          : `0 students registered for ${stop.code} — Safe to skip and save transit time`}
                      </span>
                      {allBoardedHere && (
                        <span className="block text-[11px] text-[#7CE5C3] mt-0.5">
                          No extra students registered here. Departing now saves 10–20 minutes of unnecessary waiting.
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Stop Dispatch Controls */}
                  <div className="flex items-center gap-2 shrink-0">
                    {stop.status === 'UPCOMING' && (
                      <button
                        type="button"
                        onClick={() => updateShuttleStopStatus(activeTrip.id, stop.id, 'ARRIVED')}
                        className="px-3 py-1.5 bg-[#171A20] hover:bg-[#262B35] text-[#F2F4F8] border border-[#2B303C] rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Mark Arrived
                      </button>
                    )}

                    {(stop.status === 'ARRIVED' || (stop.status === 'UPCOMING' && allBoardedHere)) && (
                      <button
                        type="button"
                        onClick={() => updateShuttleStopStatus(activeTrip.id, stop.id, 'DEPARTED')}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                          allBoardedHere
                            ? 'bg-[#2FB68D] hover:bg-[#259F7A] text-[#101216] font-bold'
                            : 'bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white'
                        }`}
                      >
                        <span>Depart {stop.code}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {stop.status === 'UPCOMING' && (
                      <>
                        {confirmSkipStopId === stop.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                updateShuttleStopStatus(activeTrip.id, stop.id, 'SKIPPED');
                                setConfirmSkipStopId(null);
                              }}
                              className="px-2.5 py-1.5 bg-[#E2525C] text-white rounded-md text-xs font-semibold cursor-pointer"
                            >
                              Confirm Skip ({stopWaiting} waiting)
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmSkipStopId(null)}
                              className="px-2 py-1.5 bg-[#171A20] border border-[#2B303C] text-[#F2F4F8] rounded-md text-xs cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (hasWaitingHere) {
                                setConfirmSkipStopId(stop.id);
                              } else {
                                updateShuttleStopStatus(activeTrip.id, stop.id, 'SKIPPED');
                              }
                            }}
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                              isZeroDemand
                                ? 'bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white border-[#4B7BE5]'
                                : 'bg-[#171A20] hover:bg-[#E2525C]/15 text-[#A6B0C0] hover:text-[#FF8A92] border-[#2B303C]'
                            }`}
                          >
                            Skip Stop
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Passenger Manifest for this Stop */}
                {stopRegs.length === 0 ? (
                  <div className="py-4 text-center text-xs text-[#6F7889] border border-dashed border-[#2B303C] rounded-lg">
                    No students from the GatePass OUT roster selected {stop.code}.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#2B303C] text-[#6F7889] font-semibold uppercase text-[10px]">
                          <th className="py-2 px-3">Student</th>
                          <th className="py-2 px-3">GatePass Key</th>
                          <th className="py-2 px-3">Pickup Time</th>
                          <th className="py-2 px-3">Contact</th>
                          <th className="py-2 px-3">Note</th>
                          <th className="py-2 px-3">Boarding Status</th>
                          <th className="py-2 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#2B303C]">
                        {stopRegs.map(reg => (
                          <tr key={reg.id} className="hover:bg-[#1F232B]/70 transition-colors">
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-[#F2F4F8]">{reg.studentName}</div>
                              <div className="font-mono text-[11px] text-[#6F7889]">{reg.studentCode}</div>
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-[#F2F4F8]">
                              #{reg.passCode}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-[#D4DCEB] tabular-nums">
                              {reg.expectedArrivalTime}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#A6B0C0]">{reg.phone}</td>
                            <td className="py-2.5 px-3 text-[#6F7889] max-w-xs truncate">
                              {reg.notes || '—'}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`font-mono text-[11px] font-semibold ${
                                  reg.status === 'BOARDED'
                                    ? 'text-[#7CE5C3]'
                                    : reg.status === 'AT_STOP'
                                    ? 'text-[#F5D084]'
                                    : 'text-[#86A9FF]'
                                }`}
                              >
                                {reg.status === 'BOARDED'
                                  ? `Boarded (${reg.boardedAt ? formatTime24(reg.boardedAt) : 'Yes'})`
                                  : reg.status === 'AT_STOP'
                                  ? 'Waiting at Stop'
                                  : 'Confirmed Pickup'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              {reg.status !== 'BOARDED' ? (
                                <button
                                  type="button"
                                  onClick={() => updateShuttleRegistrationStatus(reg.id, 'BOARDED')}
                                  className="px-3 py-1.5 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  Mark Boarded
                                </button>
                              ) : (
                                <span className="text-[11px] text-[#7CE5C3] font-semibold">
                                  Checked In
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
            );
          })}
        </div>
      )}

      {/* Outside-Campus Students Without Stop Registration */}
      <div className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#2B303C]">
          <div>
            <h3 className="text-sm font-bold text-[#F2F4F8]">
              Outside-Campus Students Without Bus Registration ({unaccountedOutStudents.length})
            </h3>
            <p className="text-xs text-[#A6B0C0] mt-0.5">
              Students marked OUT on GatePass who have not selected a shuttle stop yet (may be returning via own transport or later bus).
            </p>
          </div>
          {unaccountedOutStudents.length > 0 && (
            <button
              type="button"
              onClick={() =>
                showToast(
                  'Reminder Dispatched',
                  `Sent shuttle stop reminder to ${unaccountedOutStudents.length} unaccounted outside student(s).`,
                  'info'
                )
              }
              className="px-3 py-1.5 text-xs font-semibold text-[#F2F4F8] bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-[#86A9FF]" />
              <span>Ping Unregistered Students</span>
            </button>
          )}
        </div>

        {unaccountedOutStudents.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#7CE5C3] bg-[#2FB68D]/10 border border-[#2FB68D]/30 rounded-lg font-medium">
            100% of students currently OUT on GatePass are accounted for in the shuttle manifest.
          </div>
        ) : (
          <div className="divide-y divide-[#2B303C] text-xs">
            {unaccountedOutStudents.map(s => (
              <div key={s.studentId} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-semibold text-[#F2F4F8]">{s.studentName}</span>
                  <span className="text-[#6F7889] mx-1.5">·</span>
                  <span className="font-mono text-[#A6B0C0]">{s.studentCode}</span>
                  <span className="text-[#6F7889] mx-1.5">·</span>
                  <span className="font-mono text-[#86A9FF]">GatePass #{s.passCode}</span>
                </div>
                <div className="flex items-center gap-4 text-[#A6B0C0] font-mono">
                  <span>Return Target: {s.expectedReturn}</span>
                  <span className="flex items-center gap-1">
                    <Phone className="w-3 h-3 text-[#6F7889]" />
                    {s.phone}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
