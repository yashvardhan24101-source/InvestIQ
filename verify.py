"""Run offline integration checks against the local InvestIQ snapshot."""
import json
import sqlite3
import numpy as np
from retrieval import ROOT, search

db=sqlite3.connect((ROOT/"investiq.sqlite").as_uri()+"?mode=ro",uri=True)
assert db.execute("PRAGMA integrity_check").fetchone()[0]=="ok"
assert not db.execute("SELECT 1 FROM nav WHERE nav_inr<=0 OR day>date('now','+330 minutes') OR day<'2025-12-01'").fetchone()
assert not db.execute("SELECT 1 FROM expenses WHERE abs(ber_pct+brokerage_pct+transaction_pct+statutory_pct-ter_pct)>0.051").fetchone()
assert not db.execute("SELECT 1 FROM prices WHERE low>close OR high<close OR low<=0").fetchone()
assert not db.execute("SELECT 1 FROM chunks c LEFT JOIN passages p ON c.rowid=p.rowid WHERE c.text!=p.text OR p.text IS NULL").fetchone()
vectors = np.array([np.frombuffer(r[0],dtype='float32') for r in db.execute("SELECT embedding FROM chunks")])
assert vectors.shape[1]==384 and np.allclose(np.linalg.norm(vectors,axis=1),1,atol=1e-5)
chunks=[json.loads(line) for line in (ROOT/'chunks.jsonl').read_text(encoding='utf8').splitlines()]
assert len(chunks)==len(vectors)==len({r['id'] for r in chunks})
assert all(c['text'].strip() and c['locator'] and c['url'].startswith('https://') and (ROOT/'raw'/c['sha256']).exists() for c in chunks)
tests=[
    ('SIP deducted but order missing on dashboard','grow','deduct'),
    ('exit window for Parag Parikh Flexi Cap Fund October 2025','notice','October'),
    ('fake trading app scams','scam','app'),
    ('What is an NBFC?','rbi','non-banking'),
    ('why is my Coin mutual fund under discrepancy?','coin','reconcil')
]
for question,source,word in tests:
    hits=search(question)
    assert any(h['source']==source and word.lower() in h['text'].lower() for h in hits[:3]),question
    print(question,hits[0]['source'],hits[0]['locator'])
print('Checks passed:',len(chunks),'passages')
