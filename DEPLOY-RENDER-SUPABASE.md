# AMET NCET-AIDS 2026 — Deployment Notes

This repository is a separate website for the National Conference on Emerging Trends in Artificial Intelligence, Data Science and Intelligent Computing (NCET-AIDS 2026), organised by the Department of Computer Science and Engineering, AMET University.

## Important separation
- Use a NEW Supabase project for this repository.
- Use a NEW Render web service for this repository.
- Do not copy the previous AIFE conference's Supabase URL, keys, storage, or production environment variables.
- Keep all credentials in Render environment variables; never commit `.env` files or service-role keys.

## Supabase setup
1. Create a new Supabase project.
2. Open SQL Editor and run `supabase-schema.sql`.
3. Confirm the `registrations` table and private `conference-files` bucket are created.
4. Configure the new Supabase URL and service-role key as Render environment variables, using the variable names referenced in `server.js`.

## Render setup
1. Create a new Web Service connected to this repository.
2. Use the Node environment and the start command defined in `package.json`.
3. Add the new Supabase environment variables and a strong `ADMIN_KEY`.
4. Deploy and test registration, payment proof upload, abstract upload, admin login and CSV export before publishing.

## Conference configuration
- Conference: NCET-AIDS 2026
- Date: 13 March 2027
- Venue: Shri Janakiraman Auditorium, AMET University
- Registration fee: ₹500
- Organiser: Department of Computer Science and Engineering, AMET University

Payment bank details are not included in the brochure. Confirm the new conference account details with the CSE organising committee before enabling public registration or accepting payments.
