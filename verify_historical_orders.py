"""Offline-clock integration test with actual historical NSE prices. Isolated server only."""
from pathlib import Path
import os, tempfile, time
from types import SimpleNamespace
from unittest.mock import patch
import personal, paper_market as market
from verify_live_ui import run
from datetime import datetime

def test():
    symbol='ADANIENT'
    import sqlite3
    with sqlite3.connect(personal.MARKET.as_uri()+'?mode=ro', uri=True) as db:
        isin=db.execute('SELECT isin FROM nifty50 WHERE symbol=?',(symbol,)).fetchone()[0]
    token=market.upstox_local.token()
    if token:
        day=datetime.now(market.IST).date()
        start=day-market.timedelta(days=7)
        key=market.quote('NSE_EQ|'+isin,safe='')
        url=f'https://api.upstox.com/v3/historical-candle/{key}/minutes/5/{day}/{start}'
        response=market.requests.get(url,headers={'Authorization':'Bearer '+token},timeout=10,allow_redirects=False)
        response.raise_for_status()
        bars=sorted([int(datetime.fromisoformat(row[0]).timestamp()),*map(market.paise,row[1:5])]
                    for row in response.json()['data']['candles'])
        latest=max(datetime.fromtimestamp(b[0],market.IST).date() for b in bars if market.regular(b[0]))
        bars=[b for b in bars if market.regular(b[0]) and datetime.fromtimestamp(b[0],market.IST).date()==latest]
        print('Source: Upstox historical candles',latest,flush=True)
    else:
        bars=market.yahoo(symbol)['bars']
    i=next(i for i in range(1,len(bars)-1) if bars[i+1][4]<bars[i][4])
    before,after=bars[i:i+2]
    print('HISTORICAL REPLAY',symbol,datetime.fromtimestamp(before[0],market.IST),before[4]/100,after[4]/100,flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        with patch.object(personal,"PRIVATE",root/"test.sqlite"):
            import server, paper_engine as engine
        def index():
            return i+int(all((root/f'{w}.closed').exists() for w in [375,1366]))
        def tick(name,keys):
            assert name==symbol
            n=index()
            return dict(price=bars[n][4],ts=bars[n][0],bars=bars[:n+1])
        clock=SimpleNamespace(time=lambda:bars[index()][0],monotonic=time.monotonic)
        with patch.object(personal,'PRIVATE',root/'test.sqlite'), patch.object(market,'time',clock), patch.object(engine,'time',clock), patch.object(market,'quote_tick',tick), patch.object(market.upstox_local,'token',return_value=None), patch.dict(os.environ,IQ_REPLAY_DIR=tmp,IQ_REPLAY_FILL=str(after[4]),IQ_REPLAY_TS=str(after[0])):
            snapshot=market.snapshot
            def replay(*args):
                result=snapshot(*args)
                result.update(source='Historical replay',interval='Recorded 5 min candles')
                return result
            with patch.object(server,'snapshot',replay):
                run()
if __name__=='__main__':test()

