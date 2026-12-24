-- DSU Tracking Dashboard: Supabase Migration
-- Run this in the Supabase SQL Editor (https://supabase.com/dashboard → SQL Editor)

-- 1. Sales Reports Table
CREATE TABLE IF NOT EXISTS sales_reports (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  date TEXT NOT NULL UNIQUE,
  raw_text TEXT NOT NULL,
  call_performance JSONB NOT NULL DEFAULT '{}',
  sales_performance JSONB NOT NULL DEFAULT '{}',
  total_revenue NUMERIC NOT NULL DEFAULT 0,
  breakdown JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Auto-update updated_at on changes
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER sales_reports_updated_at
  BEFORE UPDATE ON sales_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- 3. Enable Row Level Security (RLS)
ALTER TABLE sales_reports ENABLE ROW LEVEL SECURITY;

-- 4. Policy: Only authenticated users can read/write
CREATE POLICY "Authenticated users can read sales_reports"
  ON sales_reports FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert sales_reports"
  ON sales_reports FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authenticated users can update sales_reports"
  ON sales_reports FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated users can delete sales_reports"
  ON sales_reports FOR DELETE
  TO authenticated
  USING (true);

-- 5. Allow service_role full access (for API routes)
CREATE POLICY "Service role full access"
  ON sales_reports FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 6. Index for fast date lookups
CREATE INDEX IF NOT EXISTS idx_sales_reports_date ON sales_reports (date);
