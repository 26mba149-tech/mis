import React from 'react';
import { useGate } from '../context/GateContext';
import { PassType, SameDayPass, MultiDayPass, VisitorPass } from '../types';
import { Clock, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface CountdownBadgeProps {
  passType: PassType;
  pass: SameDayPass | MultiDayPass | VisitorPass;
  variant?: 'inline' | 'banner';
}

export function getPassDeadlineMs(
  passType: PassType,
  pass: SameDayPass | MultiDayPass | VisitorPass,
  curfewTime = '23:00'
): number {
  if (passType === 'SAME_DAY') {
    const sd = pass as SameDayPass;
    const [year, month, day] = sd.validDate.split('-').map(Number);
    const [curfewH, curfewM] = curfewTime.split(':').map(n => Number(n) || 0);
    const [retH, retM] = (sd.expectedReturnTime || curfewTime).split(':').map(n => Number(n) || 0);
    const retMinutes = retH * 60 + retM;
    const curfewMinutes = curfewH * 60 + curfewM;
    const cappedMinutes = Math.min(retMinutes, curfewMinutes);
    const targetH = Math.floor(cappedMinutes / 60);
    const targetM = cappedMinutes % 60;
    return new Date(year, month - 1, day, targetH, targetM, 0, 0).getTime();
  }
  if (passType === 'MULTI_DAY') {
    const md = pass as MultiDayPass;
    return new Date(md.returnDate).getTime();
  }
  const vis = pass as VisitorPass;
  return new Date(vis.arrivalScheduled).getTime() + 4 * 3600000;
}

export const CountdownBadge: React.FC<CountdownBadgeProps> = ({
  passType,
  pass,
  variant = 'inline',
}) => {
  const { simulatedTime, systemSettings } = useGate();

  const isClosed =
    pass.status === 'RETURNED' ||
    pass.status === 'DEPARTED' ||
    pass.status === 'REJECTED' ||
    pass.status === 'EXPIRED';

  if (isClosed) {
    const label =
      pass.status === 'RETURNED' || pass.status === 'DEPARTED'
        ? 'RETURNED & CLOSED'
        : pass.status;
    return (
      <div
        className={`flex items-center gap-1.5 font-mono font-semibold tabular-nums ${
          variant === 'banner'
            ? 'px-3 py-2 rounded-lg bg-[#2FB68D]/15 border border-[#2FB68D]/35 text-[#66D8B4] text-xs justify-center'
            : 'text-[11px] text-[#66D8B4]'
        }`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </div>
    );
  }

  const deadlineMs = getPassDeadlineMs(passType, pass, systemSettings.curfewTime);
  const diffMs = deadlineMs - simulatedTime.getTime();
  const isOverdue = diffMs <= 0;

  if (isOverdue) {
    return (
      <div
        className={`flex items-center gap-1.5 font-mono font-bold tabular-nums ${
          variant === 'banner'
            ? 'px-3 py-2 rounded-lg bg-[#E2525C]/15 border border-[#E2525C]/40 text-[#FF8A92] text-xs justify-center'
            : 'text-[11px] text-[#FF8A92]'
        }`}
      >
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>OVERDUE — REPORT TO MAIN GATE</span>
      </div>
    );
  }

  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const formatted =
    days > 0
      ? `${days}d ${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m left`
      : `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s left`;

  const isUrgent = totalSec <= 3600;

  return (
    <div
      className={`flex items-center gap-1.5 font-mono font-semibold tabular-nums ${
        variant === 'banner'
          ? `px-3 py-2 rounded-lg border text-xs justify-center ${
              isUrgent
                ? 'bg-[#E9B44C]/15 border-[#E9B44C]/40 text-[#F4CA73]'
                : 'bg-[#4B7BE5]/15 border-[#4B7BE5]/40 text-[#86A9FF]'
            }`
          : isUrgent
          ? 'text-[11px] text-[#F4CA73]'
          : 'text-[11px] text-[#86A9FF]'
      }`}
    >
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>{formatted}</span>
    </div>
  );
};
