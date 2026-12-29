const { json, validAccess } = require('../server/lib')

module.exports = async function eluciaAsset(request, response) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET')
    return json(response, 405, { error: 'Method not allowed.' })
  }
  try {
    const access = await validAccess(request.query.access)
    if (!access) return json(response, 410, { error: 'This access link has expired or is invalid.' })

    const file = request.query.file
    if (typeof file !== 'string' || !/^(?:elucia\.png|assets\/[A-Za-z0-9_./-]+)$/.test(file) || file.split('/').includes('..')) {
      return json(response, 404, { error: 'Asset not found.' })
    }
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET = 'elucia-private' } = process.env
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return json(response, 500, { error: 'Private asset storage is not configured.' })
    }
    const storagePath = file.split('/').map(encodeURIComponent).join('/')
    const stored = await fetch(
      `${SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/${encodeURIComponent(SUPABASE_STORAGE_BUCKET)}/${storagePath}`,
      { headers: { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` } },
    )
    if (!stored.ok) {
      if (stored.status === 404) return json(response, 404, { error: 'Asset not found.' })
      throw new Error(`Supabase private asset fetch failed (${stored.status}).`)
    }
    const extension = file.split('.').pop().toLowerCase()
    const type = extension === 'mp4' ? 'video/mp4' : extension === 'png' ? 'image/png' : 'image/jpeg'
    response.setHeader('Content-Type', type)
    response.setHeader('Cache-Control', 'private, no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.end(Buffer.from(await stored.arrayBuffer()))
  } catch (error) {
    console.error('Elucia asset request failed:', error)
    return json(response, 500, { error: 'Unable to load this asset.' })
  }
}
