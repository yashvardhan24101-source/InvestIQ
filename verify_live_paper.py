"""Live read-only quotes and an isolated disposable simulator. No broker order calls."""
import asyncio, tempfile, time
from datetime import datetime
from pathlib import Path
from unittest.mock import patch
import server, personal, paper_engine as engine
from paper_engine import Action,action,market

async def main():
    with tempfile.TemporaryDirectory() as tmp, patch.object(personal,'PRIVATE',Path(tmp)/'test.db'):
        async with engine.lifespan(None):
            symbols=[]
            keys=engine.instruments()
            for symbol in ['ADANIENT','RELIANCE','INFY','HDFCBANK']:
                if symbol not in keys: continue
                quote=market.quote_tick(symbol,keys)
                if not market.fresh(quote): continue
                ref=quote['price']
                print(symbol, 'Upstox' if market.upstox_local.token() else 'Yahoo Finance',ref/100,datetime.fromtimestamp(quote['ts'],market.IST).isoformat(),flush=True)
                initial=dict(cash=10000000,quotes=[dict(symbol=symbol,price=ref)],positions={'0':dict(qty=2,cost=ref*2)},orders=[],trades=[])
                rev=action(Action(action='sync',initial=initial),symbol)['revision']
                for kind,side,target in [('Stop loss','Sell',ref-1),('Limit','Buy',ref-1),('Limit','Sell',ref+1)]:
                    result=action(Action(action='place',revision=rev,order=dict(index=0,qty=1,type=kind,side=side,target=target)),symbol)
                    assert not result['filled']
                    rev=result['revision']
                symbols.append(symbol)
            if not symbols: raise SystemExit('No fresh market data')
            print('Queued',len(symbols)*3,'virtual orders',flush=True)
            seen=set()
            for _ in range(20):
                await asyncio.sleep(6)
                for symbol in symbols:
                    book=action(Action(action='sync'),symbol)['book']
                    for t in book['trades']:
                        key=symbol,t['type'],t['side']
                        if key in seen: continue
                        assert 0<=t['filledAt']-t['ts']<=60
                        assert (t['price']>=t['target'] if key[1:] == ('Limit','Sell') else t['price']<=t['target'])
                        seen.add(key)
                        print(*key,'target',t['target']/100,'fill',t['price']/100,datetime.fromtimestamp(t['filledAt'],market.IST).isoformat(),flush=True)
                if len({x[1:] for x in seen})==3: return
            raise SystemExit('Some triggers not observed during test window')

if __name__=='__main__': asyncio.run(main())
