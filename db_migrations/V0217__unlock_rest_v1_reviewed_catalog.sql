-- Additive, isolated tables. Public launch is OFF by default.
CREATE TABLE IF NOT EXISTS t_p31606708_tech_buying_service.unlock_v1_state (
    id SMALLINT PRIMARY KEY CHECK(id=1),
    enabled BOOLEAN NOT NULL DEFAULT false,
    last_sync_at TIMESTAMPTZ,
    last_error TEXT,
    supplier_balance NUMERIC(10,2),
    currency VARCHAR(3)
);
INSERT INTO t_p31606708_tech_buying_service.unlock_v1_state(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS t_p31606708_tech_buying_service.unlock_v1_catalog (
    code TEXT PRIMARY KEY,
    public_id TEXT NOT NULL UNIQUE,
    service_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('IMEI','SERVER','UNKNOWN')),
    supplier_title TEXT NOT NULL,
    supplier_group TEXT NOT NULL,
    supplier_price NUMERIC(10,2) NOT NULL,
    eta TEXT NOT NULL DEFAULT '',
    restricted BOOLEAN NOT NULL DEFAULT true,
    active BOOLEAN NOT NULL DEFAULT true,
    public_title TEXT,
    category TEXT,
    price_rub NUMERIC(10,2) CHECK(price_rub > 0),
    published BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS t_p31606708_tech_buying_service.unlock_v1_requests (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    model TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL CHECK(category IN ('activation','operator','diagnostics','software')),
    service_code TEXT,
    lookup_hash TEXT UNIQUE NOT NULL,
    status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','reviewing','quoted','in_progress','completed','declined')),
    quote_rub NUMERIC(10,2),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_unlock_v1_requests_phone_time
  ON t_p31606708_tech_buying_service.unlock_v1_requests(phone, created_at DESC);
