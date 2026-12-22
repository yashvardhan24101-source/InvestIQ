"""Stateless dialogue. Each tab sends the active topic and optional document context."""
import re
from pydantic import BaseModel, Field
from analysis_tools import Portfolio, redact, xray, analyze
import os
from functools import lru_cache
from decimal import Decimal

class State(BaseModel):
    topic:str=Field(default="",max_length=400)
    monthly:float|None=None
    years:int|None=None
    rate:float|None=None
    step:float=0
    previous:float|None=None
    focus:str=Field(default='',max_length=360)

class Turn(BaseModel):
    question:str=Field(min_length=2,max_length=360)
    state:State=Field(default_factory=State)
    portfolio:Portfolio|None=None
    pages:list[str]=Field(default_factory=list,max_length=30)

def reply(text,state,label,hits=None,follow=None):
    return dict(text=text,state=state,label=label,hits=hits or [],follow=follow or [])

def projection(question,state,calculate):
    q=question.lower().replace(',','')
    if state.topic!='projection':
        state=State(topic='projection')
    amount=re.search(r'(?:₹|rs\.?|inr|sip of|invest)\s*(\d+(?:\.\d+)?)\s*(k|lakh)?\b',q)
    if not amount:
        amount=re.search(r'(\d+(?:\.\d+)?)\s*(k|lakh)?\s*(?:monthly|a month|per month|/month|sip|$)',q)
    if amount:
        state.monthly=float(amount[1])*{'k':1000,'lakh':100000,None:1}[amount[2]]
    years=re.search(r'(\d+)\s*(?:years?|yrs?)',q)
    if years:
        state.years=int(years[1])
    for rate in re.finditer(r'(-?\d+(?:\.\d+)?)\s*%',q):
        around=q[max(rate.start()-12,0):rate.end()+10]
        if re.search(r'step.?up|increase',around):
            state.step=float(rate[1])
        else:
            state.rate=float(rate[1])
    for field,prompt in [('monthly','How many rupees will you invest each month?'),('years','For how many years?'),('rate','What annual return should I assume? Enter a percentage, such as 8%.')]:
        if getattr(state,field) is None:
            return reply(prompt,state,'SIP projection')
    params=dict(monthly=state.monthly,years=state.years,annual=state.rate,step=state.step)
    try:
        end=calculate(params)
    except ValueError:
        return reply('Use a positive monthly amount up to ₹10 million, 1–50 years, −50% to 50% return and a 0–25% annual step-up.',state,'Check assumptions')
    result=(f"₹{state.monthly:,.2f} per month for {state.years} years at {state.rate:g}% annual return "
            f"and a {state.step:g}% yearly contribution increase projects to ₹{end['total']:,.2f}. "
            f"Contributions total ₹{end['deposits']:,.2f}. The modeled change is ₹{end['gain']:,.2f}.")
    if state.previous is not None:
        diff=end['total']-state.previous
        result+=f" That is ₹{abs(diff):,.2f} {'more' if diff>=0 else 'less'} than the previous scenario."
    state.previous=end['total']
    return reply(result+' Month-end deposits, before taxes and inflation. Returns can vary.',state,
                 'Calculated locally',follow=['What if I invest ₹8,000 instead?','What about 15 years?','Use 7% instead'])

def portfolio_answer(db,turn,q):
    report=xray(db,turn.portfolio)
    state=State(topic='portfolio')
    items=report['assets']
    top=items[0]
    source=dict(title='PPFAS holdings',url=report['url'],locator=report['day'],
                text='Values are estimates from your amounts and disclosed weights. Security matches use ISIN.')
    if 'overlap' in q or 'shared' in q:
        texts=[f"{p['a']} and {p['b']} share {p['shared']} securities, with {p['pct']:.2f}% weighted overlap." for p in report['pairs']]
        answer=' '.join(texts[:5]) if texts else 'Add a second fund to measure overlap.'
        answer+=' Overlap sums the smaller weight of each matching security.'
    elif re.search('sector|industr|rating',q):
        answer='Top reported industries or ratings by portfolio weight: '+', '.join(f"{name} ({amount/report['total']:.2%})" for name,amount in report['groups'][:4])+'.'
    else:
        query_terms=set(re.findall(r'[a-z]{3,}',q))-set('the and fund what who that which for bank how portfolio amount much'.split())
        matches=[a for a in items if query_terms.intersection(re.findall(r'[a-z]{3,}',a['name'].lower()))]
        if matches:
            top=matches[0]
        answer=(f"{'Matched holding' if matches else 'Largest reported security'}: {top['name']} at "
                f"{top['amount']/report['total']:.2%} (about ₹{top['amount']:,.2f}). "
                +'Contributions: '+', '.join(f"{key} ₹{v:,.2f}" for key,v in top['parts'].items())+'.')
    return reply(answer+f" Identified holdings cover {report['coverage']:.2%} as of {report['day']}.",
                 state,'Portfolio X-Ray',[source],['Show overlap','Top industries','Largest holding'])

@lru_cache(maxsize=1)
def document_encoder():
    from retrieval import Encoder
    return Encoder()

