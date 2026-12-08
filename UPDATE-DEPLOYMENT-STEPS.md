# NCET-AIDS 2026 — Update and Deployment Steps

1. Commit the updated project files to the new `amet-cse-conference-2027` repository.
2. Create and configure a separate Supabase project using `supabase-schema.sql`.
3. Configure a separate Render service with the new Supabase environment variables and a strong `ADMIN_KEY`.
4. Confirm the conference bank account details with the CSE organising committee and update the payment section before accepting payments.
5. Test registration, file uploads, admin functions and CSV export using test records.
6. Only after testing, publish the new website URL to participants.

Do not alter or disconnect the old AIFE conference repository, Render service or Supabase project.
