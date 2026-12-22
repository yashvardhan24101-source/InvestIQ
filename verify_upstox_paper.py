"""Exercise the real broker parser and background poller with synthetic HTTP responses."""
import asyncio
import time
import tempfile
from pathlib import Path
from unittest.mock import patch, Mock
from verify_paper import engine, market, personal, action, Action, submit, sync


async def test():
    symbol = 'ADANIENT'
    key = engine.instruments()[symbol]
    sample = {'instrument_token':key, 'last_price':100, 'last_trade_time':str((int(time.time())-120)*1000)}
    def response(url, **kw):
        assert url == 'https://api.upstox.com/v2/market-quote/quotes'
        assert key in kw['params']['instrument_key'].split(',')
        assert kw['headers']['Authorization']=='Bearer fixture'
        r = Mock()
        r.json.return_value = {'status':'success','data':{'NSE_EQ:'+symbol:sample.copy()}}
        return r
    def move(price):
        sample.update(last_price=price,last_trade_time=str(int(time.time()*1000)))
        market.slot('broker')[1].clear()
    async def wait_for_fill(count):
        # No browser, explicit scan or order API call during this interval.
        await asyncio.sleep(5.6)
        state=sync()['book']
        assert len(state['trades'])==count, state['trades']
        return state
    with tempfile.TemporaryDirectory() as folder, patch.object(personal,'PRIVATE',Path(folder)/'test.sqlite'), patch.object(market.upstox_local,'token',return_value='fixture'), patch.object(market.requests,'get',side_effect=response), patch.object(market,'regular',return_value=True):
        market.slot.cache_clear()
        async with engine.lifespan(None):
            book=dict(cash=10000000,quotes=[dict(symbol=symbol,price=10000)],positions={},trades=[],orders=[])
            action(Action(action='sync',initial=book),'test')
            submit('Limit',10,10100)
            await wait_for_fill(0)
            move(97)
            b=await wait_for_fill(1)
            assert b['positions']['0']['qty']==10
            submit('Limit',4,10500,'Sell')
            submit('Stop loss',6,9500,'Sell')
            move(106)
            b=await wait_for_fill(2)
            assert b['positions']['0']['qty']==6
            move(92)
            b=await wait_for_fill(3)
            assert not b['positions'] and not b['orders'] and b['cash']==10000600
            print('PASS simulated broker responses, stale price blocked, unattended fills:',[(t['type'],t['price']/100) for t in reversed(b['trades'])])
        market.slot.cache_clear()


if __name__=='__main__':
    asyncio.run(test())
