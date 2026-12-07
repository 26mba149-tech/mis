import React, { useState, useRef, useEffect } from 'react';
import { useGate } from '../context/GateContext';
import { formatTime24, formatDate } from '../utils/qrGenerator';
import {
  Camera,
  Search,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Clock,
  LogOut,
  LogIn,
  KeyRound,
  Eye,
  MessageSquareText,
} from 'lucide-react';
import { PassType, SameDayPass, MultiDayPass, VisitorPass } from '../types';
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

export const GuardPortal: React.FC = () => {
  const {
    currentUser,
    lookupPass,
    lookupPassFromServer,
    processGateAction,
    sameDayPasses,
    multiDayPasses,
    visitorPasses,
    gateLogs,
    simulatedTime,
    isCurfewActive,
    systemSettings,
  } = useGate();

  const [scanMode, setScanMode] = useState<'CODE' | 'CAMERA'>('CODE');
  const [otpInput, setOtpInput] = useState('');
  const [guardNote, setGuardNote] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);

  const [activeResult, setActiveResult] = useState<{
    passType: PassType;
    pass: SameDayPass | MultiDayPass | VisitorPass;
  } | null>(null);

  const [actionFeedback, setActionFeedback] = useState<{
    success: boolean;
    isLate?: boolean;
    fineApplied?: number;
    message: string;
  } | null>(null);

  const [previewPass, setPreviewPass] = useState<{
    passType: PassType;
    pass: SameDayPass | MultiDayPass | VisitorPass;
  } | null>(null);

  // Keep activeResult synchronized when pass arrays update
  useEffect(() => {
    if (!activeResult) return;
    const { passType, pass } = activeResult;
    const latest =
      passType === 'SAME_DAY'
        ? sameDayPasses.find(p => p.id === pass.id)
        : passType === 'MULTI_DAY'
        ? multiDayPasses.find(p => p.id === pass.id)
        : visitorPasses.find(p => p.id === pass.id);
    if (latest && latest !== pass) {
      setActiveResult({ passType, pass: latest });
    }
  }, [sameDayPasses, multiDayPasses, visitorPasses, activeResult]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const startCamera = async () => {
    setCameraError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera device access not supported in this browser frame.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        setCameraActive(true);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Camera permission denied or camera unavailable.';
      setCameraError(msg);
      setCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
      setCameraActive(false);
    }
  };

  useEffect(() => {
    if (scanMode === 'CAMERA') {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [scanMode]);

  const handleVerifyCode = async (codeToVerify?: string) => {
    setSearchError(null);
    setActionFeedback(null);
    const targetCode = codeToVerify || otpInput;
    let res = lookupPass(targetCode);
    if (!res.found) {
      res = await lookupPassFromServer(targetCode);
    }

    if (res.found && res.passType && res.passData) {
      setActiveResult({
        passType: res.passType,
        pass: res.passData,
      });
      if (codeToVerify) setOtpInput(codeToVerify);
    } else {
      setActiveResult(null);
      setSearchError(res.message || 'Pass not found.');
    }
  };

  const handleExecute = (action: 'EXIT' | 'ENTRY') => {
    if (!activeResult) return;
    const baseNote = `Verified by Officer ${currentUser?.name || 'Gate Guard'}`;
    const fullNote = guardNote.trim() ? `${baseNote} — ${guardNote.trim()}` : baseNote;
    const outcome = processGateAction(
      activeResult.pass.id,
      activeResult.passType,
      action,
      fullNote
    );

    setActionFeedback(outcome);
    setGuardNote('');

    setTimeout(() => {
      const refreshed = lookupPass(activeResult.pass.passCode);
      if (refreshed.found && refreshed.passType && refreshed.passData) {
        setActiveResult({
          passType: refreshed.passType,
          pass: refreshed.passData,
        });
      }
    }, 100);
  };

  const activeSameDay = sameDayPasses.find(p => p.status === 'APPROVED' || p.status === 'OUT');
  const activeMultiDay = multiDayPasses.find(p => p.status === 'APPROVED' || p.status === 'OUT');
  const activeVisitor = visitorPasses.find(p => p.status === 'APPROVED' || p.status === 'IN_CAMPUS');

  if (!currentUser) return null;

  const curfewLabel = formatCurfewLabel(systemSettings.curfewTime);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Guard Station Header */}
      <div className="bg-[#171A20] border border-[#2B303C] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-[#4B7BE5]/15 border border-[#4B7BE5]/35 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-[#86A9FF]" />
          </div>
          <div>
            <h1 className="text-base font-bold text-[#F2F4F8]">Main Campus Security Terminal</h1>
            <div className="text-xs text-[#A6B0C0] flex items-center gap-2 mt-0.5">
              <span>Gate Officer: {currentUser.name}</span>
              <span aria-hidden="true" className="text-[#6F7889]">·</span>
              <span>Gate 1 (North Entrance)</span>
            </div>
          </div>
        </div>

        {/* Curfew Status */}
        <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#1F232B] border border-[#2B303C] text-xs">
          <Clock className="w-4 h-4 text-[#A6B0C0]" />
          <span className="font-mono tabular-nums text-[#F2F4F8]">
            {simulatedTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          {isCurfewActive ? (
            <span className="text-[10px] font-bold text-[#FF8A92] uppercase tracking-wide px-1.5 py-0.5 bg-[#E2525C]/15 rounded border border-[#E2525C]/35">
              Curfew Enforced (&gt;{curfewLabel})
            </span>
          ) : (
            <span className="text-[10px] text-[#7CE5C3] font-medium">Standard Mobility</span>
          )}
        </div>
      </div>

      {/* Verification Input Hub (Camera vs Keypad OTP) */}
      <div className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#2B303C]">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#A6B0C0]">
            Verification Mode
          </span>

          <div className="flex items-center gap-1 p-1 bg-[#1F232B] border border-[#2B303C] rounded-lg">
            <button
              type="button"
              onClick={() => setScanMode('CODE')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
                scanMode === 'CODE'
                  ? 'bg-[#4B7BE5] text-white'
                  : 'text-[#A6B0C0] hover:text-[#F2F4F8]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              6-Digit OTP Keypad
            </button>
            <button
              type="button"
              onClick={() => setScanMode('CAMERA')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
                scanMode === 'CAMERA'
                  ? 'bg-[#4B7BE5] text-white'
                  : 'text-[#A6B0C0] hover:text-[#F2F4F8]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Live Camera Scanner
            </button>
          </div>
        </div>

        {/* MODE A: 6-DIGIT CODE INPUT */}
        {scanMode === 'CODE' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <input
                  type="text"
                  maxLength={6}
                  placeholder="Enter 6-digit pass code (e.g. 739201)"
                  value={otpInput}
                  onChange={e => setOtpInput(e.target.value.replace(/\D/g, ''))}
                  onKeyDown={e => {
                    if (e.key === 'Enter') handleVerifyCode();
                  }}
                  className="w-full px-4 py-3 text-lg font-mono font-bold tracking-widest text-center sm:text-left rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
                />
              </div>
              <button
                type="button"
                onClick={() => handleVerifyCode()}
                className="py-3 px-6 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Search className="w-4 h-4" />
                Verify Pass Code
              </button>
            </div>

            {/* Quick 1-Click Test Triggers */}
            <div className="pt-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6F7889] block mb-2">
                Quick Test Sample Passes:
              </span>
              <div className="flex flex-wrap gap-2">
                {activeSameDay && (
                  <button
                    type="button"
                    onClick={() => handleVerifyCode(activeSameDay.passCode)}
                    className="px-2.5 py-1 text-xs bg-[#1F232B] hover:bg-[#262B35] text-[#F2F4F8] rounded border border-[#2B303C] font-mono cursor-pointer"
                  >
                    Same-Day #{activeSameDay.passCode} ({activeSameDay.status})
                  </button>
                )}
                {activeMultiDay && (
                  <button
                    type="button"
                    onClick={() => handleVerifyCode(activeMultiDay.passCode)}
                    className="px-2.5 py-1 text-xs bg-[#1F232B] hover:bg-[#262B35] text-[#F2F4F8] rounded border border-[#2B303C] font-mono cursor-pointer"
                  >
                    Leave #{activeMultiDay.passCode} ({activeMultiDay.status})
                  </button>
                )}
                {activeVisitor && (
                  <button
                    type="button"
                    onClick={() => handleVerifyCode(activeVisitor.passCode)}
                    className="px-2.5 py-1 text-xs bg-[#1F232B] hover:bg-[#262B35] text-[#F2F4F8] rounded border border-[#2B303C] font-mono cursor-pointer"
                  >
                    Visitor #{activeVisitor.passCode} ({activeVisitor.status})
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* MODE B: CAMERA SCANNER */}
        {scanMode === 'CAMERA' && (
          <div className="space-y-4">
            <div className="relative aspect-video max-h-72 bg-[#101216] rounded-xl overflow-hidden flex items-center justify-center border border-[#2B303C]">
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted
                className="w-full h-full object-cover"
              />

              {/* Viewfinder crosshairs */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-48 h-48 border-2 border-[#4B7BE5]/70 rounded-2xl relative">
                  <div className="absolute top-0 left-0 w-4 h-4 border-t-4 border-l-4 border-[#4B7BE5] -mt-0.5 -ml-0.5" />
                  <div className="absolute top-0 right-0 w-4 h-4 border-t-4 border-r-4 border-[#4B7BE5] -mt-0.5 -mr-0.5" />
                  <div className="absolute bottom-0 left-0 w-4 h-4 border-b-4 border-l-4 border-[#4B7BE5] -mb-0.5 -ml-0.5" />
                  <div className="absolute bottom-0 right-0 w-4 h-4 border-b-4 border-r-4 border-[#4B7BE5] -mb-0.5 -mr-0.5" />
                </div>
              </div>

              {!cameraActive && (
                <div className="absolute inset-0 bg-[#101216]/90 flex flex-col items-center justify-center p-4 text-center text-xs text-[#A6B0C0]">
                  <Camera className="w-8 h-8 text-[#6F7889] mb-2" />
                  <div className="font-semibold text-[#F2F4F8]">Camera Viewfinder Ready</div>
                  <div className="text-[#A6B0C0] mt-1 max-w-xs">
                    {cameraError || 'Hold pass QR code inside the bounding box, or click a quick sample below.'}
                  </div>
                  <button
                    type="button"
                    onClick={startCamera}
                    className="mt-3 px-3.5 py-1.5 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white rounded-lg font-medium text-xs cursor-pointer"
                  >
                    Initialize Camera Feed
                  </button>
                </div>
              )}
            </div>

            {/* Simulated scan triggers */}
            <div className="text-center">
              <span className="text-[11px] text-[#6F7889] block mb-1.5">
                Simulate QR Code Detection:
              </span>
              <div className="flex flex-wrap justify-center gap-2">
                {activeSameDay && (
                  <button
                    type="button"
                    onClick={() => handleVerifyCode(activeSameDay.passCode)}
                    className="px-3 py-1 text-xs bg-[#1F232B] hover:bg-[#262B35] text-[#F2F4F8] border border-[#2B303C] rounded font-mono cursor-pointer"
                  >
                    Scan Same-Day Pass
                  </button>
                )}
                {activeVisitor && (
                  <button
                    type="button"
                    onClick={() => handleVerifyCode(activeVisitor.passCode)}
                    className="px-3 py-1 text-xs bg-[#1F232B] hover:bg-[#262B35] text-[#F2F4F8] border border-[#2B303C] rounded font-mono cursor-pointer"
                  >
                    Scan Visitor Pass
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {searchError && (
          <div className="p-3 bg-[#E2525C]/15 border border-[#E2525C]/40 text-[#FF8A92] text-xs rounded-lg flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{searchError}</span>
          </div>
        )}
      </div>

      {/* VERIFIED PASS IDENTITY CARD & ONE-CLICK ACTIONS */}
      {activeResult && (
        <div className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6 space-y-5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#2B303C]">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-[#4B7BE5]/15 border border-[#4B7BE5]/40 text-[#86A9FF] font-bold flex items-center justify-center text-lg">
                {'studentName' in activeResult.pass
                  ? activeResult.pass.studentName.charAt(0)
                  : activeResult.pass.visitorName.charAt(0)}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-[#F2F4F8]">
                    {'studentName' in activeResult.pass
                      ? activeResult.pass.studentName
                      : activeResult.pass.visitorName}
                  </h2>
                  <span className="text-xs font-mono font-medium text-[#A6B0C0] bg-[#1F232B] border border-[#2B303C] px-2 py-0.5 rounded">
                    {'studentCode' in activeResult.pass
                      ? activeResult.pass.studentCode
                      : activeResult.pass.relationship}
                  </span>
                </div>
                <div className="text-xs text-[#A6B0C0] mt-0.5">
                  {'department' in activeResult.pass
                    ? `${activeResult.pass.department} · ${activeResult.pass.hostelRoom}`
                    : `Host: ${activeResult.pass.hostStudentName} (${activeResult.pass.hostRoom})`}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setPreviewPass(activeResult)}
                className="text-xs font-semibold px-2.5 py-1.5 rounded-md border border-[#2B303C] bg-[#1F232B] hover:bg-[#262B35] text-[#F2F4F8] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-[#86A9FF]" />
                <span>Preview Official Pass</span>
              </button>
              <span
                className={`text-xs font-mono font-bold px-2.5 py-1 rounded-md border ${
                  activeResult.pass.status === 'APPROVED'
                    ? 'bg-[#2FB68D]/15 text-[#7CE5C3] border-[#2FB68D]/35'
                    : activeResult.pass.status === 'OUT'
                    ? 'bg-[#4B7BE5]/15 text-[#86A9FF] border-[#4B7BE5]/35'
                    : activeResult.pass.status === 'IN_CAMPUS'
                    ? 'bg-[#FF6F61]/15 text-[#FFA69D] border-[#FF6F61]/35'
                    : activeResult.pass.status === 'LATE_RETURN'
                    ? 'bg-[#E2525C]/15 text-[#FF8A92] border-[#E2525C]/35'
                    : 'bg-[#1F232B] text-[#A6B0C0] border-[#2B303C]'
                }`}
              >
                STATUS: {activeResult.pass.status}
              </span>
            </div>
          </div>

          <CountdownBadge
            passType={activeResult.passType}
            pass={activeResult.pass}
            variant="banner"
          />

          {/* Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#1F232B] p-4 rounded-lg border border-[#2B303C]">
            <div>
              <span className="text-[#6F7889]">Pass Type:</span>
              <div className="font-semibold text-[#F2F4F8] mt-0.5">
                {activeResult.passType.replace('_', ' ')}
              </div>
            </div>
            <div>
              <span className="text-[#6F7889]">Pass OTP Code:</span>
              <div className="font-mono font-bold text-[#F2F4F8] mt-0.5">
                #{activeResult.pass.passCode}
              </div>
            </div>
            <div>
              <span className="text-[#6F7889]">Reason / Purpose:</span>
              <div className="text-[#D4DCEB] mt-0.5">
                {'reason' in activeResult.pass ? activeResult.pass.reason : activeResult.pass.purpose}
              </div>
            </div>
            <div>
              <span className="text-[#6F7889]">Curfew / Schedule:</span>
              <div className="font-mono text-[#F2F4F8] mt-0.5">
                {'expectedReturnTime' in activeResult.pass
                  ? `Curfew: ${curfewLabel} (${activeResult.pass.expectedReturnTime})`
                  : 'arrivalScheduled' in activeResult.pass
                  ? formatDate(activeResult.pass.arrivalScheduled)
                  : formatDate(activeResult.pass.returnDate)}
              </div>
            </div>
          </div>

          {/* Department Remarks */}
          {'approvalNotes' in activeResult.pass &&
            (activeResult.pass.approvalNotes || activeResult.pass.approvedBy) && (
              <div className="bg-[#4B7BE5]/10 border border-[#4B7BE5]/30 rounded-lg p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between text-[#F2F4F8] font-semibold">
                  <span className="flex items-center gap-1.5">
                    <MessageSquareText className="w-3.5 h-3.5 text-[#86A9FF]" />
                    <span>Department Remarks</span>
                  </span>
                  {activeResult.pass.reviewedAt && (
                    <span className="font-mono text-[10px] text-[#A6B0C0]">
                      {activeResult.pass.reviewedAt}
                    </span>
                  )}
                </div>
                {activeResult.pass.approvalNotes && (
                  <p className="text-[#D4DCEB]">{activeResult.pass.approvalNotes}</p>
                )}
                {activeResult.pass.approvedBy && (
                  <div className="text-[11px] text-[#A6B0C0]">
                    Reviewed by {activeResult.pass.approvedBy}
                  </div>
                )}
              </div>
            )}

          {systemSettings.allowGuardManualOverride && (
            <div>
              <label className="block text-[11px] font-medium text-[#A6B0C0] mb-1">
                Officer Gate Log Note (Optional)
              </label>
              <input
                type="text"
                value={guardNote}
                onChange={e => setGuardNote(e.target.value)}
                placeholder="e.g., Physical ID checked at North Gate"
                className="w-full px-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5]"
              />
            </div>
          )}

          {/* Action Feedback Banner */}
          {actionFeedback && (
            <div
              className={`p-4 rounded-lg border text-xs flex items-center gap-2.5 ${
                actionFeedback.isLate
                  ? 'bg-[#E2525C]/15 border-[#E2525C]/40 text-[#FF8A92]'
                  : 'bg-[#2FB68D]/15 border-[#2FB68D]/40 text-[#7CE5C3]'
              }`}
            >
              {actionFeedback.isLate ? (
                <AlertTriangle className="w-5 h-5 shrink-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 shrink-0" />
              )}
              <div>
                <div className="font-bold text-[#F2F4F8]">
                  {actionFeedback.isLate ? 'CURFEW VIOLATION RECORDED' : 'Movement Verified'}
                </div>
                <div>{actionFeedback.message}</div>
              </div>
            </div>
          )}

          {/* ACTION BUTTONS */}
          <div className="pt-1">
            {activeResult.passType === 'VISITOR' ? (
              <div className="flex gap-3">
                {activeResult.pass.status === 'APPROVED' && (
                  <button
                    type="button"
                    onClick={() => handleExecute('ENTRY')}
                    className="flex-1 py-3 px-4 bg-[#2FB68D] hover:bg-[#259F7A] text-[#101216] text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    Verify ID &amp; Grant Visitor Campus Entry
                  </button>
                )}
                {activeResult.pass.status === 'IN_CAMPUS' && (
                  <button
                    type="button"
                    onClick={() => handleExecute('EXIT')}
                    className="flex-1 py-3 px-4 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Log Visitor Campus Departure
                  </button>
                )}
              </div>
            ) : (
              <div className="flex gap-3">
                {activeResult.pass.status === 'APPROVED' && (
                  <button
                    type="button"
                    onClick={() => handleExecute('EXIT')}
                    className="flex-1 py-3 px-4 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Confirm Student EXIT (Status -&gt; OUT)
                  </button>
                )}

                {activeResult.pass.status === 'OUT' && (
                  <button
                    type="button"
                    onClick={() => handleExecute('ENTRY')}
                    className={`flex-1 py-3 px-4 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                      isCurfewActive
                        ? 'bg-[#E2525C] hover:bg-[#C9414B] text-white'
                        : 'bg-[#2FB68D] hover:bg-[#259F7A] text-[#101216]'
                    }`}
                  >
                    <LogIn className="w-4 h-4" />
                    {isCurfewActive
                      ? `Confirm Return (Curfew Late Entry & $${systemSettings.lateFineAmount} Fine)`
                      : 'Confirm Student RETURN (Status -> RETURNED)'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Recent Gate Logs */}
      <div className="bg-[#171A20] rounded-xl border border-[#2B303C] p-6">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A6B0C0] mb-3">
          Recent Gate Movement Audit Feed
        </h3>
        <div className="divide-y divide-[#2B303C] text-xs">
          {gateLogs.slice(0, 6).map(log => {
            const matchedPass =
              log.passType === 'SAME_DAY'
                ? sameDayPasses.find(p => p.id === log.passId || p.passCode === log.passCode)
                : log.passType === 'MULTI_DAY'
                ? multiDayPasses.find(p => p.id === log.passId || p.passCode === log.passCode)
                : visitorPasses.find(p => p.id === log.passId || p.passCode === log.passCode);

            return (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded shrink-0 ${
                      log.action === 'EXIT'
                        ? 'bg-[#4B7BE5]/15 text-[#86A9FF]'
                        : log.action === 'ENTRY'
                        ? 'bg-[#2FB68D]/15 text-[#7CE5C3]'
                        : 'bg-[#FF6F61]/15 text-[#FFA69D]'
                    }`}
                  >
                    {log.action}
                  </span>
                  <div className="truncate">
                    <span className="font-semibold text-[#F2F4F8]">{log.subjectName}</span>
                    <span className="text-[#6F7889] ml-1.5 font-mono text-[11px]">
                      ({log.subjectIdentifier})
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {log.isCurfewViolation && (
                    <span className="text-[10px] font-bold text-[#FF8A92] bg-[#E2525C]/15 border border-[#E2525C]/35 px-1.5 py-0.5 rounded">
                      Late Curfew Fine
                    </span>
                  )}
                  <span className="font-mono text-[11px] text-[#A6B0C0]">
                    {formatTime24(log.timestamp)}
                  </span>
                  {matchedPass && (
                    <button
                      type="button"
                      onClick={() => setPreviewPass({ passType: log.passType, pass: matchedPass })}
                      className="px-2 py-1 text-[11px] font-semibold text-[#F2F4F8] bg-[#1F232B] hover:bg-[#262B35] rounded border border-[#2B303C] inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3 h-3 text-[#86A9FF]" />
                      <span>Preview</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <GatePassPreviewModal
        passInfo={previewPass}
        onClose={() => setPreviewPass(null)}
      />
    </div>
  );
};
