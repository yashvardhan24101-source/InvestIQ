"""Local InvestIQ web API. Keep private questions on the host."""
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/'.webdeps'))
import json
import re
import sqlite3
from contextlib import closing
from decimal import Decimal, ROUND_HALF_UP
from functools import lru_cache
from threading import Lock
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware
import os
HOSTED = os.getenv('INVESTIQ_PREVIEW') == '1'
if HOSTED:
    app = FastAPI(title='InvestIQ preview', docs_url=None, redoc_url=None)
    if os.getenv('INVESTIQ_ENABLE_CLOUD_ACCOUNTS') == '1':
        if os.getenv('INVESTIQ_USE_POSTGRES') != '1':
            raise RuntimeError('Cloud accounts require PostgreSQL storage')
        from accounts import router as accounts_router
        from paper_engine import router as paper_router
        app.include_router(accounts_router)
        app.include_router(paper_router)
        from synthetic_market import router as synthetic_router
        app.include_router(synthetic_router)
    else:
        @app.get('/api/account')
        def guest():
            return None
    def search(q,source,limit):
        return []
else:
    from retrieval import search
    import onnxruntime as ort
    import numpy as np
    from tokenizers import Tokenizer
    
    from paper_engine import lifespan, router as paper_router
    app = FastAPI(title='InvestIQ', lifespan=lifespan)
    app.include_router(paper_router)
    app.add_middleware(TrustedHostMiddleware,allowed_hosts=['127.0.0.1','localhost','testserver'])
inference = Lock()

def connection():
    path = ROOT/'api/market.db3' if HOSTED else ROOT/'investiq.sqlite'
    db = sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)
    db.row_factory=sqlite3.Row
    db.execute('BEGIN')
    return closing(db)

@app.get('/api/dashboard')
def dashboard():
    with connection() as db:
        funds = db.execute("""WITH ranked AS (
          SELECT code,name,day,nav_inr, row_number() OVER(PARTITION BY code ORDER BY day DESC) AS rn,
          count(*) OVER(PARTITION BY code) AS observations
          FROM nav WHERE plan='Direct Plan' AND option LIKE 'Growth%')
          SELECT code,name,day,nav_inr FROM ranked WHERE observations>=180 AND rn=1 ORDER BY name""")
        items = [dict(r) for r in funds]
        stocks = db.execute("""WITH dates AS (SELECT DISTINCT day FROM prices
           WHERE exchange='NSE' ORDER BY day DESC LIMIT 2)
           SELECT a.symbol,n.company,n.industry,a.day,b.day AS previous,a.close,
           100*(a.close/b.close-1) AS pct,a.volume
           FROM prices a JOIN nifty50 n ON a.symbol=n.symbol JOIN prices b ON
           b.exchange=a.exchange AND b.symbol=a.symbol AND b.series=a.series
           WHERE a.exchange='NSE' AND a.day=(SELECT max(day) FROM dates)
           AND b.day=(SELECT min(day) FROM dates) AND b.day<a.day ORDER BY pct DESC""")
        fees = db.execute("""SELECT e.* FROM expenses e WHERE day=(
            SELECT max(day) FROM expenses) ORDER BY fund,plan""")
        if HOSTED:
            return dict(funds=items, stocks=[dict(r) for r in stocks], fees=[dict(r) for r in fees],
                        refresh=db.execute('SELECT refresh FROM metadata').fetchone()[0],errors=[],chunks=0,preview=True,synthetic=os.getenv("INVESTIQ_ENABLE_CLOUD_ACCOUNTS")=="1")
        status = json.loads((ROOT/'status.json').read_text())
        return dict(funds=items, stocks=[dict(r) for r in stocks],fees=[dict(r) for r in fees],
                    refresh=status['utc'],errors=list(status['errors']),chunks=status['chunks'])

@app.get('/api/fund/{code}')
def series(code:str):
    with connection() as db:
        rows = db.execute("""SELECT day,nav_inr FROM nav WHERE code=? AND plan='Direct Plan'
        AND option LIKE 'Growth%' ORDER BY day""",(code,)).fetchall()
        if not rows:
            raise HTTPException(404,'No direct growth NAV history')
        return [list(r) for r in rows]

class Scenario(BaseModel):
    monthly: Decimal = Field(ge=1,le=10000000,decimal_places=2)
    years: int = Field(ge=1,le=50)
    annual: Decimal = Field(ge=-50,le=50,decimal_places=2)
    step: Decimal = Field(ge=0,le=25,decimal_places=2)

def money(x):
    return float(x.quantize(Decimal('.01'),rounding=ROUND_HALF_UP))

