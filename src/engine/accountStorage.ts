import {
  AdminOverviewData,
  CareerState,
  GameSuggestion,
  SuggestionCategory,
  SuggestionStatus,
  UserAccount,
} from '../types/career';

export const MAX_CAREERS_PER_ACCOUNT = 5;
export const OFFLINE_TOKEN = '__OFFLINE_LOCAL__';

const OFFLINE_SOLO_ACCOUNT_KEY = 'legend_career_offline_solo_v1';
const CACHED_ONLINE_ACCOUNT_KEY = 'legend_career_cached_account_v1';

export interface AuthSessionResult {
  token: string;
  role: 'user' | 'admin';
  account?: UserAccount;
  admin?: { name: string; email: string };
}

export function isOfflineToken(token: string | null | undefined): boolean {
  return token === OFFLINE_TOKEN;
}

let unauthorizedHandler: ((message: string) => void) | null = null;

export function setUnauthorizedHandler(fn: ((message: string) => void) | null): void {
  unauthorizedHandler = fn;
}

async function apiJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    const msg = data.error || 'حدث خطأ أثناء الاتصال بالخادم.';
    if (res.status === 401 && token) {
      unauthorizedHandler?.(msg);
    }
    throw new Error(msg);
  }
  return data;
}

export async function registerAccountApi(
  name: string,
  email: string,
  password: string
): Promise<AuthSessionResult> {
  return apiJson<AuthSessionResult>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
}

export async function loginAccountApi(
  name: string,
  email: string,
  password: string
): Promise<AuthSessionResult> {
  return apiJson<AuthSessionResult>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
}

export async function createCareerApi(
  token: string,
  career: CareerState
): Promise<UserAccount> {
  const res = await apiJson<{ account: UserAccount }>(
    '/api/careers',
    {
      method: 'POST',
      body: JSON.stringify({ career }),
    },
    token
  );
  return res.account;
}

export async function updateCareerApi(
  token: string,
  career: CareerState
): Promise<UserAccount> {
  const res = await apiJson<{ account: UserAccount }>(
    `/api/careers/${encodeURIComponent(career.id)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ career }),
    },
    token
  );
  return res.account;
}

export async function selectCareerApi(
  token: string,
  careerId: string
): Promise<UserAccount> {
  const res = await apiJson<{ account: UserAccount }>(
    `/api/careers/${encodeURIComponent(careerId)}/select`,
    {
      method: 'POST',
    },
    token
  );
  return res.account;
}

export async function deleteCareerApi(
  token: string,
  careerId: string
): Promise<UserAccount> {
  const res = await apiJson<{ account: UserAccount }>(
    `/api/careers/${encodeURIComponent(careerId)}`,
    {
      method: 'DELETE',
    },
    token
  );
  return res.account;
}

export async function fetchAdminAccountsApi(token: string): Promise<AdminOverviewData> {
  return apiJson<AdminOverviewData>('/api/admin/accounts', {}, token);
}

export async function submitSuggestionApi(
  token: string,
  category: SuggestionCategory,
  title: string,
  details: string
): Promise<GameSuggestion> {
  const res = await apiJson<{ suggestion: GameSuggestion }>(
    '/api/suggestions',
    {
      method: 'POST',
      body: JSON.stringify({ category, title, details }),
    },
    token
  );
  return res.suggestion;
}

export async function fetchMySuggestionsApi(token: string): Promise<GameSuggestion[]> {
  const res = await apiJson<{ suggestions: GameSuggestion[] }>(
    '/api/suggestions/mine',
    {},
    token
  );
  return res.suggestions ?? [];
}

export async function fetchAdminSuggestionsApi(token: string): Promise<GameSuggestion[]> {
  const res = await apiJson<{ suggestions: GameSuggestion[] }>(
    '/api/admin/suggestions',
    {},
    token
  );
  return res.suggestions ?? [];
}

export async function reviewAdminSuggestionApi(
  token: string,
  id: string,
  status: Extract<SuggestionStatus, 'in_progress' | 'implemented' | 'rejected'>,
  adminNote?: string
): Promise<GameSuggestion> {
  const res = await apiJson<{ suggestion: GameSuggestion }>(
    `/api/admin/suggestions/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status, ...(adminNote !== undefined ? { adminNote } : {}) }),
    },
    token
  );
  return res.suggestion;
}

