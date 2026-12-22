"""Parse numeric data separately from narrative evidence."""
import csv
import datetime as dt
import io
import re
import math
from functools import lru_cache
import xlrd
from openpyxl import load_workbook

def setup(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS nav(code TEXT, day TEXT, name TEXT, plan TEXT, option TEXT,
      isin TEXT, reinvest_isin TEXT, nav_inr REAL, source TEXT, digest TEXT, PRIMARY KEY(code,day));
    CREATE TABLE IF NOT EXISTS prices(exchange TEXT,day TEXT,symbol TEXT,series TEXT,isin TEXT,
      open REAL,high REAL,low REAL,close REAL,volume INTEGER,source TEXT,
      PRIMARY KEY(exchange,day,symbol,series));
    CREATE TABLE IF NOT EXISTS holdings(day TEXT,scheme TEXT,fund TEXT,instrument TEXT,isin TEXT,
      industry_or_rating TEXT,weight_fraction REAL,source TEXT,sheet_row INTEGER,PRIMARY KEY(source,scheme,sheet_row));
    CREATE TABLE IF NOT EXISTS expenses(day TEXT,nsdl TEXT,fund TEXT,plan TEXT,ber_pct REAL,brokerage_pct REAL,
      transaction_pct REAL,statutory_pct REAL,ter_pct REAL,source TEXT,PRIMARY KEY(day,nsdl,plan));
    CREATE TABLE IF NOT EXISTS nifty50(symbol TEXT PRIMARY KEY,company TEXT,industry TEXT,isin TEXT,source TEXT);
    CREATE TABLE IF NOT EXISTS rejected(source TEXT,rownum INTEGER,reason TEXT);
    CREATE INDEX IF NOT EXISTS by_fund ON nav(name,plan,option,day);
    CREATE INDEX IF NOT EXISTS by_day ON nav(day);
    CREATE INDEX IF NOT EXISTS by_isin ON holdings(isin,day);
    """)

@lru_cache(maxsize=5000)
def date(value,fmt='%d-%b-%Y'):
    return dt.datetime.strptime(value.strip(),fmt).date().isoformat()

def number(value):
    x = float(value)
    if not math.isfinite(x):
        raise ValueError('nonfinite amount')
    return x

def sheets(data):
    if data.startswith(b'PK'):
        book=load_workbook(io.BytesIO(data),read_only=True,data_only=True)
        for sheet in book:
            yield sheet.title,list(sheet.values),0
        book.close()
    else:
        book=xlrd.open_workbook(file_contents=data)
        for sheet in book.sheets():
            yield sheet.name,[sheet.row_values(i) for i in range(sheet.nrows)],book.datemode

def parse_nav(db,data,key,info):
    cutoff = dt.datetime.fromisoformat(info['fetched']).astimezone(dt.timezone(dt.timedelta(hours=5,minutes=30))).date().isoformat()
    rows=csv.reader(io.StringIO(data.decode('utf-8-sig')),delimiter=';')
    header=next(rows)
    if len(header)!=8 or header[-2:]!=['Net Asset Value','Date']:
        raise ValueError('AMFI schema changed')
    for i,row in enumerate(rows,2):
        if len(row)<2:
            continue
        if len(row)!=8:
            raise ValueError(f"Malformed AMFI row {i}")
        code,a,b,c,d,e,value,day=[x.strip() for x in row]
        isin,other,name,plan,option=(a,b,c,d,e) if header[1].startswith('ISIN') else (d,e,a,b,c)
        if not code.isdigit() or not name:
            raise ValueError(f"Invalid NAV at {i}")
        stamp = date(day)
        reason = None
        if stamp < '2025-12-01':
            reason = "before coverage window"
        elif stamp > cutoff:
            reason = "future NAV"
        elif number(value) <= 0:
            reason = "nonpositive NAV"
        if reason:
            db.execute("INSERT INTO rejected VALUES (?,?,?)",(key,i,reason))
            continue
        yield code,stamp,name,plan,option,isin.strip('-') or None,other.strip('-') or None,number(value),key,info['sha256']

def ingest(db,key,data,info):
    db.execute('DELETE FROM rejected WHERE source=?',(key,))
    if key in ('nav','allhist') or key.startswith('history_'):
        rows=list(parse_nav(db,data,key,info))
        if key=='nav' and len(rows)<5000:
            raise ValueError("truncated NAV snapshot")
        db.executemany('INSERT OR REPLACE INTO nav VALUES (?,?,?,?,?,?,?,?,?,?)',rows)
        return len(rows)
    if key.startswith(('holdings_','expense_')):
        records=[]
        table='holdings' if key.startswith('holdings_') else 'expenses'
        db.execute(f'DELETE FROM {table} WHERE source=?',(key,))
        for sheet,rows,epoch in sheets(data):
            if table=='expenses':
                if 'BER' not in rows[0][3] or not all("Total TER" in rows[0][n] for n in [7,12]):
                    raise ValueError("Expense basis changed")
                for r in rows[1:]:
                    if not r[1] and not r[2]:
                        continue
                    stamp=xlrd.xldate_as_datetime(r[2],epoch) if isinstance(r[2],(float,int)) else r[2]
                    for plan,start in [('Regular',3),('Direct',8)]:
                        rates=list(map(number,r[start:start+5]))
                        if abs(sum(rates[:4])-rates[-1])>0.051:
                            raise ValueError('expense components do not reconcile')
                        records.append((stamp.date().isoformat(),r[0],r[1],plan,*rates,key))
            else:
                if len(rows)<5 or str(rows[3][2]).strip()!='ISIN' or '%' not in str(rows[3][6]):
                    raise ValueError(f"unexpected holdings header {sheet}")
                day=date(rows[2][1].split('as on')[-1],'%B %d, %Y')
                fund=rows[0][1].split(' (')[0].strip()
                for n,r in enumerate(rows[4:],5):
                    isin=str(r[2] or '').strip().upper()
                    if not re.fullmatch('[A-Z]{2}[A-Z0-9]{9}[0-9]',isin):
                        continue
                    if not isinstance(r[6],(int,float)) or abs(r[6])>1:
                        db.execute('INSERT INTO rejected VALUES (?,?,?)',(key,n,sheet+' invalid weight'))
                        continue
                    records.append((day,sheet,fund,str(r[1]).strip(),isin,r[3],r[6],key,n))
        if records:
            marks=','.join('?' for _ in records[0])
            db.executemany(f'INSERT INTO {table} VALUES ({marks})',records)
        return len(records)

    rows=csv.DictReader(io.StringIO(data.decode('utf-8-sig')),skipinitialspace=True)
    if key=='nse':
        records=[(r['Symbol'],r['Company Name'],r['Industry'],r['ISIN Code'],key) for r in rows]
        if not 49<=len(records)<=55:
            raise ValueError('check Nifty constituent count')
        db.execute("DELETE FROM nifty50")
        db.executemany('INSERT INTO nifty50 VALUES (?,?,?,?,?)',records)
        return len(records)
    exchange,expected=key.split('_',1)
    db.execute("DELETE FROM prices WHERE source=?",(key,))
    records=[]
    for n,row in enumerate(rows,2):
        r={k.strip():v.strip() for k,v in row.items() if k and v}
        if exchange=='NSE':
            if r.get('SERIES')!='EQ':
                continue
            fields=['OPEN_PRICE','HIGH_PRICE','LOW_PRICE','CLOSE_PRICE','TTL_TRD_QNTY']
            day,symbol,series,isin=date(r['DATE1']),r['SYMBOL'],'EQ',None
        elif exchange=='BSE':
            if r.get('FinInstrmTp')!='STK':
                continue
            fields=['OpnPric','HghPric','LwPric','ClsPric','TtlTradgVol']
            day,symbol,series,isin=r['TradDt'],r['TckrSymb'],r.get('SctySrs',''),r['ISIN']
        else:
            raise ValueError('unknown exchange')
        if day!=expected:
            raise ValueError("price date differs from filename")
        opening,high,low,close,volume=[number(r[f]) for f in fields]
        if low<=0 or not low<=opening<=high or not low<=close<=high or volume<0:
            db.execute('INSERT INTO rejected VALUES (?,?,?)',(key,n,"invalid range or no trade"))
            continue
        records.append((exchange,day,symbol,series,isin,opening,high,low,close,int(volume),key))
    db.executemany('INSERT INTO prices VALUES (?,?,?,?,?,?,?,?,?,?,?)',records)
    return len(records)
