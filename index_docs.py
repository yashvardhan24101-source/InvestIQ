import hashlib
import re
import unicodedata
from lxml import html
import pypdfium2 as pdf
from retrieval import Encoder

SELECTORS = {
    "angel":"//main/article//p[contains(@class,'Paragraph') or contains(parent::div/@class,'OutlineElement')]",
    "rbirates":"//table[./tr[contains(.,'Policy Repo Rate')]]/tr",
    "grow":"//p",
    "coin":'//*[@id="article-body"]',
    "sebi":"//p",
    "sebiscores":"//p",
    "amfi":"//main//ol[not(ancestor::ol)]/li",
    "rbi":"//td[count(p)>20]/p"
}
TITLES = {"rbirates":"RBI policy rates at retrieval time",
          "sebirules":"SEBI Mutual Funds Master Circular, 20 March 2026",
          "annual":"PPFAS abridged scheme annual report FY 2025-26",
          "notice":"Parag Parikh Flexi Cap Fund change of fundamental attributes, 24 September 2025",
          "scam":"SEBI fake trading app scams","rbi":"RBI NBFC questions and answers",
          "amfi":"AMFI BER and TER expense ratio definitions"}

def clean(value):
    return ' '.join(unicodedata.normalize('NFKC',value).replace('\u200b','').replace('\xad','').split())

def sections(key,raw):
    if key in SELECTORS:
        tree = html.fromstring(raw.decode('utf8','replace'))
        title = TITLES.get(key,clean(tree.xpath("string(//title)")))
        paras = tree.xpath(SELECTORS[key])
        group = []
        for i,p in enumerate(paras,1):
            part = clean(p.text_content())
            if not part:
                continue
            if group and (len(' '.join(group))>550 or (key=='rbi' and re.match(r'^\d+[.)]',part))):
                yield title, f"paragraphs {first}-{i-1}",' '.join(group)
                group = []
            if not group:
                first = i
            group.append(part)
        if group:
            yield title,f"paragraphs {first}-{len(paras)}",' '.join(group)
    else:
        title = TITLES.get(key,key.replace('_',' ').replace('-',' '))
        with pdf.PdfDocument(raw) as doc:
            for number in range(len(doc)):
                page = doc[number]
                textpage = page.get_textpage()
                text = textpage.get_text_bounded()
                textpage.close()
                page.close()
                lines = [clean(x) for x in text.splitlines()]
                yield title,f"page {number+1}",' '.join(x for x in lines if x and not x.isdigit())

def chunks(key,raw,encoder):
    seen = set()
    for title,locator,text in sections(key,raw):
        if len(text)<35 or text in seen or not re.search('[A-Za-z]{3}',text):
            continue
        seen.add(text)
        tokens = encoder.tokenizer.encode(text,add_special_tokens=False)
        parts = [tokens]+tokens.overflowing
        for n,part in enumerate(parts,1):
            start,end = part.offsets[0][0],part.offsets[-1][1]
            body = text[start:end].strip()
            if not body:
                raise ValueError("Empty passage")
            location = f"{locator}, part {n}"
            uid = hashlib.sha256(f"{key}|{location}|{body}".encode()).hexdigest()
            yield uid,key,title,location,body

def index_documents(db,key,raw,encoder):
    tokenizer = encoder.tokenizer
    tokenizer.no_padding()
    tokenizer.enable_truncation(max_length=210,stride=32)
    records = list(chunks(key,raw,encoder))
    tokenizer.enable_truncation(max_length=256)
    tokenizer.enable_padding()
    if not records:
        raise ValueError("No usable text")
    db.execute("DELETE FROM chunks WHERE source=?",(key,))
    for start in range(0,len(records),24):
        group = records[start:start+24]
        vectors = encoder.encode([r[2]+' '+r[4] for r in group])
        db.executemany("INSERT INTO chunks VALUES (?,?,?,?,?,?)",
                       [(*r,v.tobytes()) for r,v in zip(group,vectors)])
    return len(records)
