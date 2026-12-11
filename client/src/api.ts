const TOKEN_KEY = 'expense_token'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export type User = { id: string; email: string; name: string }

export type Friendship = {
  id: string
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED'
  requestedById: string
  friend: User
  direction: 'incoming' | 'outgoing' | null
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json')
  }
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const res = await fetch(`/api${path}`, { ...init, headers })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || res.statusText)
  }
  return data as T
}

export const api = {
  signup: (body: { name: string; email: string; password: string }) =>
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
}
