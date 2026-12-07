import React, { useEffect } from 'react';
import { PassType, SameDayPass, MultiDayPass, VisitorPass } from '../types';
import { QRCodeSVG, formatDate, formatTime24 } from '../utils/qrGenerator';
import { useGate } from '../context/GateContext';
import { CountdownBadge } from './CountdownBadge';
import visitorIdFallbackImg from '../assets/images/visitor_govt_id_card_1796488518902.jpg';
import {
  ShieldCheck,
  Printer,
  X,
  MessageSquareText,
  CheckCircle2,
  QrCode,
  Phone,
  MapPin,
} from 'lucide-react';

export interface GatePassPreviewInfo {
  passType: PassType;
  pass: SameDayPass | MultiDayPass | VisitorPass;
}

interface GatePassPreviewModalProps {
  passInfo: GatePassPreviewInfo | null;
  onClose: () => void;
}

export const GatePassPreviewModal: React.FC<GatePassPreviewModalProps> = ({
  passInfo,
  onClose,
}) => {
  const { systemSettings } = useGate();

  useEffect(() => {
    if (!passInfo) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [passInfo, onClose]);

  if (!passInfo) return null;

  const { passType, pass } = passInfo;

  const isVisitor = passType === 'VISITOR';
  const visitorPass = isVisitor ? (pass as VisitorPass) : null;
  const studentPass = !isVisitor ? (pass as SameDayPass | MultiDayPass) : null;

  const subjectName = studentPass ? studentPass.studentName : visitorPass!.visitorName;
  const subjectSub = studentPass
    ? `${studentPass.studentCode} · ${studentPass.department} · ${studentPass.hostelRoom}`
    : `${visitorPass!.relationship} · Host: ${visitorPass!.hostStudentName} (${visitorPass!.hostRoom})`;
  const contactPhone = studentPass ? studentPass.phone : visitorPass!.visitorPhone;

  const approvalNotes = 'approvalNotes' in pass ? pass.approvalNotes : undefined;
  const approvedBy = 'approvedBy' in pass ? pass.approvedBy : undefined;
  const reviewedAt = 'reviewedAt' in pass ? pass.reviewedAt : undefined;

  const resolveVisitorProofSrc = (url?: string) => {
    if (!url || url.includes('visitor_govt_id_card') || url.includes('unsplash.com')) {
      return visitorIdFallbackImg;
    }
    return url;
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0A0C0F]/85 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Official IIMR Gate Pass Preview"
    >
      <div
        className="bg-[#171A20] rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-[#2B303C] my-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Top Control Bar */}
        <div className="px-5 py-3.5 bg-[#1F232B] border-b border-[#2B303C] flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[#A6B0C0]">
            Official Gate Pass Preview
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-2.5 py-1 rounded-md bg-[#171A20] hover:bg-[#262B35] border border-[#2B303C] text-[#F2F4F8] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#4B7BE5]" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md bg-[#171A20] hover:bg-[#262B35] border border-[#2B303C] text-[#A6B0C0] hover:text-[#F2F4F8] transition-colors cursor-pointer"
              aria-label="Close Gate Pass Preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Credential Body */}
        <div className="p-5">
          <div className="bg-[#101216] rounded-xl border border-[#2B303C] overflow-hidden">
            {/* Crest Strip */}
            <div className="bg-[#1F232B] border-b border-[#2B303C] px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#4B7BE5] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold tracking-tight text-[#F2F4F8] truncate">
                    IIMR GatePass
                  </div>
                  <div className="text-[10px] text-[#A6B0C0] truncate">
                    {passType === 'SAME_DAY'
                      ? 'Official Same-Day Curfew Pass'
                      : passType === 'MULTI_DAY'
                      ? 'Official Multi-Day Leave Permit'
                      : 'Official Campus Visitor Permit'}
                  </div>
                </div>
              </div>
              <span
                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border shrink-0 ${
                  pass.status === 'APPROVED' || pass.status === 'RETURNED'
                    ? 'bg-[#2FB68D]/15 text-[#66D8B4] border-[#2FB68D]/35'
                    : pass.status === 'OUT' || pass.status === 'IN_CAMPUS'
                    ? 'bg-[#4B7BE5]/20 text-[#86A9FF] border-[#4B7BE5]/40'
                    : pass.status === 'LATE_RETURN' || pass.status === 'REJECTED'
                    ? 'bg-[#E2525C]/15 text-[#FF8A92] border-[#E2525C]/40'
                    : 'bg-[#E9B44C]/15 text-[#F4CA73] border-[#E9B44C]/35'
                }`}
              >
                {pass.status}
              </span>
            </div>

            <div className="p-5 space-y-4">
              {/* Subject Identity */}
              <div className="text-center border-b border-[#2B303C] pb-4">
                <div className="text-[10px] font-mono font-semibold uppercase tracking-widest text-[#86A9FF] mb-1">
                  Indian Institute of Management &amp; Research
                </div>
                <h3 className="font-display text-lg font-bold text-[#F2F4F8]">{subjectName}</h3>
                <p className="text-xs text-[#A6B0C0] mt-0.5">{subjectSub}</p>
                <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-mono text-[#6F7889]">
                  <Phone className="w-3 h-3" />
                  <span>{contactPhone}</span>
                  <span aria-hidden="true">·</span>
                  <span>ID: {pass.id}</span>
                </div>
              </div>

              {/* Scannable QR Token (Crisp light QR backing for scanner reliability) */}
              <div className="flex flex-col items-center justify-center py-1">
                <div className="p-3 bg-[#1F232B] rounded-xl border border-[#2B303C] flex flex-col items-center">
                  <div className="p-2 bg-white rounded-lg">
                    <QRCodeSVG
                      value={`IIMR-GATEPASS:${pass.passCode}:${pass.id}`}
                      size={140}
                    />
                  </div>
                  <div className="mt-2.5 flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-[#A6B0C0]">
                    <QrCode className="w-3 h-3 text-[#4B7BE5]" />
                    <span>Gate Scanner QR Token</span>
                  </div>
                </div>
                <div className="mt-3 text-center">
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-[#6F7889] block">
                    6-Digit Gate Verification Key
                  </span>
                  <span className="text-2xl font-mono font-bold tracking-widest text-[#F2F4F8] tabular-nums">
                    {pass.passCode.slice(0, 3)}-{pass.passCode.slice(3)}
                  </span>
                </div>
              </div>

              <CountdownBadge passType={passType} pass={pass} variant="banner" />

              {/* Timing & Details */}
              <div className="bg-[#171A20] rounded-lg border border-[#2B303C] p-3 text-xs space-y-1.5">
                {passType === 'SAME_DAY' && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-[#A6B0C0]">Valid Date:</span>
                      <span className="font-mono font-semibold text-[#F2F4F8]">
                        {formatDate((pass as SameDayPass).validDate)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#A6B0C0]">Expected Exit:</span>
                      <span className="font-mono font-semibold text-[#F2F4F8]">
                        {(pass as SameDayPass).expectedExitTime}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#A6B0C0]">Mandated Curfew:</span>
                      <span className="font-mono font-semibold text-[#FF8A92]">
                        {systemSettings.curfewTime} ({(pass as SameDayPass).expectedReturnTime})
                      </span>
                    </div>
                    {(pass as SameDayPass).actualExitAt && (
                      <div className="flex justify-between text-[#86A9FF]">
                        <span>Actual Gate Exit:</span>
                        <span className="font-mono font-semibold">
                          {formatTime24((pass as SameDayPass).actualExitAt!)}
                        </span>
                      </div>
                    )}
                    {(pass as SameDayPass).actualReturnAt && (
                      <div className="flex justify-between text-[#66D8B4]">
                        <span>Actual Gate Return:</span>
                        <span className="font-mono font-semibold">
                          {formatTime24((pass as SameDayPass).actualReturnAt!)}
                        </span>
                      </div>
                    )}
                  </>
                )}

                {passType === 'MULTI_DAY' && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-[#A6B0C0]">Departure:</span>
                      <span className="font-mono font-semibold text-[#F2F4F8]">
                        {formatDate((pass as MultiDayPass).departureDate)} ·{' '}
                        {formatTime24((pass as MultiDayPass).departureDate)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#A6B0C0]">Expected Return:</span>
                      <span className="font-mono font-semibold text-[#F2F4F8]">
                        {formatDate((pass as MultiDayPass).returnDate)} ·{' '}
                        {formatTime24((pass as MultiDayPass).returnDate)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#A6B0C0]">Parent Consent:</span>
                      <span
                        className={`font-semibold ${
                          (pass as MultiDayPass).parentVerified
                            ? 'text-[#66D8B4]'
                            : 'text-[#F4CA73]'
                        }`}
                      >
                        {(pass as MultiDayPass).parentVerified ? 'OTP Verified' : 'Pending OTP'}
                      </span>
                    </div>
                    <div className="pt-1.5 border-t border-[#2B303C]">
                      <span className="text-[#A6B0C0] flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#6F7889]" />
                        Destination:
                      </span>
                      <span className="text-[#F2F4F8] font-medium block mt-0.5">
                        {(pass as MultiDayPass).destinationAddress}
                      </span>
                    </div>
                  </>
                )}

                {passType === 'VISITOR' && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-[#A6B0C0]">Scheduled Arrival:</span>
                      <span className="font-mono font-semibold text-[#F2F4F8]">
                        {formatDate((pass as VisitorPass).arrivalScheduled)} ·{' '}
                        {formatTime24((pass as VisitorPass).arrivalScheduled)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#A6B0C0]">ID Proof Type:</span>
                      <span className="font-medium text-[#F2F4F8]">
                        {(pass as VisitorPass).idProofType}
                      </span>
                    </div>
                    <div className="pt-1.5">
                      <img
                        src={resolveVisitorProofSrc((pass as VisitorPass).idProofUrl)}
                        alt="Visitor Government ID Proof"
                        referrerPolicy="no-referrer"
                        className="w-full h-24 object-cover rounded border border-[#2B303C]"
                      />
                    </div>
                  </>
                )}

                <div className="pt-1.5 border-t border-[#2B303C]">
                  <span className="text-[#A6B0C0] block">Purpose / Reason:</span>
                  <span className="text-[#F2F4F8]">
                    {'reason' in pass ? pass.reason : (pass as VisitorPass).purpose}
                  </span>
                </div>
              </div>

              {(approvalNotes || approvedBy) && (
                <div className="bg-[#4B7BE5]/15 border border-[#4B7BE5]/35 rounded-lg p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between text-[#86A9FF] font-semibold">
                    <span className="flex items-center gap-1.5">
                      <MessageSquareText className="w-3.5 h-3.5" />
                      <span>Department Remarks</span>
                    </span>
                    {reviewedAt && <span className="font-mono text-[10px]">{reviewedAt}</span>}
                  </div>
                  {approvalNotes && <p className="text-[#F2F4F8]">{approvalNotes}</p>}
                  {approvedBy && (
                    <div className="text-[11px] text-[#A6B0C0] flex items-center gap-1 pt-0.5">
                      <CheckCircle2 className="w-3 h-3 text-[#2FB68D]" />
                      <span>Reviewed by {approvedBy}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
