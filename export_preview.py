"""Create a small read-only preview of selected historical facts, without user tables."""
import sqlite3, json, pathlib, os, sys
root=pathlib.Path(__file__).resolve().parent

def export_startup():
    os.environ['INVESTIQ_PREVIEW'] = '1'
    os.environ['INVESTIQ_ENABLE_CLOUD_ACCOUNTS'] = '0'
    from server import dashboard
    snapshot = dashboard()
    snapshot['synthetic'] = True
    target = root / 'web' / 'dashboard-startup.json'
    target.write_bytes((json.dumps(snapshot, ensure_ascii=False, separators=(',', ':')) + '\n').encode('utf-8'))

if '--startup-only' in sys.argv:
    export_startup()
    raise SystemExit

src=sqlite3.connect((root/'investiq.sqlite').as_uri()+'?mode=ro',uri=True)
out=sqlite3.connect(root/'api'/'market.db3')
src.row_factory=sqlite3.Row
with out:
    for table,fields,where in [
        ('nav','code,day,name,plan,option,nav_inr',"plan='Direct Plan' and option like 'Growth%' and day>=date((select max(day) from nav),'-1 year') and (name like 'Parag Parikh%' or name like 'Axis Nifty 50 Index Fund' or code='122639' or name like 'Axis Bluechip%')"),
        ('expenses','day,fund,plan,ber_pct,ter_pct,source','day=(select max(day) from expenses)'),
        ('holdings','day,scheme,fund,instrument,isin,industry_or_rating,weight_fraction,source,sheet_row','day=(select max(day) from holdings)'),
        ('prices','day,exchange,symbol,series,open,high,low,close,volume',"exchange='NSE' and series='EQ' and day in (select distinct day from prices where exchange='NSE' order by day desc limit 2) and symbol in (select symbol from nifty50)"),
        ('nifty50','symbol,company,industry','1'),
        ('sources','source,url,fetched','source in (select source from holdings union select source from expenses)')]:
        rows=src.execute(f'SELECT {fields} FROM {table} WHERE {where}').fetchall()
        assert rows,table
        out.execute(f'DROP TABLE IF EXISTS {table}')
        out.execute(f'CREATE TABLE {table} ({fields})')
        out.executemany(f'INSERT INTO {table} VALUES ('+','.join('?' for _ in rows[0])+')',rows)
        print(table,len(rows))
    out.execute('create index fund_day on nav(code,day)')
    out.execute('create table if not exists chunks(source,title,locator,text)')
    out.execute('create table if not exists metadata(refresh)')
    out.execute('delete from metadata')
    out.execute('insert into metadata values (?)',(json.loads((root/'status.json').read_text())['utc'],))
out.execute('vacuum')
export_startup()
