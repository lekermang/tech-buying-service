-- OPTIONAL deployment migration. Allocate next free migration number only
-- after syncing the latest Poehali project. No inventory or cash tables touched.
CREATE TABLE IF NOT EXISTS t_p31606708_tech_buying_service.equipment_catalog_cache (
  cache_key varchar(64) PRIMARY KEY,
  payload jsonb NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS equipment_catalog_cache_expires_idx
  ON t_p31606708_tech_buying_service.equipment_catalog_cache (expires_at);
