const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(message, status = 0, fieldErrors = {}) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

function query(params) {
  const qs = new URLSearchParams()
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, v)
  })
  const s = qs.toString()
  return s ? `?${s}` : ''
}

async function request(path, { method = 'GET', body, params } = {}) {
  let response
  try {
    response = await fetch(`${BASE}${path}${query(params)}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('Cannot reach the server. Check that the backend is running.')
  }
  if (response.status === 204) return null
  let data = null
  try {
    data = await response.json()
  } catch {
    /* non-JSON body */
  }
  if (!response.ok) {
    const fieldErrors = {}
    ;(data?.errors || []).forEach((e) => {
      if (!fieldErrors[e.field]) fieldErrors[e.field] = e.message
    })
    throw new ApiError(data?.detail || `Request failed (${response.status}).`, response.status, fieldErrors)
  }
  return data
}

const crud = (resource) => ({
  list: (params) => request(`/${resource}`, { params }),
  get: (id) => request(`/${resource}/${id}`),
  create: (body) => request(`/${resource}`, { method: 'POST', body }),
  update: (id, body) => request(`/${resource}/${id}`, { method: 'PUT', body }),
  remove: (id) => request(`/${resource}/${id}`, { method: 'DELETE' }),
})

export const api = {
  stats: () => request('/dashboard/stats'),
  students: crud('students'),
  courses: crud('courses'),
  departments: crud('departments'),
}
