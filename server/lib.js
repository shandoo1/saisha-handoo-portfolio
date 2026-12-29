const { createHash, randomBytes } = require('node:crypto')

function json(response, status, body) {
  response.status(status)
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.end(JSON.stringify(body))
}

function requestJsonBody(request) {
  const body = request.body
  if (body === undefined || body === null) return {}
  if (typeof body === 'object' && !Buffer.isBuffer(body) && !Array.isArray(body)) return body

  const text = Buffer.isBuffer(body) ? body.toString('utf8') : typeof body === 'string' ? body : null
  if (text === null) return null
  try {
    const parsed = JSON.parse(text)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function getConfig() {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Supabase server environment is not configured.')
  }
  return { url: SUPABASE_URL.replace(/\/$/, ''), key: SUPABASE_SERVICE_ROLE_KEY }
}

async function dbRequest(path, options = {}) {
  const { url, key } = getConfig()
  return fetch(`${url}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(options.prefer ? { Prefer: options.prefer } : {}),
      ...options.headers,
    },
  })
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

function newToken() {
  return randomBytes(32).toString('hex')
}

async function validAccess(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null
  const response = await dbRequest(
    `elucia_access_requests?token_hash=eq.${hashToken(token)}&status=eq.approved&select=id,full_name,expires_at`,
  )
  if (!response.ok) throw new Error(`Supabase access lookup failed (${response.status}).`)
  const [row] = await response.json()
  if (!row || !row.expires_at || Date.parse(row.expires_at) <= Date.now()) return null
  return row
}

async function sendEmail({ to, subject, html }) {
  const { RESEND_API_KEY, RESEND_FROM_EMAIL } = process.env
  if (!RESEND_API_KEY || !RESEND_FROM_EMAIL) {
    throw new Error('Resend environment is not configured.')
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: RESEND_FROM_EMAIL, to: [to], subject, html }),
  })
  if (!response.ok) throw new Error(`Resend email send failed (${response.status}).`)
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character])
}

async function requireAdmin(request) {
  const token = (request.headers.authorization || '').replace(/^Bearer\s+/i, '')
  const expectedEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase()
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = process.env
  if (!token || !expectedEmail || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null
  const response = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
  })
  if (!response.ok) return null
  const user = await response.json()
  return user.email?.toLowerCase() === expectedEmail ? user : null
}

module.exports = {
  dbRequest,
  escapeHtml,
  hashToken,
  json,
  newToken,
  requireAdmin,
  requestJsonBody,
  sendEmail,
  validAccess,
}
