import React from 'react';
import { Terminal as TerminalIcon, Trash2 } from 'lucide-react';
import { TerminalEntry } from '../../context/LabContext';

interface SandboxTerminalProps {
  logs: TerminalEntry[];
  onClear: () => void;
  exitCode?: number | null;
  timedOut?: boolean;
  success?: boolean | null;
}

export const SandboxTerminal: React.FC<SandboxTerminalProps> = ({
  logs,
  onClear,
  exitCode,
  timedOut,
  success,
}) => {
  return (
    <div className="flex flex-col h-full bg-[#050811] border-t border-slate-800/90">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-800/80 bg-[#080d1a]">
        <div className="flex items-center gap-2.5 text-xs font-mono">
          <TerminalIcon className="w-3.5 h-3.5 text-emerald-400" />
          <span className="font-semibold text-slate-200">SANDBOX TERMINAL</span>
          {success !== null && success !== undefined && (
            <span
              className={`px-2 py-0.5 rounded text-[10px] border ${
                success
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              }`}
            >
              {success ? 'EXIT 0' : `EXIT ${exitCode ?? 'ERR'}`}
            </span>
          )}
          {timedOut && (
            <span className="px-2 py-0.5 rounded text-[10px] border border-amber-500/40 bg-amber-500/10 text-amber-300">
              TIMED OUT
            </span>
          )}
        </div>

        <button
          onClick={onClear}
          className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 hover:text-slate-200 px-2 py-1 rounded hover:bg-slate-800/70"
        >
          <Trash2 className="w-3 h-3" />
          Clear
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 font-mono text-xs space-y-1.5">
        {logs.length === 0 ? (
          <div className="text-slate-500 italic">No terminal output yet.</div>
        ) : (
          logs.map((entry) => {
            const color =
              entry.type === 'stderr'
                ? 'text-rose-300'
                : entry.type === 'stdout'
                  ? 'text-emerald-300'
                  : entry.type === 'system'
                    ? 'text-violet-300'
                    : 'text-slate-300';
            return (
              <div key={entry.id} className="flex items-start gap-2.5 leading-relaxed">
                <span className="text-slate-600 shrink-0">[{entry.timestamp}]</span>
                <pre className={`whitespace-pre-wrap break-words flex-1 ${color}`}>{entry.text}</pre>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
