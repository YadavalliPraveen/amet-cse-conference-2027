# NCET-AIDS 2026 Deployment Verification

Before publishing, verify:
- New Render service points to this repository.
- New Supabase project is configured; previous conference credentials are not reused.
- `registrations` table and private `conference-files` bucket exist.
- Registration displays ₹500 and server enforces ₹500.
- Department and Institution are free-text required fields.
- Paper presenters can choose one of the two brochure-derived theme groupings and upload the required document.
- Payment proof upload works after the new bank details and instructions are confirmed.
- Admin login, payment verification and CSV export work.
- Mobile layout and registration confirmation are correct.
