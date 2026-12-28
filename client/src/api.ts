/** API base: '/api' in dev (Vite proxy strips it); absolute URL in APK/production builds via VITE_API_URL. */
const API_BASE = import.meta.env.DEV
  ? "/api"
  : (
      (import.meta.env as { VITE_API_URL?: string } | undefined)?.VITE_API_URL ??
      "/api"
    ).replace(/\/+$/, "");

/**
 * Public origin for shareable links (invite URLs).
 * In the Capacitor APK the WebView origin is localhost, which produces links
 * nobody can open — so production builds set VITE_PUBLIC_URL to the hosted web app.
 */
export const PUBLIC_ORIGIN = (
  (import.meta.env as { VITE_PUBLIC_URL?: string } | undefined)?.VITE_PUBLIC_URL ??
  window.location.origin
).replace(/\/+$/, "");

/**
 * Access token held in memory (not localStorage). Populated after login/signup
 * or after a successful refresh. Cleared on logout.
 */
let accessToken: string | null = null;

/** Refresh token held in memory + localStorage. Survives page reloads. */
let refreshToken: string | null = null;

/** Single-flight mutex for refresh — only one POST /auth/refresh at a time. */
let refreshPromise: Promise<string | null> | null = null;

/** Callbacks waiting on an in-flight refresh. */
let refreshWaiters: Array<(token: string | null) => void> = [];

/** Optional listener invoked when a refresh is definitively rejected (401/403). */
let onSessionExpiredListener: (() => void) | null = null;

/** Register a callback fired when the server definitively rejects the session. */
export function setOnSessionExpired(listener: (() => void) | null) {
  onSessionExpiredListener = listener;
}

/**
 * Set the in-memory access token. Called after login/signup/refresh.
 */
export function setAccessToken(token: string | null) {
  accessToken = token;
  if (token === null) {
    cacheClear();
  }
}

/** Get the current in-memory access token. */
export function getAccessToken(): string | null {
  return accessToken;
}

/** Clear the access token and cache. */
export function clearAccessToken() {
  setAccessToken(null);
}

/** Clear the refresh token from memory and localStorage. */
export function clearRefreshToken() {
  setRefreshToken(null);
}

/** Clear all auth tokens. */
export function clearAuthTokens() {
  clearAccessToken();
  clearRefreshToken();
}

/**
 * Set the refresh token in memory and localStorage.
 * `undefined` is ignored on purpose: a response that omits the field must
 * never wipe a valid stored token (that omission caused the original
 * logout-on-every-refresh bug). Only an explicit `null` clears the session.
 */
export function setRefreshToken(token: string | null | undefined) {
  if (token === undefined) return;
  refreshToken = token;
  if (typeof localStorage !== "undefined") {
    if (token) {
      localStorage.setItem("yuno_refresh_token", token);
    } else {
      localStorage.removeItem("yuno_refresh_token");
    }
  }
}

/**
 * Get the current refresh token. Storage is read first so a tab picks up
 * rotations performed by other tabs; memory is the fallback for environments
 * without localStorage. The two are always written together, so they never
 * disagree within a single tab.
 */
export function getRefreshToken(): string | null {
  if (typeof localStorage !== "undefined") {
    const stored = localStorage.getItem("yuno_refresh_token");
    if (stored) return stored;
  }
  return refreshToken;
}

/** GET cache: key = path, value = { data, expiry }. TTL 30s. */
const cache = new Map<string, { data: unknown; expiry: number }>()
const CACHE_TTL = 30_000
/** Maximum positive value storable by the PostgreSQL `Int` money columns. */
export const MAX_AMOUNT_PAISE = 2_147_483_647

/** Generate an idempotency key for mutation requests, so retries (e.g. after a
 * 401 + refresh) don't create duplicate expenses or settlements. */
