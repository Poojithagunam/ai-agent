import React from 'react';
import { Activity, Cpu, AlertTriangle, CheckCircle2, Moon, Sparkles, Terminal } from 'lucide-react';
import { AgentCompanionState } from '../../types/agent';

interface AgentStatusProps {
  state: AgentCompanionState;
  compact?: boolean;
}

const CONFIG: Record<
  AgentCompanionState,
  { text: string; badgeClass: string; dotClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  IDLE: {
    text: 'Agent Idle',
    badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    dotClass: 'bg-emerald-400',
    Icon: Sparkles,
  },
  THINKING: {
    text: 'Thinking',
    badgeClass: 'border-violet-500/40 bg-violet-500/15 text-violet-300',
    dotClass: 'bg-violet-400',
    Icon: Cpu,
  },
  PLANNING: {
    text: 'Planning',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    dotClass: 'bg-amber-400',
    Icon: Activity,
  },
  CODING: {
    text: 'Coding',
    badgeClass: 'border-purple-500/40 bg-purple-500/15 text-purple-300',
    dotClass: 'bg-purple-400',
    Icon: Terminal,
  },
  EXECUTING: {
    text: 'Sandbox Running',
    badgeClass: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
    dotClass: 'bg-cyan-400',
    Icon: Activity,
  },
  SUCCESS: {
    text: 'Verified',
    badgeClass: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
    dotClass: 'bg-emerald-400',
    Icon: CheckCircle2,
  },
  ERROR: {
    text: 'Error Detected',
    badgeClass: 'border-rose-500/50 bg-rose-500/15 text-rose-300',
    dotClass: 'bg-rose-400',
    Icon: AlertTriangle,
  },
  SLEEPING: {
    text: 'Sleeping',
    badgeClass: 'border-slate-600/50 bg-slate-800/60 text-slate-400',
    dotClass: 'bg-slate-500',
    Icon: Moon,
  },
};

export const AgentStatus: React.FC<AgentStatusProps> = ({ state, compact = false }) => {
  const { text, badgeClass, dotClass, Icon } = CONFIG[state];

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border font-mono ${
        compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
      } ${badgeClass}`}
    >
      <span className={`w-2 h-2 rounded-full ${dotClass} ${state !== 'SLEEPING' ? 'animate-pulse' : ''}`} />
      <Icon className="w-3.5 h-3.5" />
      <span>{text}</span>
    </span>
  );
};
