import React, { useState } from 'react';
import { useGate } from '../context/GateContext';
import {
  ShieldCheck,
  Clock,
  Code2,
  Bell,
  ChevronDown,
  LogOut,
  Crown,
  ShieldAlert,
} from 'lucide-react';

interface NavbarProps {
  activeTab: 'student' | 'warden' | 'guard' | 'driver' | 'master';
  setActiveTab: (tab: 'student' | 'warden' | 'guard' | 'driver' | 'master') => void;
  onOpenDocs: () => void;
  onOpenNotifications: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenDocs,
  onOpenNotifications,
}) => {
  const {
    currentUser,
    logout,
    simulatedTime,
    setSimulatedTime,
    advanceSimulatedTime,
    resetSimulatedTime,
    isCurfewActive,
    notifications,
    systemSettings,
  } = useGate();

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isTimeMenuOpen, setIsTimeMenuOpen] = useState(false);

  const formattedTime = simulatedTime.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  const formattedDate = simulatedTime.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const unreadCount = notifications.length;

  return (
    <header className="sticky top-0 z-40 bg-[#14171D]/95 backdrop-blur-md border-b border-[#2B303C]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 h-16">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center text-white ${
                currentUser?.role === 'MASTER' ? 'bg-[#FF6F61] text-[#101216]' : 'bg-[#4B7BE5]'
              }`}
            >
              {currentUser?.role === 'MASTER' ? (
                <Crown className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <a
                href="#"
                onClick={e => e.preventDefault()}
                className="font-display text-lg font-bold tracking-tight text-[#F2F4F8] whitespace-nowrap block"
              >
                IIMR GatePass
              </a>
              <span className="text-[11px] text-[#6F7889] font-medium tracking-wide block -mt-1">
                Campus Outpass &amp; Gate Governance
              </span>
            </div>
          </div>

          {/* Zone 2: Isolated Role Indicator */}
          <div className="hidden md:flex items-center gap-2">
            {currentUser?.role === 'STUDENT' && (
              <div className="flex items-center gap-2 px-3 py-1 bg-[#171A20] rounded-md border border-[#2B303C] text-xs font-semibold text-[#F2F4F8] whitespace-nowrap">
                <span>Student Self-Service Portal</span>
                <span className="text-[11px] text-[#86A9FF] font-mono">
                  ({currentUser.studentId})
                </span>
              </div>
            )}
            {currentUser?.role === 'WARDEN' && (
              <div className="px-3 py-1 bg-[#171A20] rounded-md border border-[#E9B44C]/35 text-xs font-semibold text-[#F4CA73] whitespace-nowrap">
                Chief Warden &amp; Administration Hub
              </div>
            )}
            {currentUser?.role === 'GUARD' && (
              <div className="px-3 py-1 bg-[#171A20] rounded-md border border-[#2FB68D]/35 text-xs font-semibold text-[#66D8B4] whitespace-nowrap">
                Main Gate Security Terminal (Gate 1)
              </div>
            )}
            {currentUser?.role === 'DRIVER' && (
              <div className="px-3 py-1 bg-[#171A20] rounded-md border border-[#FF6F61]/35 text-xs font-semibold text-[#FF978D] whitespace-nowrap">
                Campus Shuttle Dispatch Console
              </div>
            )}
            {currentUser?.role === 'MASTER' && (
              <div className="px-3 py-1 bg-[#FF6F61]/15 rounded-md border border-[#FF6F61]/40 text-xs font-semibold text-[#FF978D] whitespace-nowrap flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5" />
                <span>Root Master Access Control</span>
              </div>
            )}

            {systemSettings.maintenanceReadOnlyMode && (
              <div className="px-2.5 py-1 bg-[#E2525C]/15 rounded-md border border-[#E2525C]/40 text-[11px] font-mono text-[#FF8A92] flex items-center gap-1 whitespace-nowrap">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>READ-ONLY LOCK</span>
              </div>
            )}
          </div>

          {/* Zone 3: Clock Simulator, Notifications, Schema, User Menu */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Live Clock & Curfew Simulator */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsTimeMenuOpen(!isTimeMenuOpen);
                  setIsUserMenuOpen(false);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  isCurfewActive
                    ? 'bg-[#E2525C]/15 text-[#FF8A92] border-[#E2525C]/40'
                    : 'bg-[#171A20] text-[#F2F4F8] border-[#2B303C] hover:border-[#394050]'
                }`}
                title="Live Campus Clock & Curfew Simulator"
              >
                <Clock className="w-3.5 h-3.5 shrink-0 text-[#4B7BE5]" />
                <span className="hidden xl:inline text-[#6F7889]">{formattedDate} ·</span>
                <span className="tabular-nums font-semibold">{formattedTime}</span>
                {isCurfewActive && (
                  <span className="text-[10px] uppercase font-bold text-[#FF8A92] tracking-wider">
                    Curfew
                  </span>
                )}
                <ChevronDown className="w-3 h-3 text-[#6F7889] ml-0.5" />
              </button>

              {isTimeMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-[#171A20] rounded-xl shadow-2xl border border-[#2B303C] p-3.5 z-50">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#2B303C]">
                    <span className="text-xs font-semibold text-[#F2F4F8]">
                      Curfew Clock Simulator
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        resetSimulatedTime();
                        setIsTimeMenuOpen(false);
                      }}
                      className="text-[11px] text-[#86A9FF] hover:underline cursor-pointer"
                    >
                      Reset Real Time
                    </button>
                  </div>
                  <p className="text-[11px] text-[#A6B0C0] mb-3 leading-relaxed">
                    Test {systemSettings.curfewTime} curfew countdowns and ${systemSettings.lateFineAmount} late penalties by warping the campus clock.
                  </p>
                  <div className="grid grid-cols-2 gap-2 mb-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date(simulatedTime);
                        d.setHours(14, 0, 0, 0);
                        setSimulatedTime(d);
                        setIsTimeMenuOpen(false);
                      }}
                      className="px-2.5 py-2 text-xs text-left bg-[#1F232B] hover:bg-[#262B35] text-[#F2F4F8] rounded-lg border border-[#2B303C] cursor-pointer"
                    >
                      <span className="block font-medium">Daytime (2:00 PM)</span>
                      <span className="text-[10px] text-[#6F7889]">Standard Pass Hours</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date(simulatedTime);
                        d.setHours(23, 20, 0, 0);
                        setSimulatedTime(d);
                        setIsTimeMenuOpen(false);
                      }}
                      className="px-2.5 py-2 text-xs text-left bg-[#E2525C]/15 hover:bg-[#E2525C]/25 text-[#FF8A92] rounded-lg border border-[#E2525C]/35 cursor-pointer"
                    >
                      <span className="block font-semibold">Curfew (11:20 PM)</span>
                      <span className="text-[10px]">
                        Triggers Overdue &amp; ${systemSettings.lateFineAmount} Fine
                      </span>
                    </button>
                  </div>
                  <div className="flex items-center justify-between pt-1 text-[11px] text-[#A6B0C0]">
                    <span>Jump Ahead:</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => advanceSimulatedTime(30)}
                        className="px-2 py-0.5 bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] rounded text-[#F2F4F8] font-mono text-xs cursor-pointer"
                      >
                        +30m
                      </button>
                      <button
                        type="button"
                        onClick={() => advanceSimulatedTime(120)}
                        className="px-2 py-0.5 bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] rounded text-[#F2F4F8] font-mono text-xs cursor-pointer"
                      >
                        +2h
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Notifications Button */}
            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative p-2 text-[#A6B0C0] hover:text-[#F2F4F8] hover:bg-[#1F232B] rounded-lg border border-transparent hover:border-[#2B303C] transition-colors cursor-pointer"
              title="Dispatched SMS & Email Logs"
              aria-label="View notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#FF6F61] rounded-full" />
              )}
            </button>

            {/* Architecture Blueprint Button */}
            <button
              type="button"
              onClick={onOpenDocs}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#A6B0C0] hover:text-[#F2F4F8] bg-[#171A20] hover:bg-[#1F232B] border border-[#2B303C] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              title="Inspect Database Schema & REST API Specifications"
            >
              <Code2 className="w-3.5 h-3.5 text-[#4B7BE5]" />
              <span className="hidden sm:inline">Schema &amp; APIs</span>
            </button>

            {/* User Profile & Sign Out Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsUserMenuOpen(!isUserMenuOpen);
                  setIsTimeMenuOpen(false);
                }}
                className="flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-lg bg-[#171A20] hover:bg-[#1F232B] border border-[#2B303C] text-left transition-colors cursor-pointer"
              >
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold uppercase ${
                    currentUser?.role === 'MASTER'
                      ? 'bg-[#FF6F61] text-[#101216]'
                      : 'bg-[#4B7BE5] text-white'
                  }`}
                >
                  {currentUser?.name.charAt(0) || 'U'}
                </div>
                <div className="hidden lg:block text-left">
                  <div className="text-xs font-semibold text-[#F2F4F8] leading-tight">
                    {currentUser?.name}
                  </div>
                  <div className="text-[10px] text-[#6F7889] leading-tight capitalize">
                    {currentUser?.role.toLowerCase()}
                  </div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[#6F7889]" />
              </button>

              {isUserMenuOpen && currentUser && (
                <div className="absolute right-0 mt-2 w-72 bg-[#171A20] rounded-xl shadow-2xl border border-[#2B303C] p-3.5 z-50">
                  <div className="pb-3 border-b border-[#2B303C]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#F2F4F8]">{currentUser.name}</span>
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#1F232B] text-[#86A9FF] font-semibold border border-[#2B303C]">
                        {currentUser.role}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#A6B0C0] mt-0.5">{currentUser.email}</div>
                    {currentUser.studentId && (
                      <div className="text-[11px] text-[#A6B0C0] mt-0.5">
                        Roll:{' '}
                        <span className="font-mono text-[#F2F4F8]">{currentUser.studentId}</span> ·{' '}
                        {currentUser.hostelBlock}
                      </div>
                    )}
                    {currentUser.department && !currentUser.studentId && (
                      <div className="text-[11px] text-[#A6B0C0] mt-0.5">
                        {currentUser.department}
                      </div>
                    )}
                  </div>

                  <div className="pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        void logout();
                        setIsUserMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-[#FF8A92] bg-[#E2525C]/15 hover:bg-[#E2525C]/25 rounded-lg border border-[#E2525C]/35 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out / Switch Account</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
