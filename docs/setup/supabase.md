# Supabase setup

1. Create a Supabase project.
2. Apply `202607220001_brandforge_foundation.sql`.
3. Apply `202607220002_social_connections.sql`.
4. Confirm email/password Auth is enabled.
5. Confirm the private `brandforge-assets` bucket and its policies exist.
6. Add the project URL, anonymous key and service-role key to server environment configuration.

Never expose `SUPABASE_SERVICE_ROLE_KEY` to browser code. Test with two users in different workspaces before production to verify cross-workspace denial.
