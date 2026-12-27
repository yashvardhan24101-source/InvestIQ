"""Local paper books. SQLite revision checks serialize fills, resets and cancellations."""
from contextlib import closing, asynccontextmanager
import json
import logging
import os
import secrets
import sqlite3
import threading
import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, SecretStr
from accounts import current
from personal import store, MARKET
import paper_market as market
import upstox_local

router = APIRouter(prefix='/api/account/paper')
log = logging.getLogger('uvicorn.error')
heartbeat = 0


def instruments():
    with closing(sqlite3.connect(MARKET.as_uri()+'?mode=ro', uri=True)) as db:
        if os.getenv('INVESTIQ_PREVIEW') == '1':
            return {symbol: None for (symbol,) in db.execute('SELECT symbol FROM nifty50')}
        return {s:'NSE_EQ|'+isin for s,isin in db.execute('SELECT symbol,isin FROM nifty50') if isin}


def identity(request: Request, response: Response):
    response.headers['Cache-Control'] = 'no-store'
    user = current(request)
    expected = str(user['id']) if user else 'guest'
    if request.headers.get('x-investiq-user') != expected:
        raise HTTPException(401, 'Session changed. Reload InvestIQ.')
    if user:
        return 'account:'+expected
    if os.getenv('INVESTIQ_PREVIEW') == '1':
        raise HTTPException(401, 'Sign in to access your paper portfolio.')
    key = request.cookies.get('iq_paper')
    if not key or len(key) != 64 or not key.isalnum():
        key = secrets.token_hex(32)
        response.set_cookie('iq_paper', key, httponly=True, samesite='strict', secure=request.url.scheme=='https', max_age=31536000)
    return 'guest:'+key


class Access(BaseModel):
    token: SecretStr


@router.post('/connect')
def connect(access: Access, who=Depends(identity)):
    if os.getenv('INVESTIQ_PREVIEW') == '1':
        raise HTTPException(503, 'Broker connections are unavailable on the public preview.')
    token = access.token.get_secret_value().strip()
    keys = instruments()
    try:
        data = market.broker_quotes(keys.values(), token)
        if not keys or not any(k in data for k in keys.values()):
            raise ValueError()
    except Exception:
        raise HTTPException(400, 'Could not verify NSE quotes with Upstox. Check your Analytics Token and network.')
    lock, cache = market.slot('broker')
    with lock:
        upstox_local.save(token)
        cache.clear()
    return {'quotes':len(data)}


class Order(BaseModel):
    index: int = Field(ge=0, strict=True)
    side: Literal['Buy','Sell']
    qty: int = Field(gt=0, le=100000000, strict=True)
    type: Literal['Market','Limit','Stop loss']
    target: int | None = Field(None, gt=0, le=1000000000, strict=True)


class Action(BaseModel):
    action: Literal['sync','place','cancel','reset']
    revision: int = 0
    initial: dict | None = None
    order: Order | None = None
    cancel: int | None = Field(None, ge=0)


def validate(book, order, price):
    i, qty = order['index'], order['qty']
    if i >= len(book['quotes']) or not price:
        raise HTTPException(422,'Check the symbol and order price.')
    if order['side']=='Buy':
        reserved = sum(o['qty']*o['target'] for o in book['orders'] if o['side']=='Buy')
        if order['type']=='Stop loss' or qty*price > book['cash']-reserved:
            raise HTTPException(422,'Insufficient unreserved cash or invalid buy order.')
    else:
        reserved = sum(o['qty'] for o in book['orders'] if o['side']=='Sell' and o['index']==i)
        if qty+reserved > book['positions'].get(str(i),{}).get('qty',0):
            raise HTTPException(422,'Not enough unreserved shares.')


def bootstrap(book, keys):
    try:
        symbols = [q['symbol'] for q in book['quotes']]
        if not symbols or len(set(symbols))!=len(symbols) or not set(symbols)<=keys.keys():
            raise ValueError()
        if type(book['cash'])!=int or book['cash']<0 or not isinstance(book['trades'],list):
            raise ValueError()
        for q in book['quotes']:
            if type(q['price'])!=int or q['price']<=0:
                raise ValueError()
        for i,p in book['positions'].items():
            if not 0<=int(i)<len(symbols) or type(p['qty'])!=int or p['qty']<=0 or type(p['cost'])!=int or p['cost']<0:
                raise ValueError()
        pending, book['orders'] = book['orders'], []
        for raw in pending:
            o = Order.model_validate(raw).model_dump()
            if o['type']=='Market':
                raise ValueError()
            validate(book,o,o['target'])
            book['orders'].append(o)
        return book
    except (KeyError,ValueError,TypeError,AttributeError,HTTPException):
        raise HTTPException(422,'Unable to import this practice portfolio. Original browser data preserved.')


