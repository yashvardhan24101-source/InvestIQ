"""Dated portfolio reconstruction and practice replay. No trade execution."""
from collections import defaultdict
from datetime import date
from fastapi import HTTPException
from pydantic import BaseModel,Field
from analysis_tools import Portfolio,xray

class Flow(BaseModel):
    day:date
    code:str=Field(pattern=r'^\d{4,10}$')
    amount:float=Field(allow_inf_nan=False,ge=-1e10,le=1e10)

class Replay(BaseModel):
    start:date
    end:date
    flows:list[Flow]=Field(min_length=1,max_length=500)
    shock:float=Field(ge=0,le=100,default=25)
    practice:bool=False

def replay(db,request):
    first,last=request.start.isoformat(),request.end.isoformat()
    if first>=last or last>date.today().isoformat():
        raise HTTPException(422,'Choose two past dates in chronological order.')
    codes=set(f.code for f in request.flows)
    if len(codes)>20:
        raise HTTPException(422,'Select up to 20 funds.')
    history={}
    for code in codes:
        prices=db.execute("""SELECT day,nav_inr,name FROM nav WHERE code=? AND day<=?
            AND plan='Direct Plan' AND option LIKE 'Growth%' ORDER BY day""",(code,last)).fetchall()
        if not prices:
            raise HTTPException(422,'No price history for that fund and period.')
        history[code]={r['day']:r['nav_inr'] for r in prices}
    names={code:db.execute('SELECT name FROM nav WHERE code=? ORDER BY day DESC LIMIT 1',(code,)).fetchone()[0] for code in codes}
    common=sorted(set.intersection(*(set(h) for h in history.values())))
    dates=[d for d in common if first<=d<=last]
    if len(dates)<2 or dates[0]>first and (date.fromisoformat(dates[0])-request.start).days>7 or (request.end-date.fromisoformat(dates[-1])).days>7:
        raise HTTPException(422,'Choose dates with common published NAVs. Shorten the period or remove newer funds.')
    units=defaultdict(float)
    events=defaultdict(list)
    cash=100000 if request.practice else 0
    for f in request.flows:
        day=f.day.isoformat()
        if day>last or not f.amount:
            raise HTTPException(422,'Enter nonzero transactions by the selected end date.')
        if day<first:
            raise HTTPException(422,'Enter the starting value on the first date and transactions within the period.')
        actual=next((d for d in dates if d>=day),None)
        if not actual:
            raise HTTPException(422,'No common NAV after a transaction. Choose a later end date.')
        events[actual].append(f)
    snapshots=[]
    added=removed=0
    peak=1
    index=1
    previous=0
    worst=0
    for day in dates:
        net=0
        for f in events[day]:
            units[f.code]+=f.amount/history[f.code][day]
            if units[f.code]<-1e-7:
                raise HTTPException(422,'A withdrawal exceeds that holding on '+day)
            if request.practice:
                cash-=f.amount
                if cash<-.001:
                    raise HTTPException(422,'Practice purchases exceed the ₹1 lakh cash balance.')
            elif day!=dates[0]:
                net+=f.amount
                added+=max(f.amount,0)
                removed+=max(-f.amount,0)
        amounts={k:max(0,units[k])*h[day] for k,h in history.items()}
        value=sum(amounts.values())+cash
        if previous>0:
            index*=max(0,(value-net)/previous)
            peak=max(index,peak)
            worst=max(worst,1-index/peak)
        previous=value
        snapshots.append(dict(day=day,total=value,cash=cash,values=amounts))
    def details(s):
        entries=[]
        costs=[]
        for code,value in s['values'].items():
            if value<=0:continue
            fund=names[code]
            holding=db.execute('SELECT scheme,day FROM holdings WHERE fund=? AND day<=? ORDER BY day DESC LIMIT 1',(fund,s['day'])).fetchone()
            if holding:
                entries.append((holding['day'],holding['scheme'],value))
            fee=db.execute("SELECT day,ter_pct FROM expenses WHERE fund=? AND day<=? AND plan='Direct' ORDER BY day DESC LIMIT 1",(fund,s['day'])).fetchone()
            if fee:costs.append(dict(fund=fund,date=fee[0],ter=fee[1]))
        top=[]
        if entries and len({e[0] for e in entries})==1:
            positions=[dict(scheme=k,amount=round(v,2)) for _,k,v in entries if v>=.01]
            if positions:
                report=xray(db,Portfolio(month=entries[0][0],positions=positions))
                top=[(x['name'],x['amount']) for x in report['assets'][:4]]
        return dict(**s,fees=costs,top=top,month=entries[0][0] if top else None)
    benchmark=db.execute("""SELECT code FROM nav WHERE name='Axis Nifty 50 Index Fund' AND plan='Direct Plan'
        AND option LIKE 'Growth%' LIMIT 1""").fetchone()
    reference=None
    if benchmark:
        pair=[db.execute("SELECT nav_inr FROM nav WHERE code=? AND day=?",(benchmark[0],d)).fetchone() for d in [dates[0],dates[-1]]]
        if all(pair): reference=(pair[1][0]/pair[0][0]-1)*100
    return dict(start=details(snapshots[0]),end=details(snapshots[-1]),added=added,removed=removed,
                residual=previous-snapshots[0]['total']-added+removed,names=names,
                shock=previous-sum(snapshots[-1]['values'].values())*request.shock/100,
                maxDrawdown=100*worst,benchmark=reference,performance=100*(index-1),
                series=[(r['day'],round(r['total'],2)) for r in snapshots])
