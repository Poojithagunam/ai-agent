import React, { useState } from 'react';
import { Menu, RefreshCw, Shield, Wifi, WifiOff } from 'lucide-react';
import { useLab } from '../../context/LabContext';
import { Sidebar } from './Sidebar';
import { ToastContainer } from '../ui/ToastContainer';
import { AgentStatus } from '../agent/AgentStatus';

interface LabLayoutProps {
  children: React.ReactNode;
}

export const LabLayout: React.FC<LabLayoutProps> = ({ children }) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { backendStatus, checkBackendConnection, agentState, isSleeping, toggleSleeping } = useLab();

  return (
    <div className="min-h-screen flex bg-[#05070e] text-slate-100 lab-grid-bg">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Telemetry Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b border-slate-800/80 bg-[#060913]/80 backdrop-blur-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-800 bg-slate-900/70 text-slate-300 hover:text-white"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-slate-400">
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>DOCKER ISOLATION</span>
              <span className="text-slate-700">|</span>
              <span className="text-slate-300">NON-ROOT · NO-NETWORK · READ-ONLY</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden md:block">
              <AgentStatus state={agentState} compact />
            </div>

            <button
              onClick={toggleSleeping}
              className="lab-btn-ghost py-1.5 px-3 text-xs font-mono"
              title="Toggle companion sleep mode"
            >
              {isSleeping ? 'Wake Core' : 'Sleep Mode'}
            </button>

            <button
              onClick={() => void checkBackendConnection()}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-mono transition-all ${
                backendStatus === 'online'
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                  : backendStatus === 'checking'
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
              }`}
              title="Click to re-check FastAPI backend health"
            >
              {backendStatus === 'online' ? (
                <Wifi className="w-3.5 h-3.5" />
              ) : backendStatus === 'checking' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <WifiOff className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {backendStatus === 'online'
                  ? 'FastAPI Connected'
                  : backendStatus === 'checking'
                    ? 'Checking API'
                    : 'API Offline'}
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>

      <ToastContainer />
    </div>
  );
};