@app.post('/api/sip')
def sip(data:Scenario):
    factor=(1+data.annual/100)**(Decimal(1)/12)
    invested=balance=Decimal(0)
    payment=data.monthly
    result=[]
    for year in range(1,data.years+1):
        for _ in range(12):
            balance=balance*factor+payment
            invested+=payment
        result.append(dict(year=year,total=money(balance),deposits=money(invested),gain=money(balance-invested)))
        payment*=1+data.step/100
    return result

class Fee(BaseModel):
    fund:str
    amount:Decimal=Field(gt=0,le=1000000000,decimal_places=2)

@app.post('/api/fees')
def fees(data:Fee):
    with connection() as db:
        rows=db.execute("""SELECT e.*,s.url FROM expenses e JOIN sources s USING(source)
         WHERE fund=? AND day=(SELECT max(day) FROM expenses WHERE fund=?) ORDER BY plan""",
         (data.fund,data.fund)).fetchall()
        if len(rows)!=2:
            raise HTTPException(404,'A matching pair of plans is unavailable.')
        rates=[Decimal(str(r['ter_pct'])) for r in rows]
        return dict(plans=[dict(r,annual=money(data.amount*rate/100)) for r,rate in zip(rows,rates)],
                    difference=money(data.amount*(rates[1]-rates[0])/100))

@lru_cache(maxsize=1)
def model():
    options=ort.SessionOptions()
    options.intra_op_num_threads=3
    options.enable_cpu_mem_arena=False
    session=ort.InferenceSession(str(ROOT/'models/smol.onnx'),options,providers=['CPUExecutionProvider'])
    return session, Tokenizer.from_file(str(ROOT/'models/smol.json'))

def choose(prompt,count):
    session,tokenizer=model()
    tokens=tokenizer.encode(prompt).ids
    inputs=dict(input_ids=np.array([tokens],dtype=np.int64),
                position_ids=np.arange(len(tokens),dtype=np.int64)[None,:],
                attention_mask=np.ones((1,len(tokens)),dtype=np.int64))
    for field in session.get_inputs():
        if field.name.startswith('past_key_values'):
            inputs[field.name]=np.empty((1,3,0,64),dtype=np.float32)
    scores=session.run(['logits'],inputs)[0][0,-1]
    return max(range(count),key=lambda i:scores[tokenizer.encode(str(i+1)).ids[0]])

def select_excerpt(question,hits):
    """Constrain the model to choosing an evidence sentence, never generating numbers."""
    sentences=[]
    for i,h in enumerate(hits):
        for sentence in re.split(r'(?<=[.!?])\s+',h['text']):
            if 40<=len(sentence)<=420 and sentence not in [t for _,t in sentences]:
                sentences.append((i,sentence))
    if not sentences:
        return hits[0]['text'],0,False
    terms=set(re.findall(r'\w{4,}',question.lower()))
    def score(pair):
        return len(terms.intersection(re.findall(r'\w+',pair[1].lower()))) - pair[0]*0.75
    choices=sorted(sentences,key=score,reverse=True)[:4]
    if HOSTED or len(choices)==1:
        return choices[0][1],choices[0][0],False
    options='\n'.join(f'{n+1}. {s}' for n,(_,s) in enumerate(choices))
    prompt = ('<|im_start|>system\nSelect the sentence answering the question. Return only its number.'
              '<|im_end|>\n<|im_start|>user\n'+question+'\n'+options+'<|im_end|>\n<|im_start|>assistant\n')
    try:
        idx=choose(prompt,len(choices))
        if score(choices[idx])<score(choices[0])-0.5:
            idx=0
        return choices[idx][1],choices[idx][0],True
    except Exception as error:
        print("Local model unavailable:",error,flush=True)
        return choices[0][1],choices[0][0],False

class Question(BaseModel):
    question: str=Field(min_length=3,max_length=360)

def definition(q):
    if not re.search(r'\b(what is|what does|explain|define|meaning|what.s)\b',q,re.I):
        return None
    if re.search(r'\b(difference|versus|vs|my|ber|why|compare)\b',q,re.I):
        return None
    if re.search(r'\b(ter|expense ratio)\b',q,re.I):
        topic="Expense ratio"
        zone="expenseRatio"
        text=("The total expense ratio (TER) is the annual cost of running a fund as a percentage of its assets. "
              "At a constant ₹1,00,000 balance, a 0.5% TER works out to about ₹500 a year. "
              "The published NAV already reflects these expenses.")
    elif re.search(r'\b(nav|net asset value)\b',q,re.I):
        topic="Net asset value"
        zone="NetAssetValueNAV"
        text=("NAV is the value of one mutual fund unit on a given date. "
              "For example, 20 units at a NAV of ₹50 are worth ₹1,000.")
    elif re.search(r'\bsip\b',q,re.I):
        with connection() as db:
            hit=db.execute("""SELECT title,locator,text,url FROM chunks JOIN sources USING(source)
                WHERE source='angel' AND text LIKE '%is a way of investing%' LIMIT 1""").fetchone()
        if hit:
            return dict(used=False,label="SIP explained",hits=[dict(hit)],
                        text="A systematic investment plan (SIP) invests a set amount in a mutual fund on a schedule. For example, ₹500 every month adds up to ₹6,000 of contributions in a year.")
        if HOSTED:
            return dict(used=False,label='SIP explained',hits=[],text='A systematic investment plan invests a fixed amount in a mutual fund at regular intervals. At ₹500 per month you contribute ₹6,000 in one year.')
        return None
    else:
        return None
    return dict(used=False,label="Worked example" ,text=text,hits=[
        dict(title="AMFI",locator=topic,text="Read the definition in AMFI’s investor knowledge centre.",
             url="https://www.amfiindia.com/investor/knowledge-center-info?zoneName="+zone)])

