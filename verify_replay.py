"""Check reconstruction against a tiny independent price path."""
import sqlite3
from math import isclose
from server import Replay, replay, HTTPException

db=sqlite3.connect(':memory:')
db.row_factory=sqlite3.Row
db.executescript("""
CREATE TABLE nav(code,day,name,nav_inr,plan,option);
INSERT INTO nav VALUES('12345','2025-01-01','Test',100,'Direct Plan','Growth'),
('12345','2025-01-02','Test',80,'Direct Plan','Growth'),
('12345','2025-01-03','Test',120,'Direct Plan','Growth');
CREATE TABLE holdings(fund,scheme,day);
CREATE TABLE expenses(fund,day,plan,ter_pct);
""")
def run(amounts,practice=False):
    return replay(db,Replay(start='2025-01-01',end='2025-01-03',practice=practice,
        flows=[dict(day=f'2025-01-0{i}',code='12345',amount=a) for i,a in enumerate(amounts,1)]))
r=run([1000,400,-120])
assert r['end']['total']==1680 and r['residual']==400
assert isclose(r['performance'],20) and isclose(r['maxDrawdown'],20)
assert r['shock']==1260
r=run([1000,400,-120],True)
assert r['end']['total']==100400 and r['shock']==99980
assert r['added']==r['removed']==0
for amounts in [[100001],[1000,-801]]:
    try:
        run(amounts,True)
        raise AssertionError('Invalid transaction allowed')
    except HTTPException as exc:
        assert exc.status_code==422
print('Replay balances, returns, stress and transaction limits passed.')
