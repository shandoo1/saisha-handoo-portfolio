const { json } = require('../server/lib')

module.exports = async function adminLogin(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST')
    return json(response, 405, { error: 'Method not allowed.' })
  }

  const email = request.body?.email
  const allowedEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase()
  const { SUPABASE_URL, SUPABASE_ANON_KEY, SITE_URL } = process.env
  if (!allowedEmail || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return json(response, 500, { error: 'Admin sign-in is not configured.' })
  }
  if (typeof email !== 'string' || email.trim().toLowerCase() !== allowedEmail) {
    return json(response, 403, { error: 'This email is not authorized to review requests.' })
  }

  try {
    const authResponse = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/auth/v1/otp`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: allowedEmail,
        create_user: false,
        options: { emailRedirectTo: `${SITE_URL || 'https://saishahandoo.vercel.app'}/admin` },
      }),
    })
    if (!authResponse.ok) {
      console.error('Supabase admin sign-in failed:', authResponse.status)
      return json(response, 502, { error: 'Could not send the secure sign-in email.' })
    }
    return json(response, 200, { message: 'Check your email for a secure sign-in link.' })
  } catch (error) {
    console.error('Admin sign-in request failed:', error)
    return json(response, 500, { error: 'Could not send the secure sign-in email.' })
  }
}
