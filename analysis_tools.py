"""Structured analysis for locally extracted evidence and dated fund disclosures."""
from collections import defaultdict
from itertools import combinations
from decimal import Decimal
import re
from datetime import datetime
from fastapi import HTTPException
from pydantic import BaseModel, Field

class Position(BaseModel):
    scheme:str = Field(pattern='^[A-Z]{3,10}$')
    amount:Decimal = Field(gt=0,le=1000000000,decimal_places=2)

class Portfolio(BaseModel):
    positions:list[Position]=Field(min_length=1,max_length=7)
    month:str|None=None

def catalogue(db):
    rows=db.execute("""SELECT DISTINCT day,scheme,fund FROM holdings ORDER BY day DESC,scheme""")
    dates={}
    for row in rows:
        dates.setdefault(row['day'],{})[row['scheme']]=row['fund']
    return dates

def xray(db,request):
    day=request.month or db.execute("SELECT max(day) FROM holdings").fetchone()[0]
    amounts={item.scheme:float(item.amount) for item in request.positions}
    if len(amounts)!=len(request.positions):
        raise HTTPException(422,'Combine duplicate funds into one amount.')
    total=sum(amounts.values())
    by_fund={key:defaultdict(float) for key in amounts}
    assets={}
    groups=defaultdict(float)
    rows=db.execute("""SELECT h.*,s.url FROM holdings h JOIN sources s USING(source)
                        WHERE day=? ORDER BY sheet_row""",(day,))
    for r in rows:
        key=r['scheme']
        if key not in amounts:
            continue
        url=r['url']
        isin=r['isin']
        weight=r['weight_fraction']
        by_fund[key][isin]+=weight
        entry=assets.setdefault(isin,dict(name=r['instrument'],isin=isin,amount=0,parts={}))
        value=amounts[key]*weight
        entry['amount']+=value
        entry['parts'][key]=entry['parts'].get(key,0)+value
        category=(r['industry_or_rating'] or 'Unclassified').rstrip(' #')
        groups[category]+=value
    if not all(by_fund.values()):
        raise HTTPException(422,'Missing disclosure for this fund and month.')
    pairs=[]
    for a,b in combinations(amounts,2):
        common=by_fund[a].keys() & by_fund[b].keys()
        overlap=sum(min(by_fund[a][k],by_fund[b][k]) for k in common)
        pairs.append(dict(a=a,b=b,shared=len(common),pct=overlap*100))
    ranked=sorted(assets.values(),key=lambda x:-x['amount'])
    return dict(day=day,url=url,total=total,assets=ranked,pairs=pairs,
                coverage=sum(x['amount'] for x in ranked)/total,
                groups=sorted(groups.items(),key=lambda item:-item[1]))

class Documents(BaseModel):
    pages:list[str]=Field(min_length=1,max_length=30)

DATE=r'\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})\b'
def as_date(value):
    for fmt in ['%Y-%m-%d','%d/%m/%Y','%d-%m-%Y','%d.%m.%Y','%d %b %Y','%d %B %Y','%B %d %Y','%b %d %Y']:
        try:
            return datetime.strptime(value.replace(',',''),fmt).date().isoformat()
        except ValueError:
            pass
    return None

def redact(text):
    text=re.sub(r'(?i)\b[A-Z]{5}\d{4}[A-Z]\b|[\w.+-]+@[\w.-]+|\b\d{9,18}\b','[hidden]',text)
    return re.sub(r'(?i)\b(?:folio|account|mobile|phone|pan)\s*(?:no\.?|number)?\s*[:#-]?\s*[\w/-]+','[hidden]',text)

def analyze(db,pages):
    if sum(map(len,pages))>180000:
        raise HTTPException(422,'Select fewer pages or shorten the text.')
    schemes=next(iter(catalogue(db).values()))
    output=[]
    for n,page in enumerate(pages,1):
        text=redact(page)
        flat=' '.join(text.split())
        funds=[k for k,v in schemes.items() if v.lower() in flat.lower()]
        plans=list(dict.fromkeys(x.title() for x in re.findall(r'\b(Direct|Regular)\b',flat,re.I)))
        dates=list(dict.fromkeys(d for v in re.findall(DATE,flat) if (d:=as_date(v))))
        amounts=list(dict.fromkeys(re.findall(r'(?:₹|INR\b|Rs\.?)\s*[\d,]+(?:\.\d+)?',flat,re.I)))
        rates=[]
        for m in re.finditer(r'\b(BER|TER|Base Expense Ratio|Total Expense Ratio|Expense Ratio)\b(?:\s*\((?:BER|TER)\))?[\s:=-]*(\d{1,2}(?:\.\d{1,5})?)\s*%',flat,re.I):
            label=m[1].upper()
            basis='BER' if label.startswith('B') else 'TER' if label.startswith('T') else 'Unspecified'
            rate=dict(basis=basis,value=m[2])
            if len(funds)==len(plans)==len(dates)==1 and basis!='Unspecified':
                row=db.execute("""SELECT ber_pct,ter_pct,url FROM expenses JOIN sources USING(source)
                    WHERE fund=? AND plan=? AND day=?""",(schemes[funds[0]],plans[0],dates[0])).fetchone()
                if row:
                    rate.update(reference=row[basis.lower()+'_pct'],url=row['url'])
            rates.append(rate)
        passages=[x.strip()[:380] for x in re.split(r'(?<=[.!?])\s+|\n+',text)
           if re.search(r'\b(exit window|exit option|effective|deadline|merger|revised|cancellation|fundamental attributes|allotment|debited|rejected)\b',x,re.I)]
        output.append(dict(page=n,funds=funds,plans=plans,dates=dates[:20],amounts=amounts[:20],
                           rates=rates[:12],passages=passages[:6]))
    return output
