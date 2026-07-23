# Supabase setup

1. Create a Supabase project.
2. Apply `202607220001_brandforge_foundation.sql`.
3. Apply `202607220002_social_connections.sql`.
4. Confirm email/password Auth is enabled. Set the Supabase Site URL to your
   public `APP_URL` and add `https://your-domain/auth/callback` to Auth → URL
   Configuration → Redirect URLs so confirmation emails can sign the user in.
5. Confirm the private `brandforge-assets` bucket and its policies exist.
6. Add the project URL, anonymous key and service-role key to server environment configuration.

Never expose `SUPABASE_SERVICE_ROLE_KEY` to browser code. Test with two users in different workspaces before production to verify cross-workspace denial.
