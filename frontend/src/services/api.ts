import {
  BackendHealthResponse,
  BackendHomeResponse,
  GenerateCodeRequest,
  GenerateCodeResponse,
  HistoryResponse,
  ProjectRepairRequest,
  ProjectRepairResponse,
} from '../types/agent';

export const DEFAULT_API_BASE_URL = '/api';

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  init?: RequestInit,
  timeoutMs = 120_000,
): Promise<T> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${cleanBase}${cleanPath}`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });

    const text = await response.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { detail: text };
      }
    }

    if (!response.ok) {
      let detail = response.statusText || `HTTP ${response.status}`;
      if (data && typeof data === 'object' && 'detail' in data) {
        const rawDetail = (data as { detail?: unknown }).detail;
        if (rawDetail !== undefined && rawDetail !== null) {
          detail = String(rawDetail);
        }
      }
      throw new ApiError(response.status, detail);
    }

    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(408, 'Request timed out waiting for the backend API.');
    }
    throw new ApiError(
      0,
      err instanceof Error ? err.message : 'Network error connecting to backend API.',
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export const agentApi = {
  getRoot(baseUrl: string) {
    return requestJson<BackendHomeResponse>(baseUrl, '/', { method: 'GET' }, 8000);
  },

  getHealth(baseUrl: string) {
    return requestJson<BackendHealthResponse>(baseUrl, '/health', { method: 'GET' }, 8000);
  },

  generateCode(baseUrl: string, payload: GenerateCodeRequest) {
    return requestJson<GenerateCodeResponse>(
      baseUrl,
      '/generate',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      180_000,
    );
  },

  repairProject(baseUrl: string, payload: ProjectRepairRequest) {
    return requestJson<ProjectRepairResponse>(
      baseUrl,
      '/project/repair',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      180_000,
    );
  },

  approveRepairProposal(baseUrl: string, proposalId: string) {
    return requestJson<ProjectRepairResponse>(
      baseUrl,
      `/project/repair/${encodeURIComponent(proposalId)}/approve`,
      {
        method: 'POST',
      },
      180_000,
    );
  },

  getHistory(baseUrl: string) {
    return requestJson<HistoryResponse>(baseUrl, '/history', { method: 'GET' }, 15_000);
  },
};
