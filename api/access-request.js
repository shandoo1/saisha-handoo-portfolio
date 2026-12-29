const { dbRequest, escapeHtml, json, sendEmail } = require('../server/lib')

module.exports = async function accessRequest(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST')
    return json(response, 405, { error: 'Method not allowed.' })
  }

  const { fullName, workEmail, company, website } = request.body || {}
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
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(workEmail.trim())) {
    return json(response, 400, { error: 'Enter a valid work email address.' })
  }

  const safeName = fullName.trim().slice(0, 120)
  const safeEmail = workEmail.trim().toLowerCase().slice(0, 254)
  const safeCompany = typeof company === 'string'
    ? company.trim().replace(/[\r\n]+/g, ' ').slice(0, 160)
    : ''

  try {
    const pending = await dbRequest(
      `elucia_access_requests?work_email=eq.${encodeURIComponent(safeEmail)}&status=eq.pending&select=id`,
    )
    if (!pending.ok) throw new Error(`Supabase request check failed (${pending.status}).`)
    const existing = await pending.json()
    if (!existing.length) {
      const inserted = await dbRequest('elucia_access_requests', {
        method: 'POST',
        prefer: 'return=minimal',
        body: JSON.stringify({
          full_name: safeName,
          work_email: safeEmail,
          company: safeCompany,
          status: 'pending',
        }),
      })
      if (!inserted.ok) throw new Error(`Supabase request insert failed (${inserted.status}).`)
    }

    const site = process.env.SITE_URL || 'https://saishahandoo.vercel.app'
    const companyLine = safeCompany ? `<p>Company: ${escapeHtml(safeCompany)}</p>` : ''
    await sendEmail({
      to: 'saisha.handoo@gmail.com',
      subject: `Elucia access request from ${safeCompany || safeName}`,
      html: `<p><strong>${escapeHtml(safeName)}</strong> requested access to the Elucia case study.</p><p>${escapeHtml(safeEmail)}</p>${companyLine}<p><a href="${site}/admin">Review this request</a></p>`,
    })
    return json(response, 201, {
      message: 'Thank you for your interest in Elucia! I will be in touch shortly regarding your access request.',
    })
  } catch (error) {
    console.error('Elucia access request failed:', error)
    return json(response, 500, { error: 'We could not submit the request. Please try again.' })
  }
}