export async function sendSuggestionMessageApi(
  token: string,
  suggestionId: string,
  text: string
): Promise<GameSuggestion> {
  const res = await apiJson<{ suggestion: GameSuggestion }>(
    `/api/suggestions/${encodeURIComponent(suggestionId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({ text }),
    },
    token
  );
  return res.suggestion;
}

export function getActiveCareer(account: UserAccount | null): CareerState | null {
  if (!account || !account.activeCareerId) return null;
  return account.careers.find((c) => c.id === account.activeCareerId) ?? null;
}

export function cacheOnlineAccount(account: UserAccount): void {
  try {
    if (account.id === 'offline_solo') return;
    localStorage.setItem(CACHED_ONLINE_ACCOUNT_KEY, JSON.stringify(account));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedOnlineAccount(): UserAccount | null {
  try {
    const raw = localStorage.getItem(CACHED_ONLINE_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserAccount;
    if (!parsed || !parsed.id || !Array.isArray(parsed.careers)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getOrCreateOfflineSoloAccount(): UserAccount {
  try {
    const raw = localStorage.getItem(OFFLINE_SOLO_ACCOUNT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as UserAccount;
      if (parsed && parsed.id && Array.isArray(parsed.careers)) {
        return parsed;
      }
    }
  } catch {
    // Recreate if corrupted
  }

  const legacy = getLegacyLocalCareers().slice(0, MAX_CAREERS_PER_ACCOUNT);
  const initial: UserAccount = {
    id: 'offline_solo',
    displayName: 'حساب أوفلاين (على الجهاز)',
    email: 'local@offline',
    passwordHash: '',
    createdAt: new Date().toISOString(),
    activeCareerId: legacy[0]?.id ?? null,
    careers: legacy,
  };
  saveLocalAccountSnapshot(initial);
  return initial;
}

export function saveLocalAccountSnapshot(account: UserAccount): UserAccount {
  try {
    const key =
      account.id === 'offline_solo'
        ? OFFLINE_SOLO_ACCOUNT_KEY
        : CACHED_ONLINE_ACCOUNT_KEY;
    localStorage.setItem(key, JSON.stringify(account));
  } catch {
    // Ignore storage quota errors
  }
  return account;
}

export function createLocalCareer(
  account: UserAccount,
  career: CareerState
): UserAccount {
  if (account.careers.length >= MAX_CAREERS_PER_ACCOUNT) {
    throw new Error(`تم الوصول للحد الأقصى (${MAX_CAREERS_PER_ACCOUNT} مهن).`);
  }
  const updated: UserAccount = {
    ...account,
    activeCareerId: career.id,
    careers: [career, ...account.careers.filter((c) => c.id !== career.id)],
  };
  return saveLocalAccountSnapshot(updated);
}

export function selectLocalCareer(
  account: UserAccount,
  careerId: string
): UserAccount {
  const updated: UserAccount = {
    ...account,
    activeCareerId: careerId,
  };
  return saveLocalAccountSnapshot(updated);
}

export function deleteLocalCareer(
  account: UserAccount,
  careerId: string
): UserAccount {
  const remaining = account.careers.filter((c) => c.id !== careerId);
  const nextActive =
    account.activeCareerId === careerId
      ? (remaining[0]?.id ?? null)
      : account.activeCareerId;
  const updated: UserAccount = {
    ...account,
    activeCareerId: nextActive,
    careers: remaining,
  };
  return saveLocalAccountSnapshot(updated);
}

export function getLegacyLocalCareers(): CareerState[] {
  try {
    const out: CareerState[] = [];
    const seen = new Set<string>();
    const v2Raw = localStorage.getItem('legend_career_accounts_v2');
    if (v2Raw) {
      const parsed = JSON.parse(v2Raw) as { accounts?: Array<{ careers?: CareerState[] }> };
      parsed.accounts?.forEach((acc) => {
        acc.careers?.forEach((c) => {
          if (c?.id && !seen.has(c.id)) {
            seen.add(c.id);
            out.push(c);
          }
        });
      });
    }
    const v1Raw = localStorage.getItem('legend_career_3d_v1');
    if (v1Raw) {
      const c = JSON.parse(v1Raw) as CareerState;
      if (c?.id && !seen.has(c.id)) {
        out.push(c);
      }
    }
    return out;
  } catch {
    return [];
  }
}
