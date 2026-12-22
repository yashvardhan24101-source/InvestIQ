"""Run a refresh or rebuild from the local downloads with --offline."""
import argparse
import csv
import datetime as dt
import hashlib
import json
import sqlite3
import traceback
from contextlib import closing
from collect import ROOT, RAW, collect
from index_docs import Encoder, SELECTORS, TITLES, index_documents

def export(db,errors):
    query = """SELECT c.id,c.source,c.title,c.locator,c.text,s.url,s.fetched,s.sha256
               FROM chunks c JOIN sources s ON s.source=c.source ORDER BY c.rowid"""
    out = ROOT / "chunks.jsonl"
    tmp = out.with_suffix(".tmp")
    with tmp.open("w",encoding="utf8") as f:
        for row in db.execute(query):
            f.write(json.dumps(dict(row),ensure_ascii=False)+'\n')
    tmp.replace(out)
    summary = {"utc":dt.datetime.now(dt.timezone.utc).isoformat(),"errors":errors}
    for name in ["chunks","nav","prices","expenses","holdings","nifty50","rejected"]:
        if db.execute("SELECT 1 FROM sqlite_master WHERE name=?",(name,)).fetchone():
            summary[name] = db.execute(f"SELECT count(*) FROM {name}").fetchone()[0]
            if name != "chunks":
                destination = ROOT/"clean"/(name+".csv")
                destination.parent.mkdir(exist_ok=True)
                staging = destination.with_suffix(".tmp")
                cursor = db.execute(f"SELECT * FROM {name}")
                with staging.open("w",encoding="utf-8-sig",newline="") as stream:
                    writer = csv.writer(stream)
                    writer.writerow([column[0] for column in cursor.description])
                    writer.writerows(cursor)
                staging.replace(destination)
    summary["sources"] = [dict(r) for r in db.execute("SELECT * FROM sources ORDER BY source")]
    status = ROOT/"status.json"
    tmp = status.with_suffix(".tmp")
    tmp.write_text(json.dumps(summary,indent=2))
    tmp.replace(status)
    print({k:v for k,v in summary.items() if k!='sources'},flush=True)

def run(db, offline, docs_only, reindex, rebuild_tables):
    catalog,errors = collect(offline)
    encoder = Encoder()
    db.row_factory = sqlite3.Row
    db.executescript("""
    CREATE TABLE IF NOT EXISTS sources(source TEXT PRIMARY KEY,url TEXT,sha256 TEXT,fetched TEXT,records INTEGER);
    CREATE TABLE IF NOT EXISTS revisions(source TEXT,sha256 TEXT,url TEXT,fetched TEXT,PRIMARY KEY(source,sha256));
    INSERT OR IGNORE INTO revisions SELECT source,sha256,url,fetched FROM sources;
    CREATE TABLE IF NOT EXISTS chunks(id TEXT UNIQUE,source TEXT,title TEXT,locator TEXT,text TEXT,embedding BLOB);
    CREATE VIRTUAL TABLE IF NOT EXISTS passages USING fts5(source UNINDEXED,title,text);
    """)
    if not docs_only:
        import structured
        structured.setup(db)
        with db:
            db.execute("DELETE FROM nav WHERE day<'2025-12-01' OR day>date('now','+330 minutes') OR nav_inr<=0")
    for key,info in catalog.items():
        doc = key in SELECTORS or key in TITLES or key.startswith('factsheet_')
        if key in ('facts','fees') or (docs_only and not doc):
            continue
        try:
            with db:
                db.execute('BEGIN')
                old = db.execute('SELECT * FROM sources WHERE source=?',(key,)).fetchone()
                rebuild = reindex if doc else rebuild_tables
                if old and old['sha256']==info['sha256'] and not rebuild:
                    db.execute('UPDATE sources SET fetched=?,url=? WHERE source=?',(info['fetched'],info['url'],key))
                    continue
                data = (RAW/info['sha256']).read_bytes()
                if hashlib.sha256(data).hexdigest()!=info['sha256']:
                    raise ValueError("invalid cached content")
                if doc:
                    count = index_documents(db,key,data,encoder)
                    db.execute("DELETE FROM passages WHERE source=?",(key,))
                    db.execute("INSERT INTO passages(rowid,source,title,text) SELECT rowid,source,title,text FROM chunks WHERE source=?",(key,))
                else:
                    count = structured.ingest(db,key,data,info)
                if not count or (old and count<old["records"]*0.6 and key not in ('nav',)):
                    raise ValueError("unexpected record count "+str(count))
                db.execute('INSERT OR REPLACE INTO sources VALUES (?,?,?,?,?)',
                           (key,info["url"],info["sha256"],info["fetched"],count))
                db.execute("INSERT OR IGNORE INTO revisions VALUES (?,?,?,?)",
                           (key,info["sha256"],info["url"],info["fetched"]))
                print(key,count,flush=True)
        except Exception as exc:
            errors[key]=str(exc)
            traceback.print_exc()
    if not docs_only:
        from personal import monitor
        try:
            monitor()
        except Exception as exc:
            errors['watchlist']=str(exc)
            traceback.print_exc()
    export(db,errors)
    return 1 if errors else 0

if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--offline",action="store_true")
    parser.add_argument("--docs-only",action="store_true")
    parser.add_argument("--reindex",action="store_true")
    parser.add_argument("--rebuild-tables",action="store_true")
    args=parser.parse_args()
    with closing(sqlite3.connect(ROOT/"refresh.lock",timeout=1)) as lock:
        lock.execute("BEGIN EXCLUSIVE")
        with closing(sqlite3.connect(ROOT/"investiq.sqlite")) as db:
            raise SystemExit(run(db,args.offline,args.docs_only,args.reindex,args.rebuild_tables))
