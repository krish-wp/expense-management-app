const TOKEN_KEY = 'expense_token'

/** API base: '/api' in dev (Vite proxy strips it); absolute URL in APK/production builds via VITE_API_URL. */
const API_BASE = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/+$/, '')

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export type User = { id: string; email: string; name: string; phone: string }

export type Friendship = {
  id: string
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED'
  requestedById: string
  friend: User
  direction: 'incoming' | 'outgoing' | null
}

export type SplitMode = 'NONE' | 'EQUAL'

export type Expense = {
  id: string
  friendshipId: string
  title: string
  amountPaise: number
  paidBy: User
  addedBy: User
  splitMode: SplitMode
  createdAt: string
  updatedAt: string
}

export type Settlement = {
  id: string
  friendshipId: string
  fromUser: User
  toUser: User
  amountPaise: number
  addedBy: User
  createdAt: string
}

export type Balance = {
  friendshipId: string
  netPaise: number
  youOwePaise: number
  friendOwesPaise: number
}

export type ActivityItem =
  | { kind: 'expense'; at: string; expense: Expense }
  | { kind: 'settlement'; at: string; settlement: Settlement }

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json')
  }
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || res.statusText)
  }
  return data as T
}

export const api = {
  signup: (body: { name: string; email: string; phone: string; password: string }) =>
    request<{ token: string; user: User }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  me: () => request<{ user: User }>('/auth/me'),
  updateMe: (body: { name?: string; phone?: string }) =>
    request<{ user: User }>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/auth/password', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  searchUser: (email: string) =>
    request<{ user: User | null }>(
      `/users/search?email=${encodeURIComponent(email)}`,
    ),
  listFriendships: (status?: 'PENDING' | 'ACCEPTED') =>
    request<{ friendships: Friendship[] }>(
      `/friendships${status ? `?status=${status}` : ''}`,
    ),
  sendFriendRequest: (email: string) =>
    request<{ friendship: Friendship }>('/friendships', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  respondFriendRequest: (id: string, action: 'accept' | 'reject') =>
    request<{ friendship: Friendship }>(`/friendships/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    }),

  listExpenses: (friendshipId: string) =>
    request<{ expenses: Expense[] }>(
      `/expenses?friendshipId=${encodeURIComponent(friendshipId)}`,
    ),
  getExpense: (id: string) =>
    request<{ expense: Expense }>(`/expenses/${encodeURIComponent(id)}`),
  createExpense: (body: {
    friendshipId: string
    title: string
    amountPaise: number
    paidById: string
    splitMode: SplitMode
  }) =>
    request<{ expense: Expense }>('/expenses', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateExpense: (
    id: string,
    body: {
      title?: string
      amountPaise?: number
      paidById?: string
      splitMode?: SplitMode
    },
  ) =>
    request<{ expense: Expense }>(`/expenses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteExpense: (id: string) =>
    request<{ ok: boolean }>(`/expenses/${id}`, { method: 'DELETE' }),

  listSettlements: (friendshipId: string) =>
    request<{ settlements: Settlement[] }>(
      `/settlements?friendshipId=${encodeURIComponent(friendshipId)}`,
    ),
  createSettlement: (body: {
    friendshipId: string
    fromUserId: string
    toUserId: string
    amountPaise: number
  }) =>
    request<{ settlement: Settlement }>('/settlements', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getBalance: (friendshipId: string) =>
    request<Balance>(`/balances/${encodeURIComponent(friendshipId)}`),
  getAllBalances: () => request<{ balances: Balance[] }>('/balances'),

  getActivity: (friendshipId: string) =>
    request<{ activity: ActivityItem[] }>(
      `/activity/${encodeURIComponent(friendshipId)}`,
    ),
}

/** Parse a rupee string like "123.45" into integer paise without float math. Returns null on invalid input. */
export function parseRupeesToPaise(value: string): number | null {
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
  if (total <= 0) return null
  return total
}

/** Format integer paise as ₹ display string (no decimals when whole). */
export function formatPaise(paise: number): string {
  const rupees = paise / 100
  const whole = paise % 100 === 0
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}
