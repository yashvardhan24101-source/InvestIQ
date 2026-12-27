BEGIN;
CREATE SCHEMA IF NOT EXISTS practice;
REVOKE ALL ON SCHEMA practice FROM PUBLIC;

CREATE TABLE IF NOT EXISTS practice.symbols (
  symbol text PRIMARY KEY, name text NOT NULL, base integer NOT NULL,
  step integer NOT NULL, phase integer NOT NULL
);
INSERT INTO practice.symbols VALUES
  ('SIM-LUMA','Luma Arc Works',10000,180,0),
  ('SIM-KITE','Kite Harbor Labs',18500,310,3),
  ('SIM-MOSS','Moss Relay Systems',6500,120,7)
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS practice.books (
  owner bigint PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  cash bigint NOT NULL DEFAULT 10000000 CHECK (cash >= 0)
);
CREATE TABLE IF NOT EXISTS practice.positions (
  owner bigint REFERENCES practice.books ON DELETE CASCADE,
  symbol text REFERENCES practice.symbols,
  qty integer NOT NULL CHECK (qty >= 0),
  PRIMARY KEY(owner,symbol)
);
CREATE TABLE IF NOT EXISTS practice.orders (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner bigint NOT NULL REFERENCES practice.books ON DELETE CASCADE,
  request_id uuid NOT NULL,
  symbol text NOT NULL REFERENCES practice.symbols,
  side text NOT NULL CHECK (side IN ('buy','sell')),
  kind text NOT NULL CHECK (kind IN ('market','limit','stop')),
  qty integer NOT NULL CHECK (qty BETWEEN 1 AND 1000),
  target integer CHECK (target > 0),
  created_tick bigint NOT NULL,
  checked_tick bigint NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','filled','cancelled')),
  price integer CHECK (price > 0),
  fill_tick bigint,
  processed_at timestamptz,
  UNIQUE(owner,request_id),
  CHECK ((kind='market')=(target IS NULL)),
  CHECK (kind<>'stop' OR side='sell')
);
CREATE INDEX IF NOT EXISTS practice_pending ON practice.orders(checked_tick,owner) WHERE state='pending';

CREATE OR REPLACE FUNCTION practice.tick() RETURNS bigint
LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  SELECT floor(extract(epoch FROM statement_timestamp())/60)::bigint
$$;

CREATE OR REPLACE FUNCTION practice.price(base integer, step integer, phase integer, tick bigint)
RETURNS integer LANGUAGE sql IMMUTABLE STRICT SET search_path = pg_catalog AS $$
  SELECT base + step * (5 - abs(((tick+phase)%10)::integer - 5))
$$;

-- Callers hold the owning book's row lock and reserve cash/shares before placing orders.
CREATE OR REPLACE FUNCTION practice.fill(order_id bigint, execution_price integer, execution_tick bigint)
RETURNS void LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  filled practice.orders;
BEGIN
  UPDATE practice.orders
    SET state='filled', price=execution_price, fill_tick=execution_tick, processed_at=statement_timestamp()
    WHERE id=order_id AND state='pending' RETURNING * INTO filled;
  IF NOT FOUND THEN RETURN; END IF;
  IF filled.side='buy' THEN
    UPDATE practice.books SET cash=cash-filled.qty::bigint*execution_price WHERE owner=filled.owner;
    INSERT INTO practice.positions VALUES (filled.owner,filled.symbol,filled.qty)
      ON CONFLICT (owner,symbol) DO UPDATE SET qty=positions.qty+excluded.qty;
  ELSE
    UPDATE practice.positions SET qty=qty-filled.qty WHERE owner=filled.owner AND symbol=filled.symbol;
    IF NOT FOUND THEN RAISE EXCEPTION 'Missing reserved practice shares'; END IF;
    UPDATE practice.books SET cash=cash+filled.qty::bigint*execution_price WHERE owner=filled.owner;
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION practice.check_orders() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  now_tick bigint := practice.tick();
  book record;
  pending record;
  crossing record;
  fills integer := 0;
BEGIN
  FOR book IN
    SELECT b.owner FROM practice.books b
    JOIN (
      SELECT owner,min(checked_tick) AS oldest FROM practice.orders
        WHERE state='pending' AND checked_tick<now_tick GROUP BY owner
    ) due USING (owner)
    ORDER BY due.oldest,b.owner LIMIT 100 FOR UPDATE OF b SKIP LOCKED
  LOOP
    FOR pending IN
      SELECT o.*,s.base,s.step,s.phase
      FROM practice.orders o JOIN practice.symbols s USING (symbol)
      WHERE o.owner=book.owner AND o.state='pending' AND o.checked_tick<now_tick
      ORDER BY o.id
    LOOP
      -- The series repeats every ten ticks. A longer backlog needs only its first cycle.
      SELECT t,p INTO crossing
      FROM generate_series(pending.checked_tick+1,least(now_tick,pending.checked_tick+10)) AS ticks(t)
      CROSS JOIN LATERAL (SELECT practice.price(pending.base,pending.step,pending.phase,t) AS p) q
      WHERE CASE WHEN pending.kind='stop' OR pending.side='buy' THEN p<=pending.target ELSE p>=pending.target END
      ORDER BY t LIMIT 1;
      IF FOUND THEN
        PERFORM practice.fill(pending.id,crossing.p,crossing.t);
        fills := fills+1;
      ELSE
        UPDATE practice.orders SET checked_tick=now_tick WHERE id=pending.id;
      END IF;
    END LOOP;
  END LOOP;
  INSERT INTO public.worker_health(worker,heartbeat,status)
    VALUES ('paper',statement_timestamp(),'synthetic market')
    ON CONFLICT(worker) DO UPDATE SET heartbeat=excluded.heartbeat,status=excluded.status;
  RETURN fills;
END
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA practice FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='investiq_cloudflare_heartbeat') THEN
    GRANT USAGE ON SCHEMA practice TO investiq_cloudflare_heartbeat;
    GRANT EXECUTE ON FUNCTION practice.check_orders() TO investiq_cloudflare_heartbeat;
  END IF;
END
$$;
COMMIT;