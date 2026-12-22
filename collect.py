"""Discover dated files and cache downloads by content hash."""
import concurrent.futures
import datetime as dt
import hashlib
import json
import re
import time
import urllib.request
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from lxml import html

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "raw"
RAW.mkdir(exist_ok=True)
CAT = ROOT / "downloads.json"
TODAY = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).date()
SOURCES = json.loads((ROOT / "sources.json").read_text())
HISTORY = "https://portal.amfiindia.com/DownloadNAVHistoryReport_Po.aspx?"

def calendar(start, end):
    while start <= end:
        yield start
        start += dt.timedelta(days=1)

def history():
    for fund in [64, 53, 27]:
        start = dt.date(2025,12,1)
        while start <= TODAY:
            end = min(start + dt.timedelta(days=79), TODAY)
            yield f"history_{fund}_{start}", HISTORY + f"mf={fund}&frmdt={start:%d-%b-%Y}&todt={end:%d-%b-%Y}"
            start = end + dt.timedelta(days=1)

def fetch(item):
    key, url = item
    for attempt in range(2):
        try:
            request = urllib.request.Request(url, headers={"User-Agent":"InvestIQ/0.1 (research)"})
            with urllib.request.urlopen(request, timeout=35) as response:
                data = response.read(65_000_001)
            if not 100 < len(data) <= 65_000_000:
                raise ValueError("empty or oversized download")
            digest = hashlib.sha256(data).hexdigest()
            file = RAW / digest
            if not file.exists():
                tmp = RAW / (digest + "." + key + ".part")
                tmp.write_bytes(data)
                tmp.replace(file)
            return key, dict(url=url, sha256=digest, fetched=dt.datetime.now(dt.timezone.utc).isoformat())
        except Exception as exc:
            error = str(exc)
            time.sleep(1 + attempt)
    return key, error

def collect(offline=False):
    catalog = json.loads(CAT.read_text()) if CAT.exists() else {}
    errors = {}
    if offline:
        return catalog, errors
    def batch(items):
        with concurrent.futures.ThreadPoolExecutor(3) as pool:
            for key, result in pool.map(fetch, items):
                if isinstance(result, str):
                    errors[key] = result
                else:
                    catalog[key] = result
                temp = CAT.with_suffix(".tmp")
                temp.write_text(json.dumps(catalog, indent=2))
                temp.replace(CAT)
    batch([(k,v) for k,v in SOURCES.items() if k!='allhist' or k not in catalog])
    jobs = {}
    for key, url in history():
        if key not in catalog or catalog[key]['url'] != url:
            jobs[key] = url
    last_seen = []
    for exchange in ["NSE", "BSE"]:
        dates = [dt.date.fromisoformat(k[4:]) for k in catalog if k.startswith(exchange+"_")]
        if dates:
            last_seen.append(max(dates))
    start = min([TODAY - dt.timedelta(days=4)] + last_seen)
    for day in calendar(start, TODAY):
        if day.weekday() >= 5 or (day == TODAY and dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).hour < 19):
            continue
        jobs[f"NSE_{day}"] = f"https://archives.nseindia.com/products/content/sec_bhavdata_full_{day:%d%m%Y}.csv"
        jobs[f"BSE_{day}"] = f"https://www.bseindia.com/download/BhavCopy/Equity/BhavCopy_BSE_CM_0_0_0_{day:%Y%m%d}_F_0000.CSV"
    if "facts" in catalog:
        links = html.fromstring((RAW/catalog["facts"]["sha256"]).read_bytes()).xpath("//a/@href")
        for kind, pattern, limit in [('holdings','portfolio-disclosure/',12),('factsheet','factsheet/',3)]:
            files = list(dict.fromkeys(x for x in links if pattern in x and re.search(r'\.(xlsx?|pdf)\b', x, re.I)))
            for x in files[:limit]:
                url = urljoin(SOURCES["facts"], x)
                if urlsplit(url).hostname == 'amc.ppfas.com' and url.startswith("https://"):
                    jobs[kind + '_' + Path(urlsplit(url).path).stem] = url
    if "fees" in catalog:
        page = (RAW/catalog["fees"]["sha256"]).read_text(encoding='utf8',errors='replace')
        for url in re.findall(r'"fileUrl"\s*:\s*"(https://amc\.ppfas\.media/documents/ter/[^"]+\.xls[x]?)"',page):
            jobs['expense_' + Path(url).stem] = url
    batch([(k,v) for k,v in jobs.items() if k not in catalog or catalog[k]['url'] != v or k.startswith('expense_')])
    for index, prefix in [('fees','expense_'), ('facts','holdings_'), ('facts','factsheet_')]:
        if not any(k.startswith(prefix) for k in jobs):
            errors[prefix] = f"No links discovered in {index}"
    return catalog, errors

if __name__ == "__main__":
    results, failures = collect()
    print(len(results), failures)