@app.post('/api/ask')
def ask(data:Question):
    q=data.question.strip()
    if len(q)<3:
        raise HTTPException(422,'Please enter a longer question.')
    glossary=definition(q)
    if glossary:
        return glossary
    source=None
    for pattern,key in [(r'\b(zerodha|coin)\b','coin'),(r'\bgroww\b','grow'),
                        (r'fake trading|scam','scam'),(r'\bnbfc','rbi'),(r'repo rate','rbirates'),
                        (r'\b(ber|ter)\b|expense ratio','amfi'),(r'what is (a |an )?sip','angel')]:
        if re.search(pattern,q,re.I):
            source=key
            break
    with inference:
        hits=search(q,source,5)
        terms=set(re.findall(r'[a-z0-9]{3,}',q.lower()))-set('how the and which for can you are what from why does this was should will fund with have about when'.split())
        if not hits or not any(terms.intersection(re.findall(r'\w+',h['text'].lower())) for h in hits[:3]):
            return dict(text='I could not verify that in the indexed documents. Try a fund name, broker or financial term.',hits=[],used=False)
        text,idx,used=select_excerpt(q,hits[:3])
        hits.insert(0,hits.pop(idx))
        return dict(text=text,hits=hits[:3],used=used)

from analysis_tools import Documents, Portfolio, analyze, catalogue, xray
from conversation import Turn, converse

@app.get('/api/disclosures')
def disclosures():
    with connection() as db:
        return catalogue(db)

@app.post('/api/xray')
def portfolio(request:Portfolio):
    with connection() as db:
        return xray(db,request)

@app.post('/api/analyze')
def documents(request:Documents):
    with connection() as db:
        return analyze(db,request.pages)

@app.post('/api/chat')
def chat(turn:Turn):
    def rank(q,hits):
        with inference:
            return select_excerpt(q,hits)
    with connection() as db:
        return converse(db,turn,lambda values:sip(Scenario(**values))[-1],
                        lambda q:ask(Question(question=q)),rank)


from timeline import Replay,replay

@app.post('/api/replay')
def time_machine(request:Replay):
    with connection() as db:
        return replay(db,request)

@app.get('/api/reference/{key}')
def reference(key:str):
    with connection() as db:
        rows=db.execute("""SELECT title,locator,text,url,fetched FROM chunks JOIN sources USING(source)
            WHERE source=? ORDER BY chunks.rowid LIMIT 50""",(key,)).fetchall()
        return [dict(r) for r in rows]

@app.post('/api/link')
def linked_source(request:Question):
    with connection() as db:
        match=db.execute("SELECT source FROM sources WHERE url=?",(request.question.strip(),)).fetchone()
    if not match:
        raise HTTPException(422,'This link is outside the local index. Paste the article, post or video transcript below.')
    return reference(match[0])

if not HOSTED:
    from accounts import router as accounts_router
    from oauth_signin import router as oauth_router
    app.include_router(accounts_router)
    app.include_router(oauth_router)
    from paper_market import snapshot, paise, IST
    from datetime import datetime

    @app.get('/api/paper/quote/{symbol}')
    def paper_quote(symbol: str):
        with connection() as db:
            instruments = {s:'NSE_EQ|'+isin for s,isin in db.execute('SELECT symbol,isin FROM nifty50') if isin}
            if symbol not in instruments:
                raise HTTPException(404, 'Unknown NSE stock')
            rows = db.execute("""SELECT day,open,high,low,close FROM prices
                WHERE exchange='NSE' AND series='EQ' AND symbol=? ORDER BY day DESC LIMIT 60""",(symbol,))
            daily = [[int(datetime.fromisoformat(day).replace(tzinfo=IST).timestamp()),
                      *map(paise,ohlc)] for day,*ohlc in rows if all(ohlc)]
        return snapshot(symbol, instruments, daily[::-1])


    app.mount('/',StaticFiles(directory=ROOT/'web',html=True),name='web')

if __name__=='__main__':
    import uvicorn
    uvicorn.run(app,host='127.0.0.1',port=8765,access_log=False)
