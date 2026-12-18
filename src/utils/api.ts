import type { TravelRecord } from '../types';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
    });
  } catch {
    throw new ApiError('无法连接账号服务，请重新运行「一键启动」', 0);
  }

  const text = await response.text();
  let payload: { error?: string } = {};
  if (text) {
    try {
      payload = JSON.parse(text) as { error?: string };
    } catch {
      payload = {};
    }
  }

  if (!response.ok) {
    const fallback =
      response.status === 401 ? '登录已失效，请重新登录' : '请求失败，请稍后重试';
    throw new ApiError(payload.error || fallback, response.status);
  }

  return (text ? (JSON.parse(text) as T) : ({} as T));
}

export async function fetchMe(): Promise<AuthUser | null> {
  try {
    const data = await request<{ user: AuthUser }>('/api/auth/me');
    return data.user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export function registerAccount(input: {
  username: string;
  password: string;
  displayName?: string;
}): Promise<{ user: AuthUser }> {
  return request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function loginAccount(input: {
  username: string;
  password: string;
}): Promise<{ user: AuthUser }> {
  return request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function logoutAccount(): Promise<{ ok: boolean }> {
  return request('/api/auth/logout', { method: 'POST' });
}

export async function fetchRecords(): Promise<TravelRecord[]> {
  const data = await request<{ records: TravelRecord[] }>('/api/records');
  return Array.isArray(data.records) ? data.records : [];
}

export function saveRecordsRemote(records: TravelRecord[]): Promise<{ ok: boolean }> {
  return request('/api/records', {
    method: 'PUT',
    body: JSON.stringify({ records }),
  });
}