function generateIdempotencyKey(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 14)}`
}

function cacheGet<T>(key: string): T | null {
  const entry = cache.get(key)
  if (!entry || Date.now() > entry.expiry) {
    cache.delete(key)
    return null
  }
  return entry.data as T
}

function cacheSet<T>(key: string, data: T) {
  cache.set(key, { data, expiry: Date.now() + CACHE_TTL })
}

function cacheClear() {
  cache.clear()
}

export type User = {
  id: string
  email: string
  name: string
  phone: string
  role: string
  upiId: string | null
}

export type Friendship = {
  id: string
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED'
  requestedById: string
  friend: User
  direction: 'incoming' | 'outgoing' | null
  updatedAt: string
}

export type SplitMode = 'NONE' | 'EQUAL' | 'CUSTOM'

export type Expense = {
  id: string
  friendshipId: string
  title: string
  amountPaise: number
  paidBy: User
  addedBy: User
  splitMode: SplitMode
  /** CUSTOM only: the non-payer's share in paise. */
  otherSharePaise: number | null
  createdAt: string
  updatedAt: string
}

export type SettlementMethod = 'UPI' | 'CASH' | 'OTHER'
export type SettlementStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED'

export type Settlement = {
  id: string
  friendshipId: string
  payer: User
  payee: User
  amountPaise: number
  method: SettlementMethod
  status: SettlementStatus
  upiRefId: string | null
  note: string | null
  addedBy: User
  createdAt: string
  confirmedAt: string | null
}

export type Balance = {
  friendshipId: string
  netPaise: number
  youOwePaise: number
  friendOwesPaise: number
  pendingToPayPaise: number
  pendingToGetPaise: number
}

export type ActivityItem =
  | { kind: 'expense'; at: string; expense: Expense }
  | { kind: 'settlement'; at: string; settlement: Settlement }

export type NotificationType =
  | 'FRIEND_REQUEST'
  | 'FRIEND_ACCEPTED'
  | 'EXPENSE_ADDED'
  | 'SETTLEMENT_RECORDED'

export type AppNotification = {
  id: string
  type: NotificationType
  actor: { id: string; name: string }
  friendshipId: string | null
  data: { title?: string; amountPaise?: number } | null
  read: boolean
  readAt: string | null
  createdAt: string
}

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
    this.name = 'ApiError'
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isGet = !init.method || init.method === 'GET'
  const skipCache = init.cache === 'no-store'
  const cacheKey = isGet && !skipCache ? `${API_BASE}${path}` : null

  if (!isGet) cacheClear()
  if (isGet && skipCache) cache.delete(`${API_BASE}${path}`)

  if (cacheKey) {
    const cached = cacheGet<T>(cacheKey)
    if (cached) return cached
  }

  const headers = new Headers(init.headers)
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json')
  }
  if (!isGet && !path.startsWith('/auth/') && !headers.has('Idempotency-Key')) {
    headers.set('Idempotency-Key', generateIdempotencyKey())
  }

  const token = getAccessToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  })

  // Handle 401 — attempt single-flight refresh (never on refresh/login endpoints)
  if (res.status === 401 && !path.startsWith('/auth/refresh') && !path.startsWith('/auth/login')) {
    const newToken = await refreshAccessToken()
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`)
      const retryRes = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers,
        credentials: 'include',
      })
      const retryData = await retryRes.json().catch(() => ({}))
      if (!retryRes.ok) {
        throw new ApiError((retryData as { error?: string }).error || retryRes.statusText, retryRes.status)
      }
      if (cacheKey) cacheSet(cacheKey, retryData)
      return retryData as T
    }
    // Refresh failed — clear token and let the caller handle it
    clearAccessToken()
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new ApiError((data as { error?: string }).error || res.statusText, res.status)
  }

  if (cacheKey) cacheSet(cacheKey, data)
  return data as T
}

/**
 * Single-flight refresh: only one POST /auth/refresh at a time per tab, and
 * only one across tabs (Web Locks). Concurrent 401s await the same promise
 * and retry once with the new token.
 *
 * Session tokens are discarded ONLY on a definitive 401/403 from the server.
 * Network errors, rate limits (429) and 5xx keep the stored token, so a
 * transient failure (offline, API cold start) never logs the user out.
 */
async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise
  }

  refreshPromise = (async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.locks) {
        // Serialize rotation across tabs: without this, two tabs presenting
        // the same refresh token concurrently would trip the server's reuse
        // detection and revoke the whole session family (both tabs logged
        // out). After waiting, getRefreshToken() reads localStorage first,
        // so this tab rotates the token the other tab just stored.
        return await navigator.locks.request("yuno_token_refresh", () =>
          runRefresh(),
        )
      }
      return await runRefresh()
    } finally {
      refreshPromise = null
      // Resolve all waiters with the current token
      const token = getAccessToken()
      const waiters = refreshWaiters.splice(0, refreshWaiters.length)
      for (const w of waiters) w(token)
    }
  })()

  return refreshPromise
}