def passages(q,pages):
    """Rerank short candidate passages in memory, without indexing a user's files on disk."""
    terms=set(re.findall(r'[a-z0-9]{3,}',q))-set('the this what from document show file please are does for tell about how'.split())
    if re.search('deadline|expire|window',q):
        terms.update(['exit','effective','period','deadline'])
    if re.search(r'fee|expense|\b[bt]er\b',q):
        terms.update(['ter','ber','expense','fee'])
    candidates=[]
    for n,raw in enumerate(pages,1):
        pieces=re.split(r'(?<=[.!?])\s+|\n+',redact(raw))
        for i,piece in enumerate(pieces):
            for offset in range(0,len(piece),500):
                line=piece[offset:offset+600].strip()
                score=len(terms.intersection(re.findall(r'[a-z0-9]+',line.lower())))
                if score:
                    if len(line)<90:
                        line=' '.join(pieces[max(0,i-1):i+2])[:650]
                    candidates.append((score,n,line))
    best=sorted(set(candidates),reverse=True)[:24]
    if not best:
        return []
    if os.getenv('INVESTIQ_PREVIEW')=='1':
        return [dict(title='Your document',locator=f'Page {n}',text=line) for _,n,line in best[:3]]
    encoder=document_encoder()
    vectors=encoder.encode([q]+[r[2] for r in best])
    similarities=vectors[1:] @ vectors[0]
    order=sorted(range(len(best)),key=lambda i:similarities[i]+0.08*best[i][0],reverse=True)
    return [dict(title='Your document',locator=f'Page {best[i][1]}',text=best[i][2]) for i in order[:3]]

def document_fees(pages):
    found=[(p,r) for p in pages for r in p['rates']]
    if not found:
        return 'No labeled fee percentage found. Check the extracted text for BER or TER.'
    summary=[]
    for p,r in found[:8]:
        status=''
        if 'reference' in r:
            status=' matches the disclosure' if float(r['value'])==r['reference'] else f" differs from the disclosed {r['reference']}%"
        summary.append(f"Page {p['page']} · {r['basis']} {r['value']}%{status}.")
    if {r['basis'] for _,r in found}>={'BER','TER'}:
        summary.append('BER is the base cost. TER also includes other reported expenses. Their difference alone cannot establish a fee increase.')
    elif len(found)==2:
        (a,x),(b,y)=found
        if x['basis']==y['basis']!='Unspecified' and all(len(a[k])==1 and a[k]==b[k] for k in ['funds','plans','dates']):
            gap=abs(Decimal(x['value'])-Decimal(y['value']))
            summary.append(f'The two reported values differ by {gap} percentage points for the same date and plan.')
        else:
            summary.append('Compare the fund, plan, date and measure before interpreting the gap.')
    return ' '.join(summary)

def converse(db,turn,calculate,retrieve,rank):
    q=turn.question.strip().lower()
    state=turn.state
    projecting=re.search(r'project|simulate|future value|how much.*invest|sip.*(?:₹|years|monthly|\d)|invest.*(?:₹|\d)',q)
    if projecting or (state.topic=='projection' and re.search(r'\d|years|instead|previous',q)):
        return projection(q,state,calculate)
    if turn.portfolio and (state.topic=='portfolio' or re.search('portfolio|overlap|exposure|holdings?|industr|sectors?',q)) and not q.startswith(('what is a ','define ')):
        return portfolio_answer(db,turn,q)
    if turn.pages and (state.topic=='document' or re.search('document|file|notice|screenshot|deadline|my pdf|my fee',q)):
        pages=analyze(db,turn.pages)
        if state.focus and re.search(r'^(why|how so|what about|explain (it|that)|are they)',q):
            q=(state.focus+' '+q)[:360]
        hits=passages(q,turn.pages)
        label='Document evidence'
        if re.search(r'fee|expense|\b[bt]er\b',q):
            text=document_fees(pages)
            for p in pages:
                for r in p['rates']:
                    if r.get('url') and not any(h.get('url')==r['url'] for h in hits):
                        hits.append(dict(title='PPFAS expense disclosure',locator=p['dates'][0],url=r['url'],
                                         text='Compare the plan and expense columns in this workbook.'))
        elif hits:
            text,idx,used=rank(q,hits)
            hits.insert(0,hits.pop(idx))
            if used:
                label='Local AI · document excerpt'
        else:
            text='I could not find that detail. Try the wording on the page or check the extracted text.'
        return reply(text,State(topic='document',focus=q),label,hits,['Show fee details','Find the exit deadline'])
    followup=bool(re.search(r'^(and |why\b|what about|how about|explain (it|that)|tell me more|when |does it|what if|can i|how long)',q))
    topic=state.topic if followup and state.topic not in ('portfolio','projection','document') else ''
    query=(topic+' '+turn.question).strip()[:360]
    if len(query)<3:
        return reply('Please give a fund name or financial question.',state,'More detail needed')
    result=retrieve(query)
    return dict(**result,state=State(topic=topic or turn.question),
                follow=['What if I invest ₹5,000 monthly for 10 years at 8%?'])
