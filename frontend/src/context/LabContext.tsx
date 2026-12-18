import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { agentApi, DEFAULT_API_BASE_URL } from '../services/api';
import {
  AgentCompanionState,
  BackendStatus,
  ExecutionRecord,
  GenerateCodeResponse,
  LabUser,
  LocalProject,
  LocalProjectFile,
  MissionLogEntry,
  MissionRun,
  ProjectRepairRequest,
  ProjectRepairResponse,
  ToastNotification,
  WORKFLOW_STAGES,
  WorkflowStageName,
} from '../types/agent';
import { detectLanguageFromFilename } from '../utils/format';

const STORAGE_KEYS = {
  apiBaseUrl: 'agentlab_api_base_url',
  user: 'agentlab_user',
  usersDb: 'agentlab_local_users',
  projects: 'agentlab_projects',
  missions: 'agentlab_missions',
  sleeping: 'agentlab_companion_sleeping',
};

const DEFAULT_STARTER_PROJECT: LocalProject = {
  id: 'starter-lab-sandbox',
  name: 'agentlab-starter',
  description: 'Local workspace scratchpad for inspecting generated Python scripts and sandbox output.',
  createdAt: new Date().toISOString(),
  source: 'starter',
  files: [
    {
      id: 'starter-main-py',
      path: 'main.py',
      name: 'main.py',
      language: 'python',
      sizeBytes: 245,
      updatedAt: new Date().toISOString(),
      content: `# AgentLab Starter Script\n# Submit a mission from Agent Hub or run code via the FastAPI backend.\n\ndef fibonacci(n: int) -> list[int]:\n    seq = [0, 1]\n    for _ in range(2, n):\n        seq.append(seq[-1] + seq[-2])\n    return seq[:n]\n\nif __name__ == "__main__":\n    print("Fibonacci(10):", fibonacci(10))\n`,
    },
    {
      id: 'starter-readme-md',
      path: 'README.md',
      name: 'README.md',
      language: 'markdown',
      sizeBytes: 210,
      updatedAt: new Date().toISOString(),
      content: `# AgentLab Workspace\n\n- Generated code from \`POST /generate\` automatically opens here.\n- Uploaded Python projects can be inspected safely without browser execution.\n- Real execution runs exclusively inside the backend Docker sandbox.\n`,
    },
  ],
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

interface StoredUserRecord extends LabUser {
  passwordHash: string;
}

function simpleHash(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return `lab_${Math.abs(hash).toString(16)}_${input.length}`;
}

export interface TerminalEntry {
  id: string;
  timestamp: string;
  type: 'stdout' | 'stderr' | 'system' | 'info';
  text: string;
}

interface LabContextValue {
  // Companion & Backend
  agentState: AgentCompanionState;
  setAgentState: (state: AgentCompanionState) => void;
  isSleeping: boolean;
  toggleSleeping: () => void;
  backendStatus: BackendStatus;
  backendMessage: string;
  apiBaseUrl: string;
  setApiBaseUrl: (url: string) => void;
  checkBackendConnection: () => Promise<boolean>;

  // History & Stats from real backend
  history: ExecutionRecord[];
  historyLoading: boolean;
  historyError: string | null;
  refreshHistory: () => Promise<void>;

  // Active Mission & Mission History
  missions: MissionRun[];
  activeMission: MissionRun | null;
  setActiveMissionId: (id: string | null) => void;
  startGenerateMission: (requirement: string) => Promise<MissionRun | null>;
  startRepairMission: (request: ProjectRepairRequest) => Promise<MissionRun | null>;
  approveRepair: (proposalId: string, missionId?: string) => Promise<ProjectRepairResponse | null>;

  // Projects & Workspace
  projects: LocalProject[];
  activeProjectId: string;
  setActiveProjectId: (id: string) => void;
  activeFileId: string | null;
  setActiveFileId: (id: string | null) => void;
  openTabIds: string[];
  openFileInWorkspace: (projectId: string, fileId: string) => void;
  closeTab: (fileId: string) => void;
  updateFileContent: (projectId: string, fileId: string, content: string) => void;
  createProject: (project: Omit<LocalProject, 'id' | 'createdAt'>) => LocalProject;
  deleteProject: (projectId: string) => void;
  loadExecutionIntoWorkspace: (record: ExecutionRecord) => void;
  terminalLogs: TerminalEntry[];
  appendTerminalLog: (type: TerminalEntry['type'], text: string) => void;
  clearTerminalLogs: () => void;

  // Reasoning summary for Workspace right panel
  agentReasoning: string;
  lastExecutionMeta: {
    exitCode: number | null;
    timedOut: boolean;
    success: boolean | null;
    repairAttempts: number;
  };

  // Auth (Local lab session)
  user: LabUser | null;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (name: string, email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;

  // Toasts
  toasts: ToastNotification[];
  pushToast: (toast: Omit<ToastNotification, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const LabContext = createContext<LabContextValue | null>(null);

export const LabProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [apiBaseUrl, setApiBaseUrlState] = useState<string>(() =>
    readStorage<string>(STORAGE_KEYS.apiBaseUrl, DEFAULT_API_BASE_URL),
  );
  const [isSleeping, setIsSleeping] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.sleeping, false),
  );
  const [rawAgentState, setRawAgentState] = useState<AgentCompanionState>('IDLE');
  const [backendStatus, setBackendStatus] = useState<BackendStatus>('checking');
  const [backendMessage, setBackendMessage] = useState<string>('Checking FastAPI connection...');

  const [history, setHistory] = useState<ExecutionRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [missions, setMissions] = useState<MissionRun[]>(() =>
    readStorage<MissionRun[]>(STORAGE_KEYS.missions, []),
  );
  const [activeMissionId, setActiveMissionId] = useState<string | null>(null);

  const [projects, setProjects] = useState<LocalProject[]>(() => {
    const saved = readStorage<LocalProject[]>(STORAGE_KEYS.projects, []);
    return saved.length > 0 ? saved : [DEFAULT_STARTER_PROJECT];
  });
  const [activeProjectId, setActiveProjectId] = useState<string>(() => projects[0]?.id ?? DEFAULT_STARTER_PROJECT.id);
  const [activeFileId, setActiveFileId] = useState<string | null>(() => projects[0]?.files[0]?.id ?? null);
  const [openTabIds, setOpenTabIds] = useState<string[]>(() =>
    projects[0]?.files[0]?.id ? [projects[0].files[0].id] : [],
  );

  const [terminalLogs, setTerminalLogs] = useState<TerminalEntry[]>([
    {
      id: 'init-1',
      timestamp: new Date().toLocaleTimeString(),
      type: 'system',
      text: 'AgentLab Sandbox Terminal ready. Code execution is isolated on the FastAPI Docker backend.',
    },
  ]);

  const [agentReasoning, setAgentReasoning] = useState<string>(
    'Standby mode. Submit a natural-language requirement or load a project file to begin autonomous synthesis and sandbox validation.',
  );
  const [lastExecutionMeta, setLastExecutionMeta] = useState<LabContextValue['lastExecutionMeta']>({
    exitCode: null,
    timedOut: false,
    success: null,
    repairAttempts: 0,
  });

  const [user, setUser] = useState<LabUser | null>(() => readStorage<LabUser | null>(STORAGE_KEYS.user, null));
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const resetStateTimer = useRef<number | null>(null);

  const agentState: AgentCompanionState = isSleeping && rawAgentState === 'IDLE' ? 'SLEEPING' : rawAgentState;

  const setAgentState = useCallback((state: AgentCompanionState) => {
    if (resetStateTimer.current) {
      window.clearTimeout(resetStateTimer.current);
      resetStateTimer.current = null;
    }
    setRawAgentState(state);
  }, []);

  const toggleSleeping = useCallback(() => {
    setIsSleeping((prev) => {
      const next = !prev;
      writeStorage(STORAGE_KEYS.sleeping, next);
      return next;
    });
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastNotification, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { ...toast, id }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 4800);
    },
    [dismissToast],
  );

  const appendTerminalLog = useCallback((type: TerminalEntry['type'], text: string) => {
    if (!text) return;
    setTerminalLogs((prev) => [
      ...prev.slice(-149),
      {
        id: `term-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toLocaleTimeString(),
        type,
        text,
      },
    ]);
  }, []);

  const clearTerminalLogs = useCallback(() => {
    setTerminalLogs([]);
  }, []);

  const setApiBaseUrl = useCallback((url: string) => {
    const cleaned = url.trim() || DEFAULT_API_BASE_URL;
    setApiBaseUrlState(cleaned);
    writeStorage(STORAGE_KEYS.apiBaseUrl, cleaned);
  }, []);

  const checkBackendConnection = useCallback(async () => {
    setBackendStatus('checking');
    try {
      const [health, root] = await Promise.all([
        agentApi.getHealth(apiBaseUrl),
        agentApi.getRoot(apiBaseUrl).catch(() => null),
      ]);
      if (health.status === 'healthy') {
        setBackendStatus('online');
        setBackendMessage(root?.message || 'Autonomous AI Coding Agent API is online.');
        return true;
      }
      setBackendStatus('offline');
      setBackendMessage('Unexpected health check payload.');
      return false;
    } catch (err) {
      setBackendStatus('offline');
      setBackendMessage(
        err instanceof Error ? err.message : 'Unable to reach FastAPI backend.',
      );
      return false;
    }
  }, [apiBaseUrl]);

  const refreshHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const data = await agentApi.getHistory(apiBaseUrl);
      setHistory(Array.isArray(data.executions) ? data.executions : []);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Failed to load execution history.');
    } finally {
      setHistoryLoading(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    void checkBackendConnection();
    void refreshHistory();
  }, [checkBackendConnection, refreshHistory]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.projects, projects);
  }, [projects]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.missions, missions.slice(0, 25));
  }, [missions]);

  const makeLog = (
    stage: WorkflowStageName,
    level: MissionLogEntry['level'],
    message: string,
  ): MissionLogEntry => ({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toLocaleTimeString(),
    stage,
    level,
    message,
  });

  const updateMission = useCallback((missionId: string, updater: (prev: MissionRun) => MissionRun) => {
    setMissions((prev) => prev.map((m) => (m.id === missionId ? updater(m) : m)));
  }, []);

  const openFileInWorkspace = useCallback((projectId: string, fileId: string) => {
    setActiveProjectId(projectId);
    setActiveFileId(fileId);
    setOpenTabIds((prev) => (prev.includes(fileId) ? prev : [...prev, fileId]));
  }, []);

  const closeTab = useCallback(
    (fileId: string) => {
      setOpenTabIds((prev) => {
        const next = prev.filter((id) => id !== fileId);
        if (activeFileId === fileId) {
          setActiveFileId(next[next.length - 1] ?? null);
        }
        return next;
      });
    },
    [activeFileId],
  );

  const updateFileContent = useCallback((projectId: string, fileId: string, content: string) => {
    setProjects((prev) =>
      prev.map((proj) =>
        proj.id !== projectId
          ? proj
          : {
              ...proj,
              files: proj.files.map((file) =>
                file.id !== fileId
                  ? file
                  : {
                      ...file,
                      content,
                      sizeBytes: new Blob([content]).size,
                      updatedAt: new Date().toISOString(),
                    },
              ),
            },
      ),
    );
  }, []);

  const createProject = useCallback(
    (input: Omit<LocalProject, 'id' | 'createdAt'>): LocalProject => {
      const created: LocalProject = {
        ...input,
        id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      setProjects((prev) => [created, ...prev]);
      setActiveProjectId(created.id);
      if (created.files[0]) {
        setActiveFileId(created.files[0].id);
        setOpenTabIds((prev) =>
          prev.includes(created.files[0].id) ? prev : [...prev, created.files[0].id],
        );
      }
      return created;
    },
    [],
  );

  const deleteProject = useCallback(
    (projectId: string) => {
      setProjects((prev) => {
        const next = prev.filter((p) => p.id !== projectId);
        if (activeProjectId === projectId && next[0]) {
          setActiveProjectId(next[0].id);
          setActiveFileId(next[0].files[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeProjectId],
  );

  const addGeneratedFilesToWorkspace = useCallback(
    (requirement: string, res: GenerateCodeResponse) => {
      const slug = requirement
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 24) || 'mission_task';

      const files: LocalProjectFile[] = [
        {
          id: `gen-final-${Date.now()}`,
          path: 'final_solution.py',
          name: 'final_solution.py',
          language: 'python',
          content: res.final_code || res.generated_code,
          sizeBytes: new Blob([res.final_code || res.generated_code]).size,
          updatedAt: new Date().toISOString(),
        },
      ];

      if (res.generated_code && res.generated_code !== res.final_code) {
        files.push({
          id: `gen-orig-${Date.now()}`,
          path: 'initial_draft.py',
          name: 'initial_draft.py',
          language: 'python',
          content: res.generated_code,
          sizeBytes: new Blob([res.generated_code]).size,
          updatedAt: new Date().toISOString(),
        });
      }

      const project = createProject({
        name: `mission_${slug}`,
        description: requirement,
        source: 'generated',
        files,
      });

      if (project.files[0]) {
        openFileInWorkspace(project.id, project.files[0].id);
      }
    },
    [createProject, openFileInWorkspace],
  );

  const loadExecutionIntoWorkspace = useCallback(
    (record: ExecutionRecord) => {
      const code = record.final_code || record.generated_code || '';
      const files: LocalProjectFile[] = [
        {
          id: `hist-final-${record.id}-${Date.now()}`,
          path: `execution_${record.id}.py`,
          name: `execution_${record.id}.py`,
          language: 'python',
          content: code,
          sizeBytes: new Blob([code]).size,
          updatedAt: record.created_at,
        },
      ];
      if (record.generated_code && record.final_code && record.generated_code !== record.final_code) {
        files.push({
          id: `hist-init-${record.id}-${Date.now()}`,
          path: `execution_${record.id}_initial.py`,
          name: `execution_${record.id}_initial.py`,
          language: 'python',
          content: record.generated_code,
          sizeBytes: new Blob([record.generated_code]).size,
          updatedAt: record.created_at,
        });
      }

      const proj = createProject({
        name: `run_${record.id}`,
        description: record.requirement,
        source: 'generated',
        files,
      });
      if (proj.files[0]) {
        openFileInWorkspace(proj.id, proj.files[0].id);
      }
      setLastExecutionMeta({
        exitCode: record.exit_code,
        timedOut: false,
        success: record.success === true || record.success === 1,
        repairAttempts: record.repair_attempts,
      });
      if (record.stdout) appendTerminalLog('stdout', `[Run #${record.id}] ${record.stdout}`);
      if (record.stderr) appendTerminalLog('stderr', `[Run #${record.id}] ${record.stderr}`);
      setAgentReasoning(
        `Loaded historical execution #${record.id} (${record.repair_attempts} repair attempts).`,
      );
    },
    [appendTerminalLog, createProject, openFileInWorkspace],
  );

  const startGenerateMission = useCallback(
    async (requirement: string): Promise<MissionRun | null> => {
      const trimmed = requirement.trim();
      if (!trimmed) {
        pushToast({ type: 'warning', title: 'Task required', description: 'Enter a coding requirement first.' });
        return null;
      }

      if (isSleeping) {
        setIsSleeping(false);
        writeStorage(STORAGE_KEYS.sleeping, false);
      }

      const missionId = `mission-${Date.now()}`;
      const startedAt = Date.now();
      const initialMission: MissionRun = {
        id: missionId,
        mode: 'generate',
        requirement: trimmed,
        status: 'running',
        currentStageIndex: 0,
        completedStages: [],
        retryCount: 0,
        startedAt,
        logs: [
          makeLog('Task received', 'info', `Received task: "${trimmed}"`),
          makeLog('Task analysis', 'info', 'Dispatching task to FastAPI /generate autonomous pipeline...'),
        ],
      };

      setMissions((prev) => [initialMission, ...prev]);
      setActiveMissionId(missionId);
      setAgentState('THINKING');
      setAgentReasoning(`Analyzing requirement: "${trimmed}". Preparing code synthesis & Docker sandbox execution.`);
      appendTerminalLog('system', `Starting autonomous mission: ${trimmed}`);

      // Advance visible pipeline milestones smoothly while awaiting synchronous POST /generate
      const stageTimers: number[] = [];
      stageTimers.push(
        window.setTimeout(() => {
          setAgentState('PLANNING');
          updateMission(missionId, (m) =>
            m.status !== 'running'
              ? m
              : {
                  ...m,
                  currentStageIndex: 2,
                  completedStages: [0, 1],
                  logs: [...m.logs, makeLog('Planning', 'info', 'Structuring Python implementation plan and security constraints.')],
                },
          );
        }, 550),
      );
      stageTimers.push(
        window.setTimeout(() => {
          setAgentState('CODING');
          updateMission(missionId, (m) =>
            m.status !== 'running'
              ? m
              : {
                  ...m,
                  currentStageIndex: 3,
                  completedStages: [0, 1, 2],
                  logs: [...m.logs, makeLog('Code generation', 'info', 'Generating Python source code via configured LLM provider...')],
                },
          );
        }, 1400),
      );
      stageTimers.push(
        window.setTimeout(() => {
          setAgentState('EXECUTING');
          updateMission(missionId, (m) =>
            m.status !== 'running'
              ? m
              : {
                  ...m,
                  currentStageIndex: 4,
                  completedStages: [0, 1, 2, 3],
                  logs: [
                    ...m.logs,
                    makeLog('Sandbox execution', 'info', 'Executing code inside isolated Docker container (no network, read-only rootfs)...'),
                  ],
                },
          );
        }, 2800),
      );

      try {
        const result = await agentApi.generateCode(apiBaseUrl, { requirement: trimmed });
        stageTimers.forEach((t) => window.clearTimeout(t));
        const endedAt = Date.now();
        const selfCorrected =
          Boolean(result.generated_code) &&
          Boolean(result.final_code) &&
          result.generated_code.trim() !== result.final_code.trim();

        const resultLogs: MissionLogEntry[] = [
          makeLog('Output evaluation', result.success ? 'success' : 'warn', `Container exited with code ${result.exit_code ?? 'N/A'}.`),
        ];
        if (selfCorrected) {
          resultLogs.push(
            makeLog('Error detection', 'warn', 'Initial output or execution triggered autonomous self-correction.'),
            makeLog('Self-correction', 'info', 'Agent generated repaired Python implementation.'),
            makeLog('Retrying', 'info', 'Re-executed repaired code inside Docker sandbox.'),
          );
        }
        resultLogs.push(
          makeLog(
            'Final completion',
            result.success ? 'success' : 'error',
            result.success
              ? 'Code passed sandbox execution and output validation.'
              : result.timed_out
                ? 'Execution exceeded configured sandbox timeout.'
                : 'Execution finished with errors after bounded retries.',
          ),
        );

        const completedList = selfCorrected
          ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
          : [0, 1, 2, 3, 4, 5, 9];

        let updatedRun: MissionRun | null = null;
        updateMission(missionId, (m) => {
          updatedRun = {
            ...m,
            status: result.success ? 'completed' : 'failed',
            currentStageIndex: 9,
            completedStages: completedList,
            endedAt,
            durationMs: endedAt - startedAt,
            retryCount: selfCorrected ? 1 : 0,
            generateResult: result,
            logs: [...m.logs, ...resultLogs],
          };
          return updatedRun;
        });

        setAgentState(result.success ? 'SUCCESS' : 'ERROR');
        setLastExecutionMeta({
          exitCode: result.exit_code,
          timedOut: result.timed_out,
          success: result.success,
          repairAttempts: selfCorrected ? 1 : 0,
        });
        setAgentReasoning(
          result.success
            ? selfCorrected
              ? 'Initial draft encountered an issue and was autonomously repaired and verified inside the Docker sandbox.'
              : 'Generated code passed Docker sandbox execution and output validation on the first run.'
            : `Sandbox execution failed (exit code ${result.exit_code ?? 'N/A'}). Review stderr in the terminal.`,
        );

        if (result.output) appendTerminalLog('stdout', result.output);
        if (result.error) appendTerminalLog('stderr', result.error);

        addGeneratedFilesToWorkspace(trimmed, result);
        await refreshHistory();

        pushToast({
          type: result.success ? 'success' : 'error',
          title: result.success ? 'Mission completed' : 'Mission failed',
          description: result.success
            ? 'Code executed and validated in the secure sandbox.'
            : result.error || 'Check terminal output for details.',
        });

        resetStateTimer.current = window.setTimeout(() => setRawAgentState('IDLE'), 7000);
        return updatedRun;
      } catch (err) {
        stageTimers.forEach((t) => window.clearTimeout(t));
        const endedAt = Date.now();
        const message = err instanceof Error ? err.message : 'Mission request failed.';
        updateMission(missionId, (m) => ({
          ...m,
          status: 'failed',
          currentStageIndex: 6,
          endedAt,
          durationMs: endedAt - startedAt,
          errorMessage: message,
          logs: [...m.logs, makeLog('Error detection', 'error', message)],
        }));
        setAgentState('ERROR');
        setAgentReasoning(`Mission failed: ${message}`);
        appendTerminalLog('stderr', message);
        pushToast({ type: 'error', title: 'Backend request failed', description: message });
        resetStateTimer.current = window.setTimeout(() => setRawAgentState('IDLE'), 7000);
        return null;
      }
    },
    [
      addGeneratedFilesToWorkspace,
      apiBaseUrl,
      appendTerminalLog,
      isSleeping,
      pushToast,
      refreshHistory,
      setAgentState,
      updateMission,
    ],
  );

  const startRepairMission = useCallback(
    async (request: ProjectRepairRequest): Promise<MissionRun | null> => {
      if (isSleeping) {
        setIsSleeping(false);
        writeStorage(STORAGE_KEYS.sleeping, false);
      }

      const missionId = `repair-${Date.now()}`;
      const startedAt = Date.now();
      const initialMission: MissionRun = {
        id: missionId,
        mode: 'repair',
        requirement: request.requirement,
        projectPath: request.project_path,
        command: request.command,
        status: 'running',
        currentStageIndex: 1,
        completedStages: [0],
        retryCount: 0,
        startedAt,
        logs: [
          makeLog('Task received', 'info', `Project repair started for ${request.project_path}`),
          makeLog('Sandbox execution', 'info', `Running command: ${request.command.join(' ')}`),
        ],
      };

      setMissions((prev) => [initialMission, ...prev]);
      setActiveMissionId(missionId);
      setAgentState('EXECUTING');
      setAgentReasoning(`Running project "${request.project_path}" in isolated Docker sandbox...`);
      appendTerminalLog('system', `Running project repair workflow on ${request.project_path}`);

      try {
        const res = await agentApi.repairProject(apiBaseUrl, request);
        const endedAt = Date.now();
        const awaitingApproval = res.repair_status === 'awaiting_approval' && Boolean(res.proposal_id);
        const isCompleted = res.success && res.repair_status === 'not_needed';

        const logs: MissionLogEntry[] = [];
        if (res.stdout) appendTerminalLog('stdout', res.stdout);
        if (res.stderr) appendTerminalLog('stderr', res.stderr);

        if (isCompleted) {
          logs.push(makeLog('Final completion', 'success', 'Project executed cleanly; no repair needed.'));
          setAgentState('SUCCESS');
        } else if (awaitingApproval) {
          logs.push(
            makeLog('Error detection', 'warn', `Detected failure in ${res.failed_file || 'project file'}.`),
            makeLog('Self-correction', 'info', `Prepared repair proposal ${res.proposal_id}. Waiting for user approval.`),
          );
          setAgentState('PLANNING');
        } else {
          logs.push(makeLog('Error detection', 'error', res.message || res.error || `Status: ${res.status}`));
          setAgentState('ERROR');
        }

        let updatedRun: MissionRun | null = null;
        updateMission(missionId, (m) => {
          updatedRun = {
            ...m,
            status: isCompleted ? 'completed' : awaitingApproval ? 'awaiting_approval' : 'failed',
            currentStageIndex: isCompleted ? 9 : awaitingApproval ? 7 : 6,
            completedStages: isCompleted ? [0, 1, 2, 3, 4, 5, 9] : awaitingApproval ? [0, 1, 4, 5, 6, 7] : [0, 1, 4, 5, 6],
            endedAt,
            durationMs: endedAt - startedAt,
            retryCount: res.repair_attempts ?? 0,
            repairResult: res,
            logs: [...m.logs, ...logs],
          };
          return updatedRun;
        });

        setAgentReasoning(
          awaitingApproval
            ? `Proposal ${res.proposal_id} ready for ${res.failed_file}. Review the diff and approve to apply & re-execute.`
            : res.message || 'Project workflow finished.',
        );

        pushToast({
          type: isCompleted ? 'success' : awaitingApproval ? 'info' : 'warning',
          title: isCompleted
            ? 'Project passed!'
            : awaitingApproval
              ? 'Repair proposal ready'
              : 'Repair workflow update',
          description: res.message || `Status: ${res.repair_status || res.status}`,
        });

        return updatedRun;
      } catch (err) {
        const endedAt = Date.now();
        const message = err instanceof Error ? err.message : 'Project repair request failed.';
        updateMission(missionId, (m) => ({
          ...m,
          status: 'failed',
          currentStageIndex: 6,
          endedAt,
          durationMs: endedAt - startedAt,
          errorMessage: message,
          logs: [...m.logs, makeLog('Error detection', 'error', message)],
        }));
        setAgentState('ERROR');
        appendTerminalLog('stderr', message);
        pushToast({ type: 'error', title: 'Project repair error', description: message });
        return null;
      }
    },
    [apiBaseUrl, appendTerminalLog, isSleeping, pushToast, setAgentState, updateMission],
  );

  const approveRepair = useCallback(
    async (proposalId: string, missionId?: string): Promise<ProjectRepairResponse | null> => {
      setAgentState('EXECUTING');
      appendTerminalLog('system', `Approving repair proposal ${proposalId}...`);

      try {
        const res = await agentApi.approveRepairProposal(apiBaseUrl, proposalId);
        const reexec = res.reexecution;
        if (reexec?.stdout) appendTerminalLog('stdout', reexec.stdout);
        if (reexec?.stderr) appendTerminalLog('stderr', reexec.stderr);

        const awaitingNext = res.repair_status === 'awaiting_approval' && Boolean(res.proposal_id);
        const completed = Boolean(res.success);

        if (missionId) {
          updateMission(missionId, (m) => ({
            ...m,
            status: completed ? 'completed' : awaitingNext ? 'awaiting_approval' : 'failed',
            currentStageIndex: completed ? 9 : awaitingNext ? 8 : 6,
            completedStages: completed ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : m.completedStages,
            retryCount: res.repair_attempts ?? m.retryCount + 1,
            repairResult: res,
            logs: [
              ...m.logs,
              makeLog(
                'Retrying',
                completed ? 'success' : 'warn',
                res.message || (completed ? 'Repaired project passed re-execution!' : `Repair attempt ${res.repair_attempts ?? 1} finished.`),
              ),
            ],
          }));
        }

        setAgentState(completed ? 'SUCCESS' : awaitingNext ? 'PLANNING' : 'ERROR');
        pushToast({
          type: completed ? 'success' : awaitingNext ? 'info' : 'error',
          title: completed ? 'Repair applied & verified!' : awaitingNext ? 'Next repair proposal ready' : 'Repair stopped',
          description: res.message || `Status: ${res.repair_status || res.status}`,
        });

        if (completed) {
          resetStateTimer.current = window.setTimeout(() => setRawAgentState('IDLE'), 7000);
        }
        return res;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Approval request failed.';
        setAgentState('ERROR');
        appendTerminalLog('stderr', message);
        pushToast({ type: 'error', title: 'Approval failed', description: message });
        return null;
      }
    },
    [apiBaseUrl, appendTerminalLog, pushToast, setAgentState, updateMission],
  );

  // Local auth session
  const login = useCallback(async (email: string, password: string) => {
    await new Promise((r) => setTimeout(r, 420));
    const users = readStorage<StoredUserRecord[]>(STORAGE_KEYS.usersDb, []);
    const cleanEmail = email.trim().toLowerCase();
    const found = users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!found || found.passwordHash !== simpleHash(password)) {
      return { ok: false, error: 'Invalid email or password.' };
    }
    const sessionUser: LabUser = {
      id: found.id,
      name: found.name,
      email: found.email,
      role: found.role,
      createdAt: found.createdAt,
    };
    setUser(sessionUser);
    writeStorage(STORAGE_KEYS.user, sessionUser);
    return { ok: true };
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    await new Promise((r) => setTimeout(r, 480));
    const users = readStorage<StoredUserRecord[]>(STORAGE_KEYS.usersDb, []);
    const cleanEmail = email.trim().toLowerCase();
    if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return { ok: false, error: 'An account with this email already exists.' };
    }
    const newRecord: StoredUserRecord = {
      id: `usr-${Date.now()}`,
      name: name.trim(),
      email: cleanEmail,
      role: 'Lab Researcher',
      createdAt: new Date().toISOString(),
      passwordHash: simpleHash(password),
    };
    writeStorage(STORAGE_KEYS.usersDb, [...users, newRecord]);
    const sessionUser: LabUser = {
      id: newRecord.id,
      name: newRecord.name,
      email: newRecord.email,
      role: newRecord.role,
      createdAt: newRecord.createdAt,
    };
    setUser(sessionUser);
    writeStorage(STORAGE_KEYS.user, sessionUser);
    return { ok: true };
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    localStorage.removeItem(STORAGE_KEYS.user);
  }, []);

  const activeMission = useMemo(
    () => missions.find((m) => m.id === activeMissionId) ?? missions[0] ?? null,
    [missions, activeMissionId],
  );

  // Ensure helper works cleanly
  void detectLanguageFromFilename;
  void WORKFLOW_STAGES;

  const value: LabContextValue = {
    agentState,
    setAgentState,
    isSleeping,
    toggleSleeping,
    backendStatus,
    backendMessage,
    apiBaseUrl,
    setApiBaseUrl,
    checkBackendConnection,
    history,
    historyLoading,
    historyError,
    refreshHistory,
    missions,
    activeMission,
    setActiveMissionId,
    startGenerateMission,
    startRepairMission,
    approveRepair,
    projects,
    activeProjectId,
    setActiveProjectId,
    activeFileId,
    setActiveFileId,
    openTabIds,
    openFileInWorkspace,
    closeTab,
    updateFileContent,
    createProject,
    deleteProject,
    loadExecutionIntoWorkspace,
    terminalLogs,
    appendTerminalLog,
    clearTerminalLogs,
    agentReasoning,
    lastExecutionMeta,
    user,
    login,
    register,
    logout,
    toasts,
    pushToast,
    dismissToast,
  };

  return <LabContext.Provider value={value}>{children}</LabContext.Provider>;
};

export function useLab(): LabContextValue {
  const ctx = useContext(LabContext);
  if (!ctx) throw new Error('useLab must be used inside LabProvider');
  return ctx;
}
