let simSeed=''
const num=(label,key,val,min=0,max=1e9,step='any')=>input(label,key,val,'number','required min="'+min+'" max="'+max+'" step="'+step+'"')
const line=(k,v)=>'<div class="row entry"><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>'
function liveForm(title,hint,html,compute){
 page.innerHTML='<section class="card">'+heading(title,hint)+'<form class="two" id="parameters">'+html+'</form></section><section class="card" id="numbers"></section>'
 const form=$('parameters')
 form.onsubmit=e=>e.preventDefault()
 form.oninput=()=>{
  for(const slider of form.querySelectorAll('input[type=range]'))slider.parentNode.firstChild.textContent='Monthly SIP '+slider.name+' · '+rupees(slider.value,0)
  const v=fields(form)
  Object.keys(v).forEach(k=>{if(!isNaN(v[k]))v[k]=Number(v[k])})
  $('numbers').innerHTML=form.checkValidity()?compute(v):'<p>Check the bounds of the highlighted inputs.</p>'
 }
 form.oninput()
}
function simulate(){
 const amounts=[...simSeed.matchAll(/(?:₹|rs\.?|inr)?\s*(\d[\d,]{2,})/ig)].map(m=>Number(m[1].replaceAll(',','')))
 liveForm('Compare monthly investments',simSeed||'Plan B can start later, skip payments or include a withdrawal.',
 ['A','B'].map((k,i)=>'<div>'+input('Monthly SIP '+k,k,Math.min(50000,amounts[i]||[5000,8000][i]),'range','min="0" max="50000" step="100"')+'</div>').join('')+
 num('Years','years',10,1,50,1)+num('Annual return (%)','rate',8,-99,50)+num('Annual SIP increase (%)','rise',0,0,30)+num('Inflation (%)','inflation',4,0,30)+num('Delay B (months)','delay',0,0,600,1)+num('Skip next payments in B','miss',Number(simSeed.match(/miss\w*\s+(\d+)/i)?.[1]||(/miss/i.test(simSeed)?1:0)),0,600,1)+num('Withdraw from B (₹)','take',0)+num('End of year','when',5,1,50,1)+num('Future target (₹)','goal',1500000),v=>{
 const months=v.years*12
 if(v.delay+v.miss>months||v.take&&v.when>v.years)return 'Choose events within the plan.'
 function run(b){
  let value=0,paid=0
  for(let t=0;t<months;t++){
   const deposit=b&&t<v.delay+v.miss?0:(b?v.B:v.A)*(1+v.rise/100)**Math.floor((t-(b?v.delay:0))/12)
   value=value*(1+v.rate/100)**(1/12)+deposit
   paid+=deposit
   if(b&&t+1===12*v.when){value-=v.take;if(value<0)return null}
  }
  return {value,paid}
 }
 const a=run(false),b=run(true)
 if(!b)return 'Withdrawal exceeds the available balance.'
 return heading('After '+v.years+' years','Illustration · monthly deposits at month end, constant effective annual return, no taxes or charges.')+[a,b].map((r,i)=>'<h3>Plan '+(i?'B':'A')+' · '+rupees(i?v.B:v.A,0)+'/mo</h3><progress max="'+Math.max(1,v.goal,r.value)+'" value="'+r.value+'"></progress>'+line('Balance',rupees(r.value,0))+line('Deposits',rupees(r.paid,0))+line('In today’s rupees',rupees(r.value/(1+v.inflation/100)**v.years,0))+line('Target gap',rupees(Math.max(0,v.goal-r.value),0))).join('')+line('B minus A',rupees(b.value-a.value,0))+'<div class="choices">'+link('decisions','Compare purchases')+link('journal','Record assumptions')+'</div>'
 })
 simSeed=''
}
function decisions(){
 const modes=['Buy now / delay','EMI / save','Prepay / retain','Rent / buy']
 liveForm('Compare two decisions','Enter your own cash flows for each option, including any fees. Use the same time horizon for both.',select('Options','pair',modes)+num('Comparison period (months)','n',36,1,600,1)+num('Annual return on unused funds (%)','r',6,-90,50)+num('Monthly budget (₹)','budget',20000)+['A','B'].map((k,i)=>'<div>'+num(k+' · upfront payment',k+'u',i?0:30000)+num(k+' · monthly spending',k+'m',0)+num(k+' · final payment or debt',k+'d',i?30000:0)+num(k+' · final asset value',k+'v',0)+'</div>').join(''),v=>{
 const rate=(1+v.r/100)**(1/12)-1
 const costs=['A','B'].map(k=>v[k+'u']*(1+rate)**v.n+v[k+'m']*(rate?((1+rate)**v.n-1)/rate:v.n)+v[k+'d']-v[k+'v'])
 return heading('Cost at the end','Labels change with your choice. Adjust every amount to reflect the actual terms. No inferred loan schedule or asset appreciation.')+v.pair.split(' / ').map((t,i)=>'<h3>'+['A','B'][i]+' · '+t+'</h3>'+line('Net cost',rupees(costs[i]))+line('Monthly budget left',rupees(v.budget-v[i?'Bm':'Am']))).join('')+line('Difference (A − B)',rupees(costs[0]-costs[1]))
 })
}
function costScreen(){
 page.innerHTML='<section class="card">'+heading('Review debits','Enter positive charges, one per line. Use the same description for repeat payments.')+'<form id="costForm"><label>Date, category, description, rupees<textarea rows="6" name="rows" placeholder="2026-10-02,subscription,music,199"></textarea></label><div class="two">'+num('Possible redemption (₹)','amount',0)+num('Applicable exit load (%)','rate',0,0,100)+'</div><button class="primary">Check costs</button></form></section><section class="card" id="costResult" aria-live="polite">'+heading('Charges and patterns','Confirm each item against your statement and applicable fee schedule.')+link('tools','Compare plan expenses')+'</section>'
 $('costForm').oninput=()=>{$('costResult').textContent='Choose Check costs to update the results.'}
 $('costForm').onsubmit=e=>{
  e.preventDefault()
  const {rows,amount,rate}=fields(e.target),groups=new Map(),cats=new Map()
  let sum=0
  for(const row of rows.split('\n').filter(x=>x.trim())){
   const [date,c,t,a,extra]=row.split(',').map(x=>x.trim())
   if(extra!==undefined||!c||!t||!(+a>0&&+a<=1e10)||!/^\d{4}-\d\d-\d\d$/.test(date)||isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date){$('costResult').textContent='Check this row — '+row;return}
   const key=t.toLowerCase()+' · '+rupees(+a)
   groups.set(key,[...(groups.get(key)||[]),date]);cats.set(c,(cats.get(c)||0)+Number(a));sum+=Number(a)
  }
  $('costResult').innerHTML=heading('Cost review','Repeats can be intentional. Check dates before disputing a charge.')+line('Total entered',rupees(sum))+[...cats].map(([k,a])=>line(k,rupees(a))).join('')+[...groups].filter(([,d])=>d.length>1).map(([k,d])=>line((new Set(d).size<d.length?'Possible duplicate · ':'Repeat · ')+k,d.join(', '))).join('')+line('Separate exit load scenario',rupees(amount*rate/100))+'<div class="choices">'+link('tools','Compare plan expenses')+'</div>'
 }
}
function timeScreen(practice){
 const fund=data.funds.find(f=>f.code==='122639')||data.funds[0]
 const last=fund.day,first=new Date(Date.parse(last)-180*86400000).toISOString().slice(0,10)
 const previous=practice&&notebook.practice
 page.innerHTML='<section class="card">'+heading(practice?'Virtual ₹1,00,000':'Reconstruct your portfolio',practice?'Buy and sell with virtual cash at historical NAVs. No trades are sent.':'Enter opening values on the first day, then deposits (+) or redemptions (−).')+
 '<form id="replay"><div class="two">'+input('Start','start',previous?.start||first,'date','required')+input('End','end',previous?.end||last,'date','required')+'</div><div id="flows"></div><button type="button" id="plus">＋ Add transaction</button>'+num('Simulate a fall in invested value (%)','shock',previous?.shock??25,0,100)+'<div class="choices"><button>Replay transactions</button></div></form><p class="sub">Editable example. Transactions use the next shared published NAV. Opening totals include all first-day trades. Excludes taxes, loads and cash interest.</p></section><section class="card" id="replayed" aria-live="polite"></section>'
 const form=$('replay'),out=$('replayed')
 function add(f={}){
  const row=document.createElement('fieldset')
  row.innerHTML=select('Direct growth plan','code',data.funds.map(x=>[String(x.code),x.name]),f.code||String(fund.code))+'<div class="two">'+input('Transaction date','day',f.day||form.elements.start.value,'date','required')+num('Amount (₹)','amount',f.amount??5000,-1e10,1e10)+'</div><button type="button">Remove</button>'
  row.querySelector('button').onclick=()=>row.remove()
  $('flows').append(row)
 }
 ;(previous?.flows||[{amount:practice?60000:10000}]).forEach(add)
 $('plus').onclick=()=>add()
 form.oninput=()=>out.textContent='Replay to refresh the results.'
 let seq=0
 form.addEventListener('input',()=>seq++)
 form.addEventListener('click',e=>{if(e.target.type==='button')form.dispatchEvent(new Event('input'))})
 form.onsubmit=async e=>{
  e.preventDefault()
  const run=++seq,{start,end,shock}=fields(form)
  const flows=[...form.querySelectorAll('fieldset')].map(row=>Object.fromEntries([...row.querySelectorAll('input,select')].map(x=>[x.name,x.value])))
  if(!flows.length||flows.length>500){
   out.textContent='Add between 1 and 500 transactions before replaying.'
   $('plus').focus()
   return
  }
  const payload={start,end,shock,flows,practice}
  out.textContent='Looking up NAVs…'
  try{
   const r=await api('replay',payload)
   if(run!==seq)return
   const values=r.series.map(x=>x[1]),min=Math.min(...values),span=Math.max(...values)-min||1
   const snapshot=s=>'<h3>'+day(s.day)+'</h3>'+Object.entries(s.values).map(([k,v])=>line(r.names[k],rupees(v))).join('')+(practice?line('Uninvested',rupees(s.cash)):'')+(s.top.length?'<p class="sub">Largest disclosed exposures · covered funds only · '+day(s.month)+'</p>'+s.top.map(([k,v])=>line(k,rupees(v))).join(''):'<p class="sub">Holdings breakdown unavailable.</p>')+s.fees.map(f=>line(f.fund+' TER · '+day(f.date),f.ter+'%')).join('')
   out.innerHTML=heading('Balance over time',day(r.start.day)+' – '+day(r.end.day))+'<svg class="trend" viewBox="0 0 300 85"><polyline fill="none" stroke="currentColor" stroke-width="2" points="'+values.map((v,i)=>300*i/(values.length-1)+','+(80-75*(v-min)/span)).join(' ')+'"/></svg>'+
   line('Opening',rupees(r.start.total))+line('Added',rupees(r.added))+line('Withdrawn',rupees(r.removed))+line('NAV movement',rupees(r.residual))+line('Closing',rupees(r.end.total))+line('Time-weighted return',r.performance.toFixed(2)+'%')+line('Largest drawdown',r.maxDrawdown.toFixed(2)+'%')+(r.benchmark!=null?line('Axis Nifty 50 Index Fund',r.benchmark.toFixed(2)+'%'):'')+line('After simulated '+shock+'% fall',rupees(r.shock))+snapshot(r.start)+snapshot(r.end)+'<div class="choices">'+(practice?'<button id="savePractice">Save practice portfolio</button>':'')+link('journal','Write a review')+link('learn','Understand volatility')+'</div>'+guest()
   if(practice)out.querySelector('#savePractice').onclick=async e=>{const b=e.target;if(await persist(s=>s.practice=payload))b.textContent='Saved'}
  }catch(err){if(run===seq)out.textContent=err.message}
 }
 form.requestSubmit()
}
