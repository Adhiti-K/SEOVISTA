CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,created_at TIMESTAMPTZ DEFAULT now(),updated_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS websites(id SERIAL PRIMARY KEY,user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,url TEXT NOT NULL,created_at TIMESTAMPTZ DEFAULT now(),updated_at TIMESTAMPTZ DEFAULT now(),UNIQUE(user_id,url));
CREATE TABLE IF NOT EXISTS seo_audits(id SERIAL PRIMARY KEY,website_id INT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,overall_score INT NOT NULL,category_scores JSONB NOT NULL,results JSONB NOT NULL,created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS seo_issues(id SERIAL PRIMARY KEY,audit_id INT NOT NULL REFERENCES seo_audits(id) ON DELETE CASCADE,website_id INT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT,category TEXT,severity TEXT CHECK(severity IN('critical','high','medium','low')),affected_url TEXT,recommendation TEXT,status TEXT NOT NULL DEFAULT 'open' CHECK(status IN('open','in_progress','resolved')),detected_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS keywords(id SERIAL PRIMARY KEY,website_id INT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,keyword TEXT NOT NULL,category TEXT DEFAULT 'primary',notes TEXT,created_at TIMESTAMPTZ DEFAULT now(),UNIQUE(website_id,keyword));
CREATE TABLE IF NOT EXISTS competitor_comparisons(id SERIAL PRIMARY KEY,user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,own_url TEXT,competitor_url TEXT,own_result JSONB,competitor_result JSONB,created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS broken_links(id SERIAL PRIMARY KEY,website_id INT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,url TEXT NOT NULL,status_code INT,category TEXT,checked_at TIMESTAMPTZ DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_websites_user ON websites(user_id);
CREATE INDEX IF NOT EXISTS idx_audits_site ON seo_audits(website_id,created_at);
CREATE INDEX IF NOT EXISTS idx_issues_site ON seo_issues(website_id,status);
CREATE TABLE IF NOT EXISTS competitor_discoveries(id SERIAL PRIMARY KEY,user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,website_id INT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,discovered_domain TEXT NOT NULL,discovered_url TEXT NOT NULL,competitor_name TEXT,discovery_source TEXT NOT NULL,relevance_reason TEXT,relevance_score NUMERIC(4,2),status TEXT NOT NULL DEFAULT 'suggested' CHECK(status IN('suggested','added','ignored')),discovered_at TIMESTAMPTZ DEFAULT now(),UNIQUE(website_id,discovered_domain));
CREATE TABLE IF NOT EXISTS competitors(id SERIAL PRIMARY KEY,user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,website_id INT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,competitor_domain TEXT NOT NULL,competitor_url TEXT NOT NULL,competitor_name TEXT,added_source TEXT NOT NULL CHECK(added_source IN('automatic','manual')),reason TEXT,status TEXT NOT NULL DEFAULT 'selected',created_at TIMESTAMPTZ DEFAULT now(),UNIQUE(website_id,competitor_domain));
ALTER TABLE competitor_comparisons ADD COLUMN IF NOT EXISTS website_id INT REFERENCES websites(id) ON DELETE CASCADE;
ALTER TABLE competitor_comparisons ADD COLUMN IF NOT EXISTS competitor_id INT REFERENCES competitors(id) ON DELETE CASCADE;
ALTER TABLE competitor_comparisons ADD COLUMN IF NOT EXISTS user_audit_id INT REFERENCES seo_audits(id) ON DELETE SET NULL;
ALTER TABLE competitor_comparisons ADD COLUMN IF NOT EXISTS competitor_audit_data JSONB;
ALTER TABLE competitor_comparisons ADD COLUMN IF NOT EXISTS comparison_results JSONB;
CREATE INDEX IF NOT EXISTS idx_comp_site ON competitors(user_id,website_id);
CREATE INDEX IF NOT EXISTS idx_disc_site ON competitor_discoveries(user_id,website_id);
ALTER TABLE broken_links ADD COLUMN IF NOT EXISTS is_internal BOOLEAN;
ALTER TABLE broken_links ADD COLUMN IF NOT EXISTS detail TEXT;
ALTER TABLE broken_links ADD COLUMN IF NOT EXISTS final_url TEXT;
CREATE INDEX IF NOT EXISTS idx_links_site ON broken_links(website_id,category);
CREATE INDEX IF NOT EXISTS idx_kw_site ON keywords(website_id);

-- Gemini Integration Extensions (safe incremental additions)
ALTER TABLE competitor_discoveries ADD COLUMN IF NOT EXISTS seo_strategy TEXT;
ALTER TABLE competitor_discoveries ADD COLUMN IF NOT EXISTS recommendations JSONB;
ALTER TABLE competitor_comparisons ADD COLUMN IF NOT EXISTS ai_insights JSONB;

-- AI Content Optimizer Extensions
ALTER TABLE seo_audits ADD COLUMN IF NOT EXISTS page_context JSONB;
ALTER TABLE seo_audits ADD COLUMN IF NOT EXISTS ai_improvements JSONB;

CREATE TABLE IF NOT EXISTS ai_optimizations (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  website_id INT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  audit_id INT NOT NULL REFERENCES seo_audits(id) ON DELETE CASCADE,
  improvements JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ai_opt_site ON ai_optimizations(website_id, created_at DESC);

-- Competitor Intelligence Platform Extensions
ALTER TABLE competitor_discoveries ADD COLUMN IF NOT EXISTS classification TEXT DEFAULT 'DIRECT COMPETITOR';
ALTER TABLE competitor_discoveries ADD COLUMN IF NOT EXISTS industry TEXT;
ALTER TABLE competitor_discoveries ADD COLUMN IF NOT EXISTS business_description TEXT;
ALTER TABLE competitor_discoveries ADD COLUMN IF NOT EXISTS business_profile JSONB;

ALTER TABLE competitors ADD COLUMN IF NOT EXISTS classification TEXT DEFAULT 'DIRECT COMPETITOR';
ALTER TABLE competitors ADD COLUMN IF NOT EXISTS industry TEXT;
ALTER TABLE competitors ADD COLUMN IF NOT EXISTS latest_score INT;
ALTER TABLE competitors ADD COLUMN IF NOT EXISTS latest_audit JSONB;
ALTER TABLE competitors ADD COLUMN IF NOT EXISTS last_audited_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS competitor_audits (
  id SERIAL PRIMARY KEY,
  competitor_id INT NOT NULL REFERENCES competitors(id) ON DELETE CASCADE,
  website_id INT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  overall_score INT NOT NULL,
  category_scores JSONB NOT NULL,
  results JSONB NOT NULL,
  page_context JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_comp_audits ON competitor_audits(competitor_id, created_at DESC);
