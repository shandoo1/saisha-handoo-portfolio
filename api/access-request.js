const { dbRequest, escapeHtml, json, requestJsonBody, sendEmail } = require('../server/lib')

module.exports = async function accessRequest(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST')
    return json(response, 405, { error: 'Method not allowed.' })
  }

  const body = requestJsonBody(request)
  if (!body) return json(response, 400, { error: 'Please submit a valid request.' })
  const { fullName, workEmail, company, website } = body
  if (website) return json(response, 400, { error: 'Unable to submit request.' })
  if (
    typeof fullName !== 'string' ||
    typeof workEmail !== 'string' ||
    (company !== undefined && typeof company !== 'string') ||
    !fullName.trim() ||
    !workEmail.trim()
  ) {
    return json(response, 400, { error: 'Please complete all required fields.' })
  }
  const normalizedEmail = workEmail.trim()
  if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return json(response, 400, { error: 'Enter a valid work email address.' })
  }

  const safeName = fullName.trim().slice(0, 120)
  const safeEmail = normalizedEmail.toLowerCase()
  const safeCompany = typeof company === 'string'
    ? company.trim().replace(/[\r\n]+/g, ' ').slice(0, 160)
    : ''

  try {
    const pending = await dbRequest(
      `elucia_access_requests?work_email=eq.${encodeURIComponent(safeEmail)}&status=eq.pending&select=id,full_name,work_email,company,created_at&limit=1`,
    )
    if (!pending.ok) throw new Error(`Supabase request check failed (${pending.status}).`)
    const [existingRequest] = await pending.json()
    let savedRequest = existingRequest
    if (!savedRequest) {
      const inserted = await dbRequest('elucia_access_requests', {
        method: 'POST',
        prefer: 'return=representation',
        body: JSON.stringify({
          full_name: safeName,
          work_email: safeEmail,
          company: safeCompany,
          status: 'pending',
        }),
      })
      if (!inserted.ok) throw new Error(`Supabase request insert failed (${inserted.status}).`)
      const [createdRequest] = await inserted.json()
      savedRequest = createdRequest
    }

    if (!savedRequest?.id || !savedRequest.created_at) {
      throw new Error('Supabase did not return the saved access request.')
    }
    const site = process.env.SITE_URL || 'https://saishahandoo.vercel.app'
    const requestedAt = new Date(savedRequest.created_at)
    if (Number.isNaN(requestedAt.valueOf())) throw new Error('Supabase returned an invalid request timestamp.')
    const requestTime = `${requestedAt.toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    })} UTC`
    const reviewLink = (action) => {
      const url = new URL('/admin', site)
      url.searchParams.set('request', savedRequest.id)
      url.searchParams.set('action', action)
      return escapeHtml(url.toString())
    }
    const companyLine = savedRequest.company
      ? `<p><strong>Company:</strong> ${escapeHtml(savedRequest.company)}</p>`
      : ''
    try {
      await sendEmail({
        to: 'saisha.handoo@gmail.com',
        subject: `Elucia access request from ${savedRequest.company || savedRequest.full_name}`,
        html: `<p><strong>New Elucia access request</strong></p><p><strong>Full name:</strong> ${escapeHtml(savedRequest.full_name)}</p><p><strong>Work email:</strong> ${escapeHtml(savedRequest.work_email)}</p>${companyLine}<p><strong>Requested at:</strong> ${escapeHtml(requestTime)}</p><p><a href="${reviewLink('approve')}" style="display:inline-block;padding:10px 14px;background:#0a0a0a;color:#fff;text-decoration:none">Approve access</a> &nbsp; <a href="${reviewLink('decline')}" style="display:inline-block;padding:10px 14px;border:1px solid #0a0a0a;color:#0a0a0a;text-decoration:none">Decline access</a></p><p>Sign in as the authorized portfolio owner to review. Opening a link does not change the request; confirm the action in the admin page.</p>`,
      })
    } catch (error) {
      console.error('Elucia access request notification failed:', error)
      return json(response, 502, {
        error: 'Your request was saved, but the reviewer could not be notified. Please try again shortly; your request will not be duplicated.',
      })
    }
    return json(response, 201, {
      message: 'Thank you for your interest in Elucia! Your request has been received. Once approved, you will receive an access link via email.',
    })
  } catch (error) {
    console.error('Elucia access request failed:', error)
    return json(response, 500, { error: 'We could not submit the request. Please try again.' })
  }
}
