"""Intraday adapter and forming candle regression, independent of market hours."""
from datetime import datetime
from unittest.mock import patch,Mock
import paper_market as market

day=datetime(2026,12,22,9,15,tzinfo=market.IST)
ts=int(day.timestamp())
key='NSE_EQ|TEST'
r=Mock()
r.json.return_value={'data':{'candles':[
    ['2026-12-22T09:20:00+05:30',10,11,9,10],
    [day.isoformat(),10,12,9,10],
    ['2026-12-21T15:20:00+05:30',90,95,81,82],
    ['2026-12-22T09:25:00+05:30',10,1,9,10],
    ['malformed']]}}
with patch.object(market.time,'time',return_value=ts+10) as now, patch.object(market.time,'monotonic',side_effect=lambda: now.return_value), patch.object(market.requests,'get',return_value=r) as get:
    market.slot.cache_clear()
    def read(seconds,price):
        now.return_value=ts+seconds
        return market.broker_chart(key,'fixture',dict(ts=ts+seconds,price=price))[0]
    assert read(10,1250)==[[ts,1000,1250,900,1250]]
    assert '/intraday/NSE_EQ%7CTEST/minutes/5' in get.call_args.args[0]
    assert read(14,875)==[[ts,1000,1250,875,875]]
    assert read(313,1110)[-1]==[ts+300,1000,1110,900,1110]
    assert read(610,1090)[-1]==[ts+600,1090,1090,1090,1090]
    assert read(625,1030)[-1]==[ts+600,1090,1090,1030,1030]
    assert read(640,1190)[-1]==[ts+600,1090,1190,1030,1190]
    print('PASS: intraday ISO candles, tick aggregation, rollover and row rejection')

