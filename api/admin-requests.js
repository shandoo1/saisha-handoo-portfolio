const { dbRequest, escapeHtml, json, newToken, requireAdmin, requestJsonBody, sendEmail, hashToken } = require('../server/lib')

module.exports = async function adminRequests(request, response) {
  const admin = await requireAdmin(request)
  if (!admin) return json(response, 401, { error: 'Sign in with the authorized admin email.' })

  try {
    if (request.method === 'GET') {
      const result = await dbRequest(
        'elucia_access_requests?select=id,full_name,work_email,company,status,created_at,expires_at&order=created_at.desc',
      )
      if (!result.ok) throw new Error(`Supabase request list failed (${result.status}).`)
      return json(response, 200, { requests: await result.json() })
    }

    if (request.method !== 'POST') {
      response.setHeader('Allow', 'GET, POST')
      return json(response, 405, { error: 'Method not allowed.' })
    }

    const body = requestJsonBody(request)
    if (!body) return json(response, 400, { error: 'Please submit a valid review action.' })
    const { id, action } = body
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id) || !['approve', 'decline'].includes(action)) {
      return json(response, 400, { error: 'Invalid review action.' })
    }
    const lookup = await dbRequest(
      `elucia_access_requests?id=eq.${id}&select=id,full_name,work_email,company,status`,
    )
    if (!lookup.ok) throw new Error(`Supabase request lookup failed (${lookup.status}).`)
    const [row] = await lookup.json()
    if (!row) return json(response, 404, { error: 'Request not found.' })
    if (row.status !== 'pending') return json(response, 409, { error: 'This request has already been reviewed.' })

    if (action === 'decline') {
      const updated = await dbRequest(`elucia_access_requests?id=eq.${id}&status=eq.pending`, {
        method: 'PATCH',
        prefer: 'return=representation',
        body: JSON.stringify({
          status: 'declined',
          reviewed_at: new Date().toISOString(),
          reviewer_email: admin.email,
        }),
      })
      if (!updated.ok) throw new Error(`Supabase decline failed (${updated.status}).`)
      if (!(await updated.json()).length) {
        return json(response, 409, { error: 'This request has already been reviewed.' })
      }
      return json(response, 200, { message: 'Request declined.' })
    }

    const token = newToken()
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()
    const updated = await dbRequest(`elucia_access_requests?id=eq.${id}&status=eq.pending`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: JSON.stringify({
        status: 'approved',
        reviewed_at: new Date().toISOString(),
        reviewer_email: admin.email,
        token_hash: hashToken(token),
        expires_at: expiresAt,
      }),
    })
    if (!updated.ok) throw new Error(`Supabase approval failed (${updated.status}).`)
    if (!(await updated.json()).length) {
      return json(response, 409, { error: 'This request has already been reviewed.' })
    }

    const site = process.env.SITE_URL || 'https://saishahandoo.vercel.app'
    try {
      await sendEmail({
        to: row.work_email,
        subject: 'Your Elucia case study access',
        html: `<p>Hi ${escapeHtml(row.full_name)},</p><p>Your request to view the Elucia case study has been approved.</p><p><a href="${site}/elucia?access=${token}">Open the private case study</a></p><p>This private link expires in 48 hours.</p>`,
      })
    } catch (emailError) {
      const rollback = await dbRequest(
        `elucia_access_requests?id=eq.${id}&status=eq.approved&token_hash=eq.${hashToken(token)}`,
        {
          method: 'PATCH',
          prefer: 'return=minimal',
          body: JSON.stringify({
            status: 'pending',
            reviewed_at: null,
            reviewer_email: null,
            token_hash: null,
            expires_at: null,
          }),
        },
      )
      if (!rollback.ok) throw new Error(`Approval email failed and status rollback failed (${rollback.status}).`)
      throw emailError
    }
    return json(response, 200, { message: 'Request approved and access email sent.' })
  } catch (error) {
    console.error('Elucia admin request failed:', error)
    return json(response, 500, { error: 'Could not complete that review. Please try again.' })
  }
}
