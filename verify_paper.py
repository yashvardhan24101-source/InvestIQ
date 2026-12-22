"""Offline tests. Controlled quotes and temporary books, no broker credentials."""
import asyncio
import tempfile
import time
from datetime import datetime
from pathlib import Path
from unittest.mock import patch
import server
import personal
import paper_engine as engine
from paper_engine import Action, action, market, HTTPException


def sync():
    return action(Action(action='sync'), 'test')


def submit(kind, qty, price, side='Buy'):
    rev = sync()['revision']
    return action(Action(action='place', revision=rev, order=dict(
        index=0,side=side,type=kind,qty=qty,target=price)), 'test')


def fails(fn, status):
    try:
        fn()
    except HTTPException as exc:
        assert exc.status_code==status
    else:
        raise AssertionError('Expected refusal')


async def test():
    tick = dict(price=10000,ts=0)
    book = dict(cash=10000000, quotes=[dict(symbol='ADANIENT',price=10000)],
                positions={},trades=[],orders=[])
    with tempfile.TemporaryDirectory() as folder, patch.object(personal,'PRIVATE',Path(folder)/'unit.sqlite'), patch.object(market,'quote_tick',return_value=tick), patch.object(market,'regular',return_value=True):
        async with engine.lifespan(None):
            action(Action(action='sync', initial=book), 'test')
            fails(lambda:submit('Market',1,None),422)
            submit('Limit',10,9800)
            fails(lambda:submit('Limit',1000,10000),422)
            engine.scan()
            assert len(sync()['book']['orders'])==1
        # Restart with no UI or API traffic. Only the monitor can fill these orders.
        tick.update(price=9700,ts=int(time.time()))
        async with engine.lifespan(None):
            await asyncio.sleep(.4)
            state=sync()
            assert state['book']['positions']['0']==dict(qty=10,cost=97000)
            assert state['revision']==3
            fails(lambda:action(Action(action='cancel',revision=2,cancel=0),'test'),409)
            submit('Stop loss',6,9500,'Sell')
            fails(lambda:submit('Limit',5,10500,'Sell'),422)
            submit('Limit',4,10500,'Sell')
            tick.update(price=10500)
            engine.scan()
            assert sync()['book']['positions']['0']['qty']==6
        tick.update(price=9300)
        async with engine.lifespan(None):
            await asyncio.sleep(.4)
            engine.scan()
            b=sync()['book']
            assert b['cash']==10000800 and len(b['trades'])==3
            assert not b['positions'] and not b['orders']
            submit('Limit',1,9000)
            action(Action(action='cancel',revision=sync()['revision'],cancel=0),'test')
            tick.update(price=8000)
            engine.scan()
            assert len(sync()['book']['trades'])==3
    print('PASS: restart, unattended limit/stop fills, gap price, reservations, cancellation, stale quotes and revision conflicts')


if __name__=='__main__':
    asyncio.run(test())
