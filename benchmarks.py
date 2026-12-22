"""Frozen research sets. Keep answer keys out of the production index."""
import csv
import hashlib
import json
from pathlib import Path
import urllib.request
import zipfile

BASE = Path(__file__).resolve().parent / "evaluation"
BASE.mkdir(exist_ok=True)
URLS = {
    "finqa": "https://raw.githubusercontent.com/czyssrs/FinQA/main/dataset/dev.json",
    "tatqa": "https://raw.githubusercontent.com/NExTplusplus/TAT-QA/master/dataset_raw/tatqa_dataset_dev.json",
    "financebench": "https://raw.githubusercontent.com/patronus-ai/financebench/main/data/financebench_open_source.jsonl",
    "sent": "https://huggingface.co/datasets/takala/financial_phrasebank/resolve/main/data/FinancialPhraseBank-v1.0.zip",
    "fgsample": "https://raw.githubusercontent.com/AI4Finance-Foundation/FinGPT/master/fingpt/FinGPT_Others/FinGPT_Robo_Advisor/chatgpt-robo-advisor-v2/data/dataset.csv",
    "conv": "https://raw.githubusercontent.com/czyssrs/ConvFinQA/main/data.zip"
}

def transform(name,file):
    if name=='finqa':
        for row in json.loads(file.read_text(encoding='utf8')):
            qa=row['qa']
            yield dict(id=row['id'],question=qa['question'],answer=qa['answer'],
                       numeric=qa['exe_ans'],evidence=qa['gold_inds'],table=row['table'])
    elif name=='tatqa':
        for item in json.loads(file.read_text(encoding='utf8')):
            for q in item['questions']:
                yield dict(id=q['uid'],question=q['question'],answer=q['answer'],scale=q['scale'],
                           table=item['table'],paragraphs=item['paragraphs'])
    elif name=='financebench':
        for line in file.read_text(encoding='utf8').splitlines():
            r=json.loads(line)
            yield dict(id=r['financebench_id'],question=r['question'],answer=r['answer'],
                       evidence=r['evidence'],document=r['doc_name'])
    elif name=='sent':
        with zipfile.ZipFile(file) as z:
            root='FinancialPhraseBank-v1.0/'
            (BASE/'PhraseBank-license.txt').write_bytes(z.read(root+'License.txt'))
            text=z.read(root+'Sentences_AllAgree.txt').decode('latin1')
            for i,line in enumerate(text.splitlines()):
                if line.strip():
                    sentence,label=line.rsplit('@',1)
                    yield dict(id=i,text=sentence.strip(),sentiment=label.strip())
    elif name=='fgsample':
        with file.open(encoding='utf8') as f:
            for r in csv.DictReader(f):
                yield dict(symbol=r['tic'],date=r['time'],close=float(r['close']),volume=int(float(r['volume'])))
    elif name=='conv':
        with zipfile.ZipFile(file) as z:
            for r in json.loads(z.read('data/dev.json')):
                a=r['annotation']
                yield dict(id=r['id'],questions=a['dialogue_break'],answers=a['exe_ans_list'],
                           table=r['table'],context=r['pre_text']+r['post_text'])

if __name__=='__main__':
    manifest={}
    for key,url in URLS.items():
        path=BASE/'raw'/key
        path.parent.mkdir(exist_ok=True)
        if not path.exists():
            urllib.request.urlretrieve(url,path)
        rows=list(transform(key,path))
        output=BASE/(key+'.jsonl')
        with output.open('w',encoding='utf8') as stream:
            for record in rows:
                stream.write(json.dumps(record,ensure_ascii=False)+'\n')
        manifest[key]=dict(url=url,sha256=hashlib.sha256(path.read_bytes()).hexdigest(),rows=len(rows))
        print(key,len(rows))
    (BASE/'manifest.json').write_text(json.dumps(manifest,indent=2))