def execute(book, order, tick):
    if not market.fresh(tick):
        return False
    price = tick['price']
    buy = order['side']=='Buy'
    if order['type']!='Market':
        below = buy or order['type']=='Stop loss'
        if (price>order['target'] if below else price<order['target']):
            return False
    i = str(order['index'])
    qty = order['qty']
    pos = book['positions'].setdefault(i,dict(qty=0,cost=0))
    book['cash'] += price*qty*(-1 if buy else 1)
    if buy:
        pos['cost'] += price*qty
        pos['qty'] += qty
    else:
        pos['cost'] -= (pos['cost']*qty + pos['qty']//2)//pos['qty']
        pos['qty'] -= qty
        if not pos['qty']:
            del book['positions'][i]
    book['quotes'][int(i)]['price'] = price
    book['trades'].insert(0,dict(order,price=price,ts=tick['ts'],filledAt=int(time.time())))
    return True


def write(who, revision, book):
    body = json.dumps(book,allow_nan=False)
    with store() as db:
        if revision:
            result = db.execute('UPDATE paper_books SET body=?, pending=?, revision=revision+1 WHERE owner=? AND revision=?',
                (body,len(book['orders']),who,revision))
        else:
            result = db.execute('INSERT INTO paper_books VALUES (?,1,?,?) ON CONFLICT(owner) DO NOTHING',(who,body,len(book['orders'])))
        if not result.rowcount:
            raise HTTPException(409,'Orders changed. Refresh and review before retrying.')


@router.post('')
def action(a: Action, who=Depends(identity)):
    if os.getenv('INVESTIQ_PREVIEW') == '1' and a.action == 'place':
        raise HTTPException(503, 'Paper orders are unavailable until an approved market feed is configured.')
    with store() as db:
        row = db.execute('SELECT revision,body FROM paper_books WHERE owner=?',(who,)).fetchone()
    revision = row['revision'] if row else 0
    book = json.loads(row['body']) if row else None
    if a.action!='sync' and (not book or revision!=a.revision):
        raise HTTPException(409,'Orders changed. Refresh and review before retrying.')
    filled = False
    if not book or a.action=='reset':
        book = bootstrap(a.initial,instruments())
        if os.getenv('INVESTIQ_PREVIEW') == '1' and book['orders']:
            raise HTTPException(503, 'Pending orders cannot be imported without an approved market feed.')
    elif a.action=='cancel':
        if a.cancel is None or a.cancel>=len(book['orders']):
            raise HTTPException(422,'Unknown order.')
        book['orders'].pop(a.cancel)
    elif a.action=='place':
        if not a.order or a.order.index>=len(book['quotes']):
            raise HTTPException(422,'Invalid order.')
        o = a.order.model_dump()
        q = book['quotes'][o['index']]
        keys = instruments()
        if q['symbol'] not in keys:
            raise HTTPException(422,'Symbol unavailable.')
        tick = market.quote_tick(q['symbol'],keys)
        if tick:
            q['price']=tick['price']
        if o['type']=='Market' and not market.fresh(tick):
            raise HTTPException(422,'Market orders need a fresh quote.')
        validate(book,o,tick['price'] if o['type']=='Market' else o['target'])
        if o['type']=='Stop loss' and o['target']>=q['price']:
            raise HTTPException(422,'Set the stop below the last price.')
        filled = execute(book,o,tick)
        if not filled:
            if o['type']=='Market':
                raise HTTPException(422,'Quote expired. Try again.')
            book['orders'].append(o)
    if not row or a.action!='sync':
        write(who,revision,book)
        revision+=1
    return dict(revision=revision,book=book,filled=filled,monitor=time.time()-heartbeat<40,
                broker=False if os.getenv('INVESTIQ_PREVIEW') == '1' else bool(upstox_local.token()))


def scan():
    global heartbeat
    heartbeat = time.time()
    if not market.regular(heartbeat):
        return
    with store() as db:
        rows = db.execute('SELECT owner,revision,body FROM paper_books WHERE pending>0').fetchall()
    if not rows:
        return
    keys = instruments()
    for row in rows:
        who,rev,body = row[0],row[1],row[2]
        try:
            book = json.loads(body)
            keep = []
            for o in book['orders']:
                symbol = book['quotes'][o['index']]['symbol']
                if symbol not in keys or not execute(book,o,market.quote_tick(symbol,keys)):
                    keep.append(o)
            if len(keep)!=len(book['orders']):
                book['orders']=keep
                write(who,rev,book)
        except HTTPException as e:
            if e.status_code!=409:
                raise
        except Exception:
            log.error('Paper book check failed. Retrying next cycle.')


def monitor(stop):
    while not stop.is_set():
        try:
            scan()
        except Exception:
            log.error('Paper monitor unavailable. Retrying next cycle.')
        stop.wait(5)


@asynccontextmanager
async def lifespan(app):
    with store() as db:
        db.execute('CREATE TABLE IF NOT EXISTS paper_books(owner TEXT PRIMARY KEY,revision INTEGER,body TEXT,pending INTEGER)')
    stop = threading.Event()
    thread = threading.Thread(target=monitor,args=(stop,),daemon=True)
    thread.start()
    try:
        yield
    finally:
        stop.set()
        thread.join(timeout=6)
