-- Dashboard Response Cache
-- Speichert vollstaendige API-Responses pro Zeitraum, damit Range-Wechsel
-- sofort geladen werden (statt 3-8 Sekunden API-Requests).

CREATE TABLE IF NOT EXISTS dashboard_cache (
  cache_key   TEXT PRIMARY KEY,              -- z.B. "days:30", "range:2026-12-01:2026-12-24"
  response    JSONB NOT NULL,                -- vollstaendige Dashboard-Response
  cached_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index fuer schnelles Aufraeumen alter Eintraege
CREATE INDEX IF NOT EXISTS idx_dashboard_cache_cached_at ON dashboard_cache (cached_at);

-- RLS aktivieren
ALTER TABLE dashboard_cache ENABLE ROW LEVEL SECURITY;

-- Policy: Nur service_role darf lesen/schreiben (Server-Side Only)
CREATE POLICY "Service role full access on dashboard_cache"
  ON dashboard_cache
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

-- Cleanup-Funktion: Eintraege aelter als 1 Stunde loeschen
-- (Kann per Supabase Cron oder manuell aufgerufen werden)
CREATE OR REPLACE FUNCTION cleanup_dashboard_cache()
RETURNS void AS $$
BEGIN
  DELETE FROM dashboard_cache WHERE cached_at < now() - interval '1 hour';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
