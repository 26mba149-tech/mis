import React, { useState } from 'react';
import { GateProvider, useGate } from './context/GateContext';
import { Navbar } from './components/Navbar';
import { StudentPortal } from './components/StudentPortal';
import { WardenDashboard } from './components/WardenDashboard';
import { GuardPortal } from './components/GuardPortal';
import { DriverPortal } from './components/DriverPortal';
import { MasterControlPortal } from './components/MasterControlPortal';
import { LoginPage } from './components/LoginPage';
import { ArchitectureDocsModal } from './components/ArchitectureDocsModal';
import { NotificationDrawer } from './components/NotificationDrawer';
import { ToastContainer } from './components/ToastContainer';

const MainLayout: React.FC = () => {
  const { currentUser, systemSettings } = useGate();
  const [isDocsOpen, setIsDocsOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);

  if (!currentUser) {
    return (
      <>
        <LoginPage onOpenDocs={() => setIsDocsOpen(true)} />
        <ArchitectureDocsModal
          isOpen={isDocsOpen}
          onClose={() => setIsDocsOpen(false)}
        />
      </>
    );
  }

  const role = currentUser.role;

  return (
    <div className="min-h-screen bg-[#101216] flex flex-col text-[#F2F4F8] selection:bg-[#4B7BE5]/30 selection:text-[#F2F4F8]">
      <Navbar
        activeTab={
          role === 'MASTER'
            ? 'master'
            : role === 'STUDENT'
            ? 'student'
            : role === 'WARDEN'
            ? 'warden'
            : role === 'DRIVER'
            ? 'driver'
            : 'guard'
        }
        setActiveTab={() => {}}
        onOpenDocs={() => setIsDocsOpen(true)}
        onOpenNotifications={() => setIsNotifOpen(true)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {role === 'MASTER' && <MasterControlPortal />}
        {role === 'STUDENT' && <StudentPortal />}
        {role === 'WARDEN' && <WardenDashboard />}
        {role === 'GUARD' && <GuardPortal />}
        {role === 'DRIVER' && <DriverPortal />}
      </main>

      <ArchitectureDocsModal
        isOpen={isDocsOpen}
        onClose={() => setIsDocsOpen(false)}
      />

      <NotificationDrawer
        isOpen={isNotifOpen}
        onClose={() => setIsNotifOpen(false)}
      />

      <footer className="border-t border-[#2B303C] bg-[#14171D] py-6 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6F7889]">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#F2F4F8]">IIMR GatePass</span>
            <span>·</span>
            <span>Dark Pantone Governance</span>
            <span>·</span>
            <span className="font-mono text-[11px] capitalize text-[#A6B0C0]">
              {role.toLowerCase()} Session
            </span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setIsDocsOpen(true)}
              className="text-[#A6B0C0] hover:text-[#F2F4F8] underline transition-colors cursor-pointer"
            >
              PostgreSQL Schema &amp; Architecture
            </button>
            <span>·</span>
            <span>Curfew Cutoff: {systemSettings.curfewTime}</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <GateProvider>
      <MainLayout />
      <ToastContainer />
    </GateProvider>
  );
}
