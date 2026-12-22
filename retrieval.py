"""Local MiniLM semantic retrieval plus FTS5. No API credentials."""
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / ".deps"))
import hashlib
import json
import re
import sqlite3
import urllib.request
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

FILES = {
    "tokenizer.json":"be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037",
    "onnx/model_quint8_avx2.onnx":"b941bf19f1f1283680f449fa6a7336bb5600bdcd5f84d10ddc5cd72218a0fd21"
}
MODEL_URL = "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/main/"
class Encoder:
    def __init__(self):
        paths = []
        for name, digest in FILES.items():
            file = ROOT / "models" / Path(name).name
            file.parent.mkdir(exist_ok=True)
            if not file.exists():
                urllib.request.urlretrieve(MODEL_URL + name, file)
            if hashlib.sha256(file.read_bytes()).hexdigest() != digest:
                raise ValueError("Unexpected model file " + name)
            paths.append(str(file))
        self.tokenizer = Tokenizer.from_file(paths[0])
        self.tokenizer.enable_truncation(max_length=256)
        self.tokenizer.enable_padding()
        options = ort.SessionOptions()
        options.intra_op_num_threads = 4
        self.model = ort.InferenceSession(paths[1],options,providers=["CPUExecutionProvider"])

    def encode(self,texts):
        batch = self.tokenizer.encode_batch(texts)
        ids = np.asarray([t.ids for t in batch],dtype=np.int64)
        mask = np.asarray([t.attention_mask for t in batch],dtype=np.int64)
        hidden = self.model.run(None,dict(input_ids=ids,attention_mask=mask,token_type_ids=np.zeros_like(ids)))[0]
        pooled = (hidden * mask[:,:,None].astype('float32')).sum(axis=1)
        return pooled / np.maximum(np.linalg.norm(pooled,axis=1,keepdims=True),1e-9)

def search(question, source=None, limit=5):
    db = sqlite3.connect((ROOT/'investiq.sqlite').as_uri()+'?mode=ro',uri=True)
    db.execute("BEGIN")
    rows = db.execute("SELECT rowid, embedding FROM chunks WHERE (? IS NULL OR source=?)",(source,source)).fetchall()
    if not rows:
        return []
    ids = [r[0] for r in rows]
    vectors = np.frombuffer(b''.join(r[1] for r in rows),dtype='float32').reshape(-1,384)
    similarity = vectors @ Encoder().encode([question])[0]
    dense = [ids[i] for i in np.argsort(-similarity)[:40]]
    words = re.findall(r'\w+',question)[:30]
    match = ' OR '.join('"'+x+'"' for x in words)
    lexical = db.execute("""SELECT rowid FROM passages WHERE passages MATCH ?
        AND (? IS NULL OR source=?) ORDER BY rank LIMIT 40""",(match,source,source)).fetchall() if match else []
    scores = {}
    for ranking in [dense,[r[0] for r in lexical]]:
        for rank, key in enumerate(ranking):
            scores[key] = scores.get(key,0) + 1/(60+rank)
    db.row_factory = sqlite3.Row
    hits = [dict(db.execute("""SELECT c.id,c.source,c.title,c.locator,c.text,s.url,s.fetched,s.sha256
            FROM chunks c JOIN sources s ON c.source=s.source WHERE c.rowid=?""",(i,)).fetchone())
            for i in sorted(scores,key=scores.get,reverse=True)[:limit]]
    db.close()
    return hits

if __name__ == "__main__":
    import argparse
    cli = argparse.ArgumentParser()
    cli.add_argument("question")
    cli.add_argument("--source")
    cli.add_argument("--limit",type=int,default=3)
    args = cli.parse_args()
    print(json.dumps(search(args.question,args.source,args.limit),indent=2))
