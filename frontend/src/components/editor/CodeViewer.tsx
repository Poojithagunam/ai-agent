import React, { Suspense, useState } from 'react';
import Editor from '@monaco-editor/react';

interface CodeViewerProps {
  value: string;
  language?: string;
  readOnly?: boolean;
  onChange?: (val: string) => void;
  height?: string;
}

export const CodeViewer: React.FC<CodeViewerProps> = ({
  value,
  language = 'python',
  readOnly = false,
  onChange,
  height = '100%',
}) => {
  const [useFallback, setUseFallback] = useState(false);

  const lines = value.split('\n');

  if (useFallback) {
    return (
      <div className="flex h-full w-full bg-[#060913] font-mono text-xs overflow-auto">
        <div className="py-3 px-2.5 text-right text-slate-600 select-none border-r border-slate-800/80 bg-[#05070e]">
          {lines.map((_, idx) => (
            <div key={idx} className="leading-5">
              {idx + 1}
            </div>
          ))}
        </div>
        <textarea
          value={value}
          readOnly={readOnly}
          onChange={(e) => onChange?.(e.target.value)}
          spellCheck={false}
          className="flex-1 p-3 bg-transparent text-slate-100 leading-5 resize-none focus:outline-none font-mono"
        />
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-[240px]" style={{ height }}>
      <Suspense
        fallback={
          <div className="flex items-center justify-center h-full text-xs font-mono text-slate-400">
            Loading editor...
          </div>
        }
      >
        <Editor
          height="100%"
          language={language}
          value={value}
          theme="vs-dark"
          onChange={(val) => onChange?.(val ?? '')}
          loading={
            <div className="flex flex-col items-center justify-center h-full gap-2 text-xs font-mono text-slate-400">
              <span>Initializing Monaco Editor...</span>
              <button
                type="button"
                onClick={() => setUseFallback(true)}
                className="text-emerald-400 underline"
              >
                Switch to built-in code editor
              </button>
            </div>
          }
          options={{
            readOnly,
            minimap: { enabled: false },
            fontSize: 13,
            fontFamily: '"JetBrains Mono", monospace',
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            wordWrap: 'on',
            padding: { top: 12, bottom: 12 },
            automaticLayout: true,
          }}
        />
      </Suspense>
    </div>
  );
};
