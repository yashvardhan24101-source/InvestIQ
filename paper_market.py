"""Read-only quotes. No broker order endpoints are used."""
from datetime import datetime, timezone, timedelta
from functools import lru_cache
import upstox_local
import time
from threading import Lock
from urllib.parse import quote

import requests

IST = timezone(timedelta(hours=5, minutes=30))


def regular(ts):
    d = datetime.fromtimestamp(ts, IST)
    return d.weekday() < 5 and 555 <= d.hour * 60 + d.minute < 930


def paise(x):
    n = round(float(x) * 100)
    if n <= 0:
        raise ValueError('Invalid price')
    return n


@lru_cache(maxsize=128)
def slot(key):
    return Lock(), {}


def cached(key, fetch, seconds):
    lock, store = slot(key)
    with lock:
        if time.monotonic() >= store.get('until', 0):
            try:
                store['data'] = fetch()
            except (requests.RequestException, LookupError, ValueError, TypeError, OverflowError, OSError):
                store['data'] = None
            store['until'] = time.monotonic() + seconds
        return store['data']


def yahoo(symbol):
    ticker = symbol + '.NS'
    url = 'https://query1.finance.yahoo.com/v8/finance/chart/' + quote(ticker, safe='')
    r = requests.get(url, params={'interval':'5m','range':'5d'},
                     headers={'User-Agent':'Mozilla/5.0'}, timeout=5)
    r.raise_for_status()
    result = r.json()['chart']['result'][0]
    m = result['meta']
    if m['symbol'] != ticker or m['currency'] != 'INR':
        raise ValueError('Symbol mismatch')
    values = result['indicators']['quote'][0]
    bars = []
    for i, ts in enumerate(result['timestamp']):
        if not regular(ts) or ts > time.time():
            continue
        try:
            o,h,l,c = [paise(values[k][i]) for k in ('open','high','low','close')]
        except (TypeError, ValueError, IndexError):
            continue
        if l <= min(o,c) <= max(o,c) <= h:
            bars.append([ts,o,h,l,c])
    if bars:
        date = datetime.fromtimestamp(bars[-1][0], IST).date()
        bars = [b for b in bars if datetime.fromtimestamp(b[0], IST).date() == date]
    return dict(price=paise(m['regularMarketPrice']), ts=int(m['regularMarketTime']), bars=bars)


def broker_quotes(keys, token):
    r = requests.get('https://api.upstox.com/v2/market-quote/quotes',
                     params={'instrument_key':','.join(keys)},
                     headers={'Authorization':'Bearer '+token}, timeout=5, allow_redirects=False)
    r.raise_for_status()
    return {v['instrument_token']: dict(price=paise(v['last_price']),ts=int(v['last_trade_time'])//1000)
            for v in r.json()['data'].values() if v.get('last_trade_time') and v.get('last_price')}


def quote_tick(symbol, instruments):
    token = upstox_local.token()
    if token:
        feed = cached('broker', lambda: broker_quotes(instruments.values(), token), 5)
        return (feed or {}).get(instruments[symbol])
    return cached(symbol, lambda: yahoo(symbol), 12 if regular(time.time()) else 180)


def fresh(tick):
    now = int(time.time())
    return bool(tick and regular(now) and regular(tick['ts']) and 0 <= now-tick['ts'] <= 60)


def broker_bars(key, token, day, intraday):
    instrument = quote(key, safe='')
    path = (f'intraday/{instrument}/minutes/5' if intraday else
            f'{instrument}/minutes/5/{day}/{day-timedelta(days=7)}')
    r = requests.get('https://api.upstox.com/v3/historical-candle/' + path,
                     headers={'Authorization':'Bearer '+token}, timeout=4, allow_redirects=False)
    r.raise_for_status()
    rows = r.json()['data']['candles']
    result = {}
    for row in rows:
        try:
            dt = datetime.fromisoformat(row[0])
            if dt.tzinfo is None:
                continue
            dt = dt.astimezone(IST)
            ts = int(dt.timestamp())
            if (not regular(ts) or ts > time.time() or dt.minute % 5 or dt.second
                    or (intraday and dt.date() != day)):
                continue
            o,h,l,c = map(paise,row[1:5])
            if l <= min(o,c) <= max(o,c) <= h:
                result[ts] = [ts,o,h,l,c]
        except (ValueError, TypeError, OverflowError, IndexError, KeyError, OSError):
            continue
    if not result:
        return []
    latest = datetime.fromtimestamp(max(result),IST).date()
    return [result[t] for t in sorted(result) if datetime.fromtimestamp(t,IST).date()==latest]


def broker_chart(key, token, tick):
    now = time.time()
    day = datetime.fromtimestamp(now,IST).date()
    bars = cached(('intraday',key,day,regular(now)),lambda: broker_bars(key,token,day,True),
                  5 if regular(now) else 120)
    # Never use historical prices as order triggers or blend different sessions.
    if fresh(tick):
        bucket = tick['ts']//300*300
        price = tick['price']
        bars = list(bars or [])
        # Accumulate only observed ticks until the provider publishes the full bar.
        lock, state = slot(('forming',key))
        with lock:
            if state.get('bucket') != bucket:
                state.update(bucket=bucket,ohlc=[bucket,price,price,price,price],ts=tick['ts'])
            forming = state['ohlc']
            forming[2] = max(forming[2],price)
            forming[3] = min(forming[3],price)
            if tick['ts'] >= state['ts']:
                forming[4] = price
                state['ts'] = tick['ts']
            if not bars or bucket > bars[-1][0]:
                return bars + [forming.copy()], '5 min · Upstox · Forming from ticks'
            if bucket == bars[-1][0]:
                ts,o,h,l,_ = bars[-1]
                bars[-1] = [ts,o,max(h,forming[2]),min(l,forming[3]),forming[4]]
        return bars,'5 min · Upstox · Intraday'
    if not bars:
        bars = cached(('history',key,day),lambda: broker_bars(key,token,day,False),180)
    return bars,'5 min · Upstox · Historical'


def snapshot(symbol, instruments, daily):
    token = upstox_local.token()
    tick = quote_tick(symbol, instruments)
    if token:
        bars, interval = broker_chart(instruments[symbol],token,tick)
    else:
        bars, interval = (tick and tick['bars']), '5 min · Yahoo Finance'
    now = int(time.time())
    live = fresh(tick)
    return dict(source='Upstox' if token else 'Yahoo Finance', now=now, closeAt=int(datetime.fromtimestamp(now, IST).replace(hour=15, minute=30, second=0, microsecond=0).timestamp()),
                status='Unavailable' if not tick else 'Market closed' if not regular(now)
                else 'Fresh quote' if live else 'Delayed',
                usable=live, price=tick['price'] if tick else None, ts=tick['ts'] if tick else None,
                bars=bars or daily, interval=interval if bars else 'Daily · NSE archive')
