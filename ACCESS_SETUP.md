# Elucia recruiter access setup

## 1. Create the Supabase project

1. Create a project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run `supabase-schema.sql`.
3. In **Storage**, confirm the `elucia-private` bucket is private. The SQL creates it as private.
4. Upload the contents of the local `supabase-assets/elucia/` folder to the bucket root, preserving paths:
   - `supabase-assets/elucia/elucia.png` → `elucia.png`
   - `supabase-assets/elucia/assets/...` → `assets/...`
   - `supabase-assets/elucia/case-study.html` → `case-study.html`
5. In **Authentication → Users**, create the admin user `saisha.handoo@gmail.com`.
6. In **Authentication → URL Configuration**, allow `https://saishahandoo.vercel.app/admin` (and `http://localhost:3000/admin` for local testing).
7. In **Authentication → SMTP Settings**, configure your verified Resend sender so Supabase can deliver the admin magic sign-in link.
8. From **Project Settings → API**, copy the Project URL, anon key, and service-role key. Keep the service-role key private.

The table has row-level security enabled and no public policies. Only server functions use the service-role key.
The Elucia card thumbnail remains a public preview as requested; the full case-study content and remaining images are private.

## 2. Configure Resend

1. Create a [Resend](https://resend.com) account and verify a sending domain.
2. Create an API key.
3. For Supabase Auth SMTP, use Resend's SMTP host and the verified sender. For Vercel, use a sender such as `Saisha Handoo <access@your-verified-domain.com>`.

## 3. Add Vercel environment variables

In **Vercel → Project → Settings → Environment Variables**, add:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_STORAGE_BUCKET=elucia-private`
- `ADMIN_EMAIL=saisha.handoo@gmail.com`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `SITE_URL=https://saishahandoo.vercel.app`

Set them for Production (and Preview if you want to test there), then redeploy. Never put the service-role key or Resend API key in HTML or browser JavaScript.

## 4. Approve requests

Open `https://saishahandoo.vercel.app/admin`, enter the authorized admin email, and follow the Supabase magic-link email. Approve or decline pending requests there. Approval emails a unique link that expires after 48 hours.

## Important repository-history note

This repository has previously tracked the Elucia images and case-study content, and its GitHub visibility is public. Removing those files from the current deployment does not remove old copies from earlier public commits. The recruiter gate protects the current site and private Supabase bucket, but historical copies remain accessible until the repository is made private or its history is carefully rewritten. Resolve that exposure before treating the materials as confidential.
