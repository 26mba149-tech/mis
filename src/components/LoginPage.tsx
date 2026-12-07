import React, { useState, useEffect } from 'react';
import { useGate } from '../context/GateContext';
import { UserRole } from '../types';
import campusGateImg from '../assets/images/campus_gate_architecture_1796488518711.jpg';
import {
  ShieldCheck,
  GraduationCap,
  Building,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Clock,
  Bus,
  Crown,
  Shield,
} from 'lucide-react';

interface LoginPageProps {
  onOpenDocs: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onOpenDocs }) => {
  const {
    allUsers,
    masterStatus,
    fetchMasterStatus,
    loginWithCredentials,
    claimMasterPasscode,
    demoLogin,
    simulatedTime,
    systemSettings,
  } = useGate();

  useEffect(() => {
    void fetchMasterStatus();
  }, [fetchMasterStatus]);

  const liveClockStr = `${simulatedTime.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })} · ${simulatedTime.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })}`;

  const [selectedRole, setSelectedRole] = useState<UserRole>('STUDENT');

  // Student form state
  const [studentIdentifier, setStudentIdentifier] = useState('CS2023-042');
  const [studentPhone, setStudentPhone] = useState('+91 98765 43210');
  const [studentOtp, setStudentOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [simulatedOtpCode, setSimulatedOtpCode] = useState('549120');

  // Warden form state
  const [wardenEmail, setWardenEmail] = useState('warden.jenkins@campus.edu');
  const [wardenPassword, setWardenPassword] = useState('admin');

  // Guard form state
  const [guardBadge, setGuardBadge] = useState('guard.vikram@campus.edu');
  const [guardPin, setGuardPin] = useState('1234');

  // Bus Driver form state
  const [driverIdentifier, setDriverIdentifier] = useState('driver.ramesh@campus.edu');
  const [driverPin, setDriverPin] = useState('4321');

  // Master Access Control form state
  const [masterEmail, setMasterEmail] = useState('master@campus.edu');
  const [masterPasscode, setMasterPasscode] = useState('');
  const [confirmMasterPasscode, setConfirmMasterPasscode] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const needsFirstRunClaim = !masterStatus.envConfigured && !masterStatus.claimed;

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (otpSent && studentOtp !== simulatedOtpCode) {
      setErrorMsg(`Invalid verification OTP. Enter ${simulatedOtpCode} to sign in.`);
      return;
    }
    setIsSubmitting(true);
    const res = await loginWithCredentials('STUDENT', studentIdentifier);
    setIsSubmitting(false);
    if (!res.ok) setErrorMsg(res.error || 'Unable to sign in.');
  };

  const handleSendOtp = () => {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setSimulatedOtpCode(code);
    setOtpSent(true);
    setStudentOtp(code);
  };

  const handleWardenLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);
    const res = await loginWithCredentials('WARDEN', wardenEmail, wardenPassword);
    setIsSubmitting(false);
    if (!res.ok) setErrorMsg(res.error || 'Invalid warden credentials.');
  };

  const handleGuardLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);
    const res = await loginWithCredentials('GUARD', guardBadge, guardPin);
    setIsSubmitting(false);
    if (!res.ok) setErrorMsg(res.error || 'Invalid gate officer PIN.');
  };

  const handleDriverLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);
    const res = await loginWithCredentials('DRIVER', driverIdentifier, driverPin);
    setIsSubmitting(false);
    if (!res.ok) setErrorMsg(res.error || 'Invalid driver dispatch PIN.');
  };

  const handleMasterLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (needsFirstRunClaim) {
      if (masterPasscode.trim().length < 6) {
        setErrorMsg('Master Access passcode must be at least 6 characters.');
        return;
      }
      if (masterPasscode !== confirmMasterPasscode) {
        setErrorMsg('Passcode confirmation does not match.');
        return;
      }
      setIsSubmitting(true);
      const res = await claimMasterPasscode(masterEmail, masterPasscode);
      setIsSubmitting(false);
      if (!res.ok) setErrorMsg(res.error || 'Could not initialize Master Access.');
      return;
    }

    setIsSubmitting(true);
    const res = await loginWithCredentials('MASTER', masterEmail, masterPasscode);
    setIsSubmitting(false);
    if (!res.ok) setErrorMsg(res.error || 'Invalid Master Access credentials.');
  };

  const handleDemoClick = async (userId?: string) => {
    if (!userId) return;
    setErrorMsg(null);
    setIsSubmitting(true);
    const res = await demoLogin(userId);
    setIsSubmitting(false);
    if (!res.ok) setErrorMsg(res.error || 'Demo sign-in blocked.');
  };

  const demoStudent =
    allUsers.find(u => u.id === 'user-student-1') ||
    allUsers.find(u => u.role === 'STUDENT' && u.isActive !== false);
  const demoWarden = allUsers.find(u => u.role === 'WARDEN' && u.isActive !== false);
  const demoGuard = allUsers.find(u => u.role === 'GUARD' && u.isActive !== false);
  const demoDriver = allUsers.find(u => u.role === 'DRIVER' && u.isActive !== false);

  return (
    <div className="min-h-screen bg-[#101216] text-[#F2F4F8] flex flex-col justify-between">
      {/* Top Minimalist Header */}
      <header className="border-b border-[#2B303C] bg-[#14171D]/90 backdrop-blur-md py-3.5 px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#4B7BE5] flex items-center justify-center text-white">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-display text-base font-bold tracking-tight text-[#F2F4F8] block">
                IIMR GatePass
              </span>
              <span className="text-[11px] text-[#A6B0C0] -mt-0.5 block">
                Campus Mobility, Curfew &amp; Master Governance
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 text-xs font-mono tabular-nums text-[#A6B0C0] bg-[#171A20] px-3 py-1.5 rounded-lg border border-[#2B303C]">
              <Clock className="w-3.5 h-3.5 text-[#4B7BE5]" />
              <span>{liveClockStr}</span>
            </div>
            <button
              type="button"
              onClick={onOpenDocs}
              className="text-xs text-[#A6B0C0] hover:text-[#F2F4F8] underline transition-colors cursor-pointer"
            >
              Schema &amp; APIs
            </button>
          </div>
        </div>
      </header>

      {/* Split Editorial Showcase + Auth Terminal */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Architectural Hero Panel */}
          <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#2B303C] bg-[#171A20] flex flex-col justify-between min-h-[280px] lg:min-h-[600px]">
            <img
              src={campusGateImg}
              alt="IIMR Smart Campus Security Gatehouse"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#101216] via-[#101216]/75 to-[#101216]/35" />

            <div className="relative z-10 p-6 flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-widest text-[#86A9FF] bg-[#101216]/80 border border-[#2B303C] px-2.5 py-1 rounded">
                IIMR Smart Campus Gate 1
              </span>
              <span className="text-[11px] font-mono text-[#A6B0C0] bg-[#101216]/80 border border-[#2B303C] px-2.5 py-1 rounded">
                Curfew {systemSettings.curfewTime}
              </span>
            </div>

            <div className="relative z-10 p-6 space-y-5">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F2F4F8] leading-tight">
                  Unified Outpass, Gate Security &amp; Shuttle Demand Engine
                </h1>
                <p className="text-xs sm:text-sm text-[#A6B0C0] mt-2 leading-relaxed">
                  Real-time server-enforced passes, live QR verification, predictive bus stop headcounts, and Master RBAC telemetry in one role-isolated platform.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-[#2B303C]/80">
                <div className="bg-[#171A20]/90 border border-[#2B303C] rounded-lg p-3">
                  <div className="text-[10px] font-mono uppercase text-[#6F7889]">Penalty</div>
                  <div className="text-sm font-mono font-bold text-[#F2F4F8] mt-0.5 tabular-nums">
                    ${systemSettings.lateFineAmount} Flat
                  </div>
                </div>
                <div className="bg-[#171A20]/90 border border-[#2B303C] rounded-lg p-3">
                  <div className="text-[10px] font-mono uppercase text-[#6F7889]">Strikes</div>
                  <div className="text-sm font-mono font-bold text-[#E9B44C] mt-0.5 tabular-nums">
                    {systemSettings.maxStrikes}-Tier Cap
                  </div>
                </div>
                <div className="bg-[#171A20]/90 border border-[#2B303C] rounded-lg p-3">
                  <div className="text-[10px] font-mono uppercase text-[#6F7889]">Accounts</div>
                  <div className="text-sm font-mono font-bold text-[#2FB68D] mt-0.5 tabular-nums">
                    {allUsers.length} Roster
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Role Authentication Console */}
          <div className="lg:col-span-7 bg-[#171A20] border border-[#2B303C] rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="mb-5">
                <h2 className="font-display text-xl font-bold text-[#F2F4F8]">
                  Role-Isolated Portal Sign-In
                </h2>
                <p className="text-xs text-[#A6B0C0] mt-1">
                  Select your institutional portal. Sessions use signed server tokens scoped strictly to your authorized role.
                </p>
              </div>

              {/* 5 Role Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1.5 bg-[#1F232B] rounded-xl mb-6 border border-[#2B303C]">
                {[
                  { role: 'STUDENT' as UserRole, label: 'Student', icon: GraduationCap },
                  { role: 'WARDEN' as UserRole, label: 'Warden', icon: Building },
                  { role: 'GUARD' as UserRole, label: 'Guard', icon: KeyRound },
                  { role: 'DRIVER' as UserRole, label: 'Driver', icon: Bus },
                  { role: 'MASTER' as UserRole, label: 'Master', icon: Crown },
                ].map(item => {
                  const Icon = item.icon;
                  const active = selectedRole === item.role;
                  return (
                    <button
                      key={item.role}
                      type="button"
                      onClick={() => {
                        setSelectedRole(item.role);
                        setErrorMsg(null);
                      }}
                      className={`py-2 px-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                        active
                          ? item.role === 'MASTER'
                            ? 'bg-[#FF6F61] text-[#101216]'
                            : 'bg-[#4B7BE5] text-white'
                          : 'text-[#A6B0C0] hover:text-[#F2F4F8]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* PORTAL 1: STUDENT */}
              {selectedRole === 'STUDENT' && (
                <form onSubmit={handleStudentLogin} className="space-y-4">
                  <div className="bg-[#1F232B] p-3 rounded-lg border border-[#2B303C] text-xs text-[#A6B0C0]">
                    <span className="font-semibold text-[#F2F4F8] block mb-0.5">
                      Student Self-Service Portal
                    </span>
                    Generate automated same-day passes, request multi-day leaves with guardian OTP consent, and reserve shuttle stops.
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[#A6B0C0] mb-1">
                        College Roll No. or Email
                      </label>
                      <div className="relative">
                        <GraduationCap className="w-4 h-4 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={studentIdentifier}
                          onChange={e => setStudentIdentifier(e.target.value)}
                          required
                          placeholder="CS2023-042"
                          className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5] font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#A6B0C0] mb-1">
                        Registered Mobile
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="tel"
                          value={studentPhone}
                          onChange={e => setStudentPhone(e.target.value)}
                          required
                          className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5] font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-[#A6B0C0]">
                        One-Time Password (Optional Verification)
                      </label>
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        className="text-[11px] text-[#86A9FF] hover:underline cursor-pointer"
                      >
                        {otpSent ? 'Resend OTP' : 'Send SMS OTP'}
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        maxLength={6}
                        value={studentOtp}
                        onChange={e => setStudentOtp(e.target.value)}
                        placeholder="Enter 6-digit OTP if dispatched"
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#4B7BE5] font-mono tracking-wider"
                      />
                    </div>
                    {otpSent && (
                      <div className="text-[11px] text-[#66D8B4] mt-1 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>
                          Simulated SMS OTP: <strong>{simulatedOtpCode}</strong>
                        </span>
                      </div>
                    )}
                  </div>

                  {errorMsg && (
                    <div className="p-3 bg-[#E2525C]/15 border border-[#E2525C]/40 text-[#FF8A92] text-xs rounded-lg flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <span>{isSubmitting ? 'Authenticating...' : 'Sign In to Student Portal'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}

              {/* PORTAL 2: WARDEN */}
              {selectedRole === 'WARDEN' && (
                <form onSubmit={handleWardenLogin} className="space-y-4">
                  <div className="bg-[#1F232B] p-3 rounded-lg border border-[#2B303C] text-xs text-[#A6B0C0]">
                    <span className="font-semibold text-[#F2F4F8] block mb-0.5">
                      Hostel Administration &amp; Warden Governance
                    </span>
                    Review multi-day leaves &amp; visitor IDs, inspect live occupancy, and resolve curfew defaulters.
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1">
                      Institutional Admin Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={wardenEmail}
                        onChange={e => setWardenEmail(e.target.value)}
                        required
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1">
                      Administrative Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        value={wardenPassword}
                        onChange={e => setWardenPassword(e.target.value)}
                        required
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5]"
                      />
                    </div>
                    <div className="text-[11px] text-[#6F7889] mt-1">
                      Default demo password: <code className="text-[#A6B0C0] font-mono">admin</code>
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="p-3 bg-[#E2525C]/15 border border-[#E2525C]/40 text-[#FF8A92] text-xs rounded-lg flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <span>{isSubmitting ? 'Authenticating...' : 'Sign In to Warden Console'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}

              {/* PORTAL 3: GUARD */}
              {selectedRole === 'GUARD' && (
                <form onSubmit={handleGuardLogin} className="space-y-4">
                  <div className="bg-[#1F232B] p-3 rounded-lg border border-[#2B303C] text-xs text-[#A6B0C0]">
                    <span className="font-semibold text-[#F2F4F8] block mb-0.5">
                      Physical Security &amp; Gate Scanner Terminal
                    </span>
                    Verify student/visitor passes via live camera QR scan or 6-digit OTP with curfew violation capture.
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1">
                      Gate Officer Email / ID
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={guardBadge}
                        onChange={e => setGuardBadge(e.target.value)}
                        required
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5] font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1">
                      Station Terminal PIN
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        maxLength={12}
                        value={guardPin}
                        onChange={e => setGuardPin(e.target.value)}
                        required
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5] font-mono tracking-widest"
                      />
                    </div>
                    <div className="text-[11px] text-[#6F7889] mt-1">
                      Default terminal PIN: <code className="text-[#A6B0C0] font-mono">1234</code>
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="p-3 bg-[#E2525C]/15 border border-[#E2525C]/40 text-[#FF8A92] text-xs rounded-lg flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <span>{isSubmitting ? 'Authenticating...' : 'Authorize Gate Terminal'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}

              {/* PORTAL 4: DRIVER */}
              {selectedRole === 'DRIVER' && (
                <form onSubmit={handleDriverLogin} className="space-y-4">
                  <div className="bg-[#1F232B] p-3 rounded-lg border border-[#2B303C] text-xs text-[#A6B0C0]">
                    <span className="font-semibold text-[#F2F4F8] block mb-0.5">
                      Campus Shuttle Dispatch &amp; Stop Demand Console
                    </span>
                    Dispatch pickup check-ins to outside students, inspect exact Stop A/B/C headcounts, and board riders via GatePass OTP.
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1">
                      Driver Email / Shuttle ID
                    </label>
                    <div className="relative">
                      <Bus className="w-4 h-4 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={driverIdentifier}
                        onChange={e => setDriverIdentifier(e.target.value)}
                        required
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5] font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1">
                      Driver Dispatch PIN
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        maxLength={12}
                        value={driverPin}
                        onChange={e => setDriverPin(e.target.value)}
                        required
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#4B7BE5] font-mono tracking-widest"
                      />
                    </div>
                    <div className="text-[11px] text-[#6F7889] mt-1">
                      Default shuttle PIN: <code className="text-[#A6B0C0] font-mono">4321</code>
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="p-3 bg-[#E2525C]/15 border border-[#E2525C]/40 text-[#FF8A92] text-xs rounded-lg flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 bg-[#4B7BE5] hover:bg-[#3B6BD5] text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <span>{isSubmitting ? 'Authenticating...' : 'Open Shuttle Driver Console'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}

              {/* PORTAL 5: MASTER ACCESS CONTROL */}
              {selectedRole === 'MASTER' && (
                <form onSubmit={handleMasterLogin} className="space-y-4">
                  <div className="bg-[#1F232B] p-3.5 rounded-lg border border-[#FF6F61]/35 text-xs text-[#A6B0C0]">
                    <div className="font-semibold text-[#FF978D] flex items-center gap-1.5 mb-0.5">
                      <Shield className="w-3.5 h-3.5" />
                      <span>
                        {needsFirstRunClaim
                          ? 'First-Run Master Passcode Setup Required'
                          : 'Master Access Control & Telemetry'}
                      </span>
                    </div>
                    {needsFirstRunClaim
                      ? 'No environment passcode detected. Claim root Master access by setting a secure passcode (6+ characters, stored salted-scrypt on backend).'
                      : 'Sign in with your Master email and passcode to manage RBAC accounts, curfew policies, analytics, and audit exports.'}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1">
                      Master Administrator Email
                    </label>
                    <div className="relative">
                      <Crown className="w-4 h-4 text-[#FF6F61] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={masterEmail}
                        onChange={e => setMasterEmail(e.target.value)}
                        required
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] focus:outline-none focus:border-[#FF6F61] font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#A6B0C0] mb-1">
                      {needsFirstRunClaim ? 'Create Master Access Passcode (Min 6 chars)' : 'Master Access Passcode'}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        value={masterPasscode}
                        onChange={e => setMasterPasscode(e.target.value)}
                        required
                        minLength={6}
                        placeholder="Enter high-entropy Master passcode"
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#FF6F61] font-mono"
                      />
                    </div>
                  </div>

                  {needsFirstRunClaim && (
                    <div>
                      <label className="block text-xs font-medium text-[#A6B0C0] mb-1">
                        Confirm Master Passcode
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#6F7889] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          value={confirmMasterPasscode}
                          onChange={e => setConfirmMasterPasscode(e.target.value)}
                          required
                          minLength={6}
                          placeholder="Re-enter Master passcode"
                          className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#1F232B] border border-[#2B303C] text-[#F2F4F8] placeholder-[#6F7889] focus:outline-none focus:border-[#FF6F61] font-mono"
                        />
                      </div>
                    </div>
                  )}

                  {errorMsg && (
                    <div className="p-3 bg-[#E2525C]/15 border border-[#E2525C]/40 text-[#FF8A92] text-xs rounded-lg flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 bg-[#FF6F61] hover:bg-[#EE5D50] text-[#101216] text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    <span>
                      {isSubmitting
                        ? 'Verifying...'
                        : needsFirstRunClaim
                        ? 'Activate & Enter Master Control'
                        : 'Unlock Master Control Portal'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}
            </div>

            {/* Instant 1-Click Non-Master Demo Switcher Strip */}
            <div className="mt-7 pt-5 border-t border-[#2B303C]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A6B0C0] flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-[#4B7BE5]" />
                  Instant 1-Click Demo Profiles (Non-Master)
                </span>
                <span className="text-[10px] font-mono text-[#6F7889]">
                  Master requires passcode
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={!demoStudent || isSubmitting}
                  onClick={() => void handleDemoClick(demoStudent?.id)}
                  className="p-2.5 rounded-lg bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] text-left transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div className="text-xs font-semibold text-[#F2F4F8]">
                    {demoStudent?.name || 'Aarav Sharma'}
                  </div>
                  <div className="text-[10px] text-[#A6B0C0]">
                    Student ({demoStudent?.studentId || 'CS2023-042'})
                  </div>
                  <div className="text-[10px] text-[#86A9FF] mt-1 font-medium">Student Portal</div>
                </button>

                <button
                  type="button"
                  disabled={!demoWarden || isSubmitting}
                  onClick={() => void handleDemoClick(demoWarden?.id)}
                  className="p-2.5 rounded-lg bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] text-left transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div className="text-xs font-semibold text-[#F2F4F8]">
                    {demoWarden?.name || 'Dr. Sarah Jenkins'}
                  </div>
                  <div className="text-[10px] text-[#A6B0C0]">Chief Warden</div>
                  <div className="text-[10px] text-[#F4CA73] mt-1 font-medium">Warden Hub</div>
                </button>

                <button
                  type="button"
                  disabled={!demoGuard || isSubmitting}
                  onClick={() => void handleDemoClick(demoGuard?.id)}
                  className="p-2.5 rounded-lg bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] text-left transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div className="text-xs font-semibold text-[#F2F4F8]">
                    {demoGuard?.name || 'Vikram Singh'}
                  </div>
                  <div className="text-[10px] text-[#A6B0C0]">Gate Officer</div>
                  <div className="text-[10px] text-[#66D8B4] mt-1 font-medium">Gate Scanner</div>
                </button>

                <button
                  type="button"
                  disabled={!demoDriver || isSubmitting}
                  onClick={() => void handleDemoClick(demoDriver?.id)}
                  className="p-2.5 rounded-lg bg-[#1F232B] hover:bg-[#262B35] border border-[#2B303C] text-left transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div className="text-xs font-semibold text-[#F2F4F8]">
                    {demoDriver?.name || 'Ramesh Verma'}
                  </div>
                  <div className="text-[10px] text-[#A6B0C0]">Bus Driver</div>
                  <div className="text-[10px] text-[#FF978D] mt-1 font-medium">Shuttle Console</div>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#2B303C] py-4 px-6 text-center text-xs text-[#6F7889]">
        IIMR GatePass · Dark Pantone Edition · Server-Backed RBAC &amp; Real-Time Telemetry
      </footer>
    </div>
  );
};
