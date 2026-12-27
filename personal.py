"""Local per-user storage and watchlist monitoring, shared by the API and daily job."""
from contextlib import contextmanager, closing
from pathlib import Path
import os
import sqlite3

ROOT = Path(__file__).resolve().parent
PRIVATE = Path(os.environ.get("LOCALAPPDATA",ROOT)) / "InvestIQ" / "personal.sqlite"
POSTGRES = bool(os.environ.get("INVESTIQ_USE_POSTGRES") == "1")

class Row(dict):
    def __getitem__(self, key):
        return list(self.values())[key] if isinstance(key, int) else super().__getitem__(key)

class PgConnection:
    """Small compatibility layer for the parameterized personal-data queries."""
    def __init__(self, connection):
        self.connection = connection

    def execute(self, sql, params=()):
        import psycopg
        if sql.strip().upper() == "BEGIN IMMEDIATE":
            return self.connection.execute("SELECT pg_advisory_xact_lock(493837120)")
        sql = sql.replace("?", "%s")
        try:
            return self.connection.execute(sql, params)
        except psycopg.IntegrityError as exc:
            raise sqlite3.IntegrityError("Database constraint violated") from exc

def pg_row(cursor):
    names = [column.name for column in (cursor.description or ())]
    return lambda values: Row(zip(names, values))
MARKET = ROOT/("api/market.db3" if os.getenv("INVESTIQ_PREVIEW") == "1" else "investiq.sqlite")

@contextmanager
def store():
    if POSTGRES:
        import psycopg
        url = os.environ.get("DATABASE_URL")
        if not url:
            raise RuntimeError("DATABASE_URL is required for PostgreSQL storage")
        with psycopg.connect(url, row_factory=pg_row, connect_timeout=10) as conn:
            yield PgConnection(conn)
        return
    PRIVATE.parent.mkdir(parents=True,exist_ok=True)
    with closing(sqlite3.connect(PRIVATE,timeout=10)) as db:
        db.row_factory=sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        with db:
            yield db

def initialize():
    if POSTGRES:
        return  # Schema is applied through versioned migrations.
    with store() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users(
            id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, salt BLOB, secret BLOB);
        CREATE TABLE IF NOT EXISTS sessions(
            digest TEXT PRIMARY KEY, owner INTEGER REFERENCES users, expires INTEGER);
        CREATE TABLE IF NOT EXISTS external_identities(
            provider TEXT NOT NULL, subject TEXT NOT NULL, owner INTEGER NOT NULL UNIQUE REFERENCES users,
            display_name TEXT NOT NULL, PRIMARY KEY(provider,subject));
        CREATE TABLE IF NOT EXISTS oauth_attempts(
            state TEXT PRIMARY KEY, browser TEXT NOT NULL, provider TEXT NOT NULL,
            verifier TEXT NOT NULL, nonce TEXT NOT NULL, expires INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS workspace(
            owner INTEGER PRIMARY KEY REFERENCES users, revision INTEGER, body TEXT);
        CREATE TABLE IF NOT EXISTS library(
            id INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER REFERENCES users,
            kind TEXT, title TEXT, body TEXT, saved INTEGER, UNIQUE(owner,kind,title));
        CREATE TABLE IF NOT EXISTS watches(
            owner INTEGER REFERENCES users, code TEXT, fund TEXT, threshold REAL,
            fees INTEGER DEFAULT 0, last_nav TEXT, last_fee TEXT, PRIMARY KEY(owner,code));
        CREATE TABLE IF NOT EXISTS alerts(
            id INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER REFERENCES users,
            code TEXT, fund TEXT, kind TEXT, day TEXT, before REAL, after REAL,
            url TEXT, seen INTEGER DEFAULT 0, UNIQUE(owner,code,kind,day));
        """)

def latest(market,code):
    row=market.execute("""SELECT name,day FROM nav WHERE code=? AND plan='Direct Plan'
      AND option LIKE 'Growth%' ORDER BY day DESC LIMIT 1""",(code,)).fetchone()
    if not row:
        return None
    fee=market.execute("SELECT max(day) FROM expenses WHERE fund=? AND plan='Direct'",(row[0],)).fetchone()[0]
    return row[0],row[1],fee

def monitor():
    if not PRIVATE.exists():
        return
    with closing(sqlite3.connect(MARKET.as_uri()+"?mode=ro",uri=True)) as market, store() as db:
        market.execute("BEGIN")
        db.execute("BEGIN IMMEDIATE")
        for w in db.execute("SELECT * FROM watches WHERE threshold IS NOT NULL OR fees=1").fetchall():
            if w["threshold"] is not None:
                rows=market.execute("""SELECT n.day,n.nav_inr,r.url FROM nav n
                    LEFT JOIN revisions r ON r.source=n.source AND r.sha256=n.digest
                    WHERE code=? AND day>=? ORDER BY day""",(w['code'],w['last_nav'])).fetchall()
                evaluate(db,w,rows,'NAV','last_nav')
            if w['fees']:
                rows=market.execute("""SELECT e.day,e.ter_pct,s.url FROM expenses e
                    JOIN sources s USING(source) WHERE fund=? AND plan='Direct'
                    AND e.day>=? ORDER BY e.day""",(w['fund'],w['last_fee'])).fetchall()
                evaluate(db,w,rows,'TER','last_fee')

def evaluate(db,w,rows,kind,cursor):
    for prev,current in zip(rows,rows[1:]):
        old,new=prev[1],current[1]
        if old==new:
            continue
        if kind=='NAV' and (old<=0 or abs(new/old-1)*100+1e-9<w['threshold']):
            continue
        db.execute("""INSERT OR IGNORE INTO alerts(owner,code,fund,kind,day,before,after,url)
            VALUES (?,?,?,?,?,?,?,?)""",(w['owner'],w['code'],w['fund'],kind,current[0],old,new,current[2]))
    if rows:
        db.execute(f"UPDATE watches SET {cursor}=? WHERE owner=? AND code=?",
                   (rows[-1][0],w['owner'],w['code']))
