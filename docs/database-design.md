# Database
Tables: users, websites, seo_audits (JSONB results/category_scores), seo_issues, keywords, competitor_discoveries, competitors, competitor_comparisons, broken_links. All user data hangs off users via websites with ON DELETE CASCADE; every query filters by user_id. Audits are append-only. Schema is idempotent (CREATE IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).