/** Perform one refresh round-trip. Must run while holding the refresh lock. */
async function runRefresh(): Promise<string | null> {
  const rt = getRefreshToken();
  // No stored token? Try a cookie-only exchange — the server accepts its
  // httpOnly refresh cookie, which keeps sessions alive even when
  // localStorage is empty or unavailable (private mode, WebView quirks).
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(rt ? { 'Authorization': `Bearer ${rt}` } : {}),
      },
      credentials: 'include',
    })
    if (!res.ok) {
      // A definitive rejection ends the session; anything else (429, 5xx)
      // is transient — keep the token so the next attempt can succeed.
      if (res.status === 401 || res.status === 403) {
        if (rt) clearAuthTokens()
        onSessionExpiredListener?.()
      }
      return null
    }
    const data = await res.json().catch(() => ({}))
    const token = data.accessToken as string | undefined
    const newRefreshToken = data.refreshToken as string | undefined
    if (!token) {
      // Malformed 200 — retry later rather than destroying a valid session.
      return null
    }
    setAccessToken(token)
    if (newRefreshToken) {
      setRefreshToken(newRefreshToken)
    }
    return token
  } catch {
    // Network error (offline, server restarting) — never clear the stored
    // token here; the caller retries on the next request or page load.
    return null
  }
}

/** Register a waiter for an in-flight refresh. */
export function onRefresh(callback: (token: string | null) => void) {
  if (refreshPromise) {
    refreshWaiters.push(callback)
  } else {
    callback(getAccessToken())
  }
}

