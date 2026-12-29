const { json, validAccess } = require('../server/lib')

module.exports = async function eluciaCase(request, response) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET')
    return json(response, 405, { error: 'Method not allowed.' })
  }
  try {
    const access = await validAccess(request.query.access)
    if (!access) return json(response, 410, { error: 'This access link has expired or is invalid.' })
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET = 'elucia-private' } = process.env
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return json(response, 500, { error: 'Private case study storage is not configured.' })
    }
    const stored = await fetch(
      `${SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/${encodeURIComponent(SUPABASE_STORAGE_BUCKET)}/case-study.html`,
      { headers: { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` } },
    )
    if (!stored.ok) throw new Error(`Supabase private case fetch failed (${stored.status}).`)
    return json(response, 200, {
      html: (await stored.text()).replaceAll('__ACCESS_TOKEN__', encodeURIComponent(request.query.access)),
      expiresAt: access.expires_at,
    })
  } catch (error) {
    console.error('Elucia case verification failed:', error)
    return json(response, 500, { error: 'Unable to verify access right now.' })
  }
}