export const api = {
  signup: (body: { name: string; email: string; phone: string; password: string }) =>
    request<{ accessToken: string; refreshToken: string; user: User }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<{ accessToken: string; refreshToken: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  me: () => request<{ user: User }>('/auth/me'),
  updateMe: (body: { name?: string; phone?: string }) =>
    request<{ user: User }>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  updateUpi: (upiId: string | null) =>
    request<{ user: User }>('/users/me/upi', {
      method: 'PATCH',
      body: JSON.stringify({ upiId }),
    }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/auth/password', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  forgotPassword: (email: string) =>
    request<{ ok: boolean }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (token: string, newPassword: string) =>
    request<{ ok: boolean }>('/auth/reset-password/' + encodeURIComponent(token), {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    }),
  searchUser: (email: string) =>
    request<{ user: User | null }>(
      `/users/search?email=${encodeURIComponent(email)}`,
    ),
  getUser: (id: string) =>
    request<{ user: User }>(`/users/${encodeURIComponent(id)}`),
  listFriendships: (status?: 'PENDING' | 'ACCEPTED', fresh = false) =>
    request<{ friendships: Friendship[] }>(
      `/friendships${status ? `?status=${status}` : ''}`,
      fresh ? { cache: 'no-store' } : {},
    ),
  sendFriendRequest: (email: string) =>
    request<{ friendship: Friendship }>('/friendships', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  sendFriendRequestById: (userId: string) =>
    request<{ friendship: Friendship }>('/friendships', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),
  respondFriendRequest: (id: string, action: 'accept' | 'reject') =>
    request<{ friendship: Friendship }>(`/friendships/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    }),
  removeFriend: (id: string) =>
    request<{ ok: boolean }>(`/friendships/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  cancelFriendRequest: (id: string) =>
    request<{ ok: boolean }>(
      `/friendships/${encodeURIComponent(id)}/cancel`,
      { method: 'DELETE' },
    ),
  getFriendship: (friendshipId: string) =>
    request<{ friendship: Friendship }>(
      `/friendships/${encodeURIComponent(friendshipId)}`,
    ),

  listExpenses: (
    friendshipId: string,
    cursor?: string,
    limit = 50,
    fresh = false,
  ) =>
    request<{ expenses: Expense[]; nextCursor: string | null }>(
      `/expenses?friendshipId=${encodeURIComponent(friendshipId)}${
        cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""
      }&limit=${limit}`,
      fresh ? { cache: 'no-store' } : {},
    ),
  getExpense: (id: string) =>
    request<{ expense: Expense }>(`/expenses/${encodeURIComponent(id)}`),
  createExpense: (body: {
    friendshipId: string
    title: string
    amountPaise: number
    paidById: string
    splitMode: SplitMode
    otherSharePaise?: number
  }) =>
    request<{ expense: Expense }>('/expenses', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: {
        'Idempotency-Key': generateIdempotencyKey(),
      },
    }),
  updateExpense: (
    id: string,
    body: {
      title?: string
      amountPaise?: number
      paidById?: string
      splitMode?: SplitMode
      otherSharePaise?: number
    },
  ) =>
    request<{ expense: Expense }>(`/expenses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteExpense: (id: string) =>
    request<{ ok: boolean }>(`/expenses/${id}`, { method: 'DELETE' }),

  listSettlements: (friendshipId: string, fresh = false) =>
    request<{ settlements: Settlement[] }>(
      `/settlements?friendshipId=${encodeURIComponent(friendshipId)}`,
      fresh ? { cache: 'no-store' } : {},
    ),
  createSettlement: (body: {
    payerId: string
    payeeId: string
    amountPaise: number
    method: SettlementMethod
    upiRefId?: string | null
    note?: string | null
  }) =>
    request<{ settlement: Settlement }>('/settlements', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: {
        'Idempotency-Key': generateIdempotencyKey(),
      },
    }),
  confirmSettlement: (id: string) =>
    request<{ settlement: Settlement }>(
      `/settlements/${encodeURIComponent(id)}/confirm`,
      { method: 'PATCH' },
    ),
  rejectSettlement: (id: string) =>
    request<{ settlement: Settlement }>(
      `/settlements/${encodeURIComponent(id)}/reject`,
      { method: 'PATCH' },
    ),
  editSettlement: (id: string, amountPaise: number) =>
    request<{ settlement: Settlement }>(`/settlements/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ amountPaise }),
    }),
  deleteSettlement: (id: string) =>
    request<{ ok: boolean }>(`/settlements/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getBalance: (friendshipId: string, fresh = false) =>
    request<Balance>(
      `/balances/${encodeURIComponent(friendshipId)}`,
      fresh ? { cache: 'no-store' } : {},
    ),
  getAllBalances: (fresh = false) =>
    request<{ balances: Balance[] }>(
      '/balances',
      fresh ? { cache: 'no-store' } : {},
    ),

  getActivity: (friendshipId: string, fresh = false) =>
    request<{ activity: ActivityItem[] }>(
      `/activity/${encodeURIComponent(friendshipId)}`,
      fresh ? { cache: 'no-store' } : {},
    ),

  listNotifications: (limit = 20) =>
    request<{ notifications: AppNotification[] }>(
      `/notifications?limit=${limit}`,
      { cache: 'no-store' },
    ),
  unreadNotificationCount: () =>
    request<{ count: number }>('/notifications/unread-count', {
      cache: 'no-store',
    }),
  markNotificationRead: (id: string) =>
    request<{ notification: AppNotification }>(
      `/notifications/${encodeURIComponent(id)}/read`,
      { method: 'POST' },
    ),
  markAllNotificationsRead: () =>
    request<{ updated: number }>('/notifications/read-all', {
      method: 'POST',
    }),
  deleteNotification: (id: string) =>
    request<{ ok: boolean }>(
      `/notifications/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),

  listInvitation: () =>
    request<{ invitation: { token: string; expiresAt: string } | null }>(
      '/invitations',
    ),
  createInvitation: () =>
    request<{ invitation: { token: string; expiresAt: string } }>(
      '/invitations',
      { method: 'POST' },
    ),
  revokeInvitation: () =>
    request<{ ok: boolean }>('/invitations', { method: 'DELETE' }),
  resolveInvitation: (token: string) =>
    request<{ valid: true; inviter: { id: string; name: string } }>(
      `/invitations/${encodeURIComponent(token)}/resolve`,
    ),
  acceptInvitation: (token: string) =>
    request<{ friendshipId: string; inviterId: string; recipientId: string }>(
      `/invitations/${encodeURIComponent(token)}/accept`,
      { method: 'POST' },
    ),
  streamFriendshipUpdates: async (
    friendshipId: string | null,
    onUpdate: () => void,
    signal: AbortSignal,
    lastEventIdRef?: { current: string | null },
  ) => {
    let token = getAccessToken()
    if (!token) {
      token = await refreshAccessToken()
      if (!token) throw new ApiError('Unauthorized', 401)
    }

    const path = friendshipId
      ? `/events?friendshipId=${encodeURIComponent(friendshipId)}`
      : '/events'

    const openStream = (bearer: string) =>
      fetch(`${API_BASE}${path}`, {
        headers: {
          Authorization: `Bearer ${bearer}`,
          ...(lastEventIdRef?.current ? { 'Last-Event-ID': lastEventIdRef.current } : {}),
        },
        cache: 'no-store',
        credentials: 'include',
        signal,
      })

    let response = await openStream(token)
    if (response.status === 401) {
      const refreshed = await refreshAccessToken()
      if (refreshed) {
        response = await openStream(refreshed)
      }
    }
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      throw new ApiError(
        (data as { error?: string }).error || response.statusText,
        response.status,
      )
    }
    if (!response.body) throw new Error('Realtime stream is unavailable')

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) return
        buffer += decoder.decode(value, { stream: true })
        const frames = buffer.split(/\r?\n\r?\n/)
        buffer = frames.pop() ?? ''
        for (const frame of frames) {
          const lines = frame.split(/\r?\n/)
          for (const line of lines) {
            if (line.startsWith('id:')) {
              const eventId = line.slice(3).trim()
              if (eventId && lastEventIdRef) lastEventIdRef.current = eventId
            }
          }
          if (
            lines.some((line) =>
              line === 'event: friendship.connected' ||
              line === 'event: friendship.updated' ||
              line === 'event: friendship.removed',
            )
          ) {
            onUpdate()
          }
        }
      }
    } finally {
      reader.releaseLock()
    }
  },
  /** ── Admin API methods ── */
  adminGetStats: () =>
    request<AdminStats>('/admin/stats', { cache: 'no-store' }),

  adminGetUsers: (
    cursor?: string,
    limit = 50,
    search?: string,
  ) =>
    request<{ users: AdminUser[]; nextCursor: string | null }>(
      `/admin/users?cursor=${encodeURIComponent(cursor ?? '')}&limit=${limit}${
        search ? `&search=${encodeURIComponent(search)}` : ''
      }`,
      { cache: 'no-store' },
    ),

  adminUpdateUserRole: (id: string, role: 'ADMIN' | 'USER') =>
    request<{ user: AdminUser }>(`/admin/users/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),

  adminGetFriendships: (
    cursor?: string,
    limit = 50,
    status?: string,
  ) =>
    request<{ friendships: AdminFriendship[]; nextCursor: string | null }>(
      `/admin/friendships?cursor=${encodeURIComponent(cursor ?? '')}&limit=${limit}${
        status ? `&status=${encodeURIComponent(status)}` : ''
      }`,
      { cache: 'no-store' },
    ),

  adminDeleteFriendship: (id: string) =>
    request<{ ok: boolean }>(`/admin/friendships/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  adminGetExpenses: (
    cursor?: string,
    limit = 50,
    cleared?: 'active' | 'cleared',
  ) =>
    request<{ expenses: AdminExpense[]; nextCursor: string | null }>(
      `/admin/expenses?cursor=${encodeURIComponent(cursor ?? '')}&limit=${limit}${
        cleared ? `&cleared=${encodeURIComponent(cleared)}` : ''
      }`,
      { cache: 'no-store' },
    ),

  adminDeleteExpense: (id: string) =>
    request<{ ok: boolean }>(`/admin/expenses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  adminGetSettlements: (
    cursor?: string,
    limit = 50,
    status?: 'PENDING' | 'CONFIRMED' | 'REJECTED',
  ) =>
    request<{ settlements: AdminSettlement[]; nextCursor: string | null }>(
      `/admin/settlements?cursor=${encodeURIComponent(cursor ?? '')}&limit=${limit}${
        status ? `&status=${encodeURIComponent(status)}` : ''
      }`,
      { cache: 'no-store' },
    ),

  adminDeleteSettlement: (id: string) =>
    request<{ ok: boolean }>(`/admin/settlements/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  adminGetInvitations: (cursor?: string, limit = 50) =>
    request<{ invitations: AdminInvitation[]; nextCursor: string | null }>(
      `/admin/invitations?cursor=${encodeURIComponent(cursor ?? '')}&limit=${limit}`,
      { cache: 'no-store' },
    ),

  adminRevokeInvitation: (id: string) =>
    request<{ ok: boolean }>(`/admin/invitations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  adminGetNotifications: (
    cursor?: string,
    limit = 50,
    read?: 'read' | 'unread',
  ) =>
    request<{ notifications: AdminNotification[]; nextCursor: string | null }>(
      `/admin/notifications?cursor=${encodeURIComponent(cursor ?? '')}&limit=${limit}${
        read ? `&read=${encodeURIComponent(read)}` : ''
      }`,
      { cache: 'no-store' },
    ),
  logout: async () => {
    const rt = getRefreshToken()
    await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(rt ? { 'Authorization': `Bearer ${rt}` } : {}),
      },
      credentials: 'include',
    }).catch(() => { /* ignore — logout is best-effort */ })
  },
  refresh: async () => {
    const token = await refreshAccessToken()
    if (!token) {
      throw new ApiError('Refresh failed', 401)
    }
    return { accessToken: token, refreshToken: getRefreshToken() }
  },
  sendOtp: (body: { phone: string; purpose: 'SIGNUP' | 'LOGIN' | 'PASSWORD_RESET' }) =>
    request<{ status: 200; code?: string }>('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  verifyOtp: (body: { phone: string; code: string; purpose: 'SIGNUP' | 'LOGIN' | 'PASSWORD_RESET' }) =>
    request<{ status: 200; userId?: string; userExists: boolean }>('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  resendOtp: (body: { phone: string; purpose: 'SIGNUP' | 'LOGIN' | 'PASSWORD_RESET' }) =>
    request<{ status: 200; code?: string }>('/auth/resend-otp', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
}

/** ── Admin types ── */

export type AdminUser = {
  id: string
  email: string
  name: string
  phone: string
  role: string
  upiId: string | null
  createdAt: string
}

export type AdminStats = {
  totalUsers: number
  totalFriendships: number
  friendshipsByStatus: { status: string; count: number }[]
  totalExpenses: number
  activeExpenses: number
  clearedExpenses: number
  totalSettlements: number
  settledSettlements: number
  pendingSettlements: number
  rejectedSettlements: number
  totalInvitations: number
  activeInvitations: number
  expiredInvitations: number
  revokedInvitations: number
  totalNotifications: number
  unreadNotifications: number
}

export type AdminFriendship = {
  id: string
  user1Id: string
  user2Id: string
  user1Name: string
  user2Name: string
  status: string
  expenseCount: number
  settlementCount: number
}

export type AdminExpense = {
  id: string
  friendshipId: string
  title: string
  amountPaise: number
  paidById: string
  paidByName: string
  addedById: string
  addedByName: string
  splitMode: string
  otherSharePaise: number | null
  clearedAt: string | null
  createdAt: string
}

export type AdminSettlement = {
  id: string
  friendshipId: string
  payerId: string
  payerName: string
  payeeId: string
  payeeName: string
  amountPaise: number
  method: string
  status: string
  clearedAt: string | null
  createdAt: string
}

export type AdminInvitation = {
  id: string
  token: string
  inviterId: string
  inviterName: string
  expiresAt: string
  revokedAt: string | null
  expired: boolean
}

export type AdminNotification = {
  id: string
  userId: string
  userName: string
  actorId: string
  actorName: string
  type: string
  friendshipId: string | null
  readAt: string | null
  createdAt: string
}

/** Parse a rupee string like "123.45" into integer paise without float math. Returns null on invalid input. Pass allowZero for split shares, where ₹0 is valid. */
export function parseRupeesToPaise(value: string, allowZero = false): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parts = trimmed.split('.')
  if (parts.length > 2) return null
  const rupees = parts[0]
  const paise = parts[1] ?? ''
  if (!/^\d+$/.test(rupees)) return null
  if (!/^\d{0,2}$/.test(paise)) return null
  const rupeesNum = parseInt(rupees, 10)
  const paiseNum = paise ? parseInt(paise.padEnd(2, '0'), 10) : 0
  const total = rupeesNum * 100 + paiseNum
  if (!Number.isSafeInteger(total) || total > MAX_AMOUNT_PAISE) return null
  if (total === 0 && !allowZero) return null
  return total
}

/** Format integer paise as ₹ display string (always 2 decimals). */
export function formatPaise(paise: number): string {
  const rupees = paise / 100
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}
