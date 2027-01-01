const $=id=>document.getElementById(id)
const page=$('page'), modal=$('modal'), body=$('dialogBody')
const icons={
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 trade:'M5 5v3m0 9v4M3 8h4v9H3zM12 2v3m0 8v4M10 5h4v8h-4zM19 7v4m0 8v3m-2-11h4v8h-4z',
 pie:'M10 3a9 9 0 109 11h-9zM14 2v8h8a9 9 0 00-8-8z',
 file:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h4',
 calc:'M5 2h14v20H5zM8 6h8M9 11h.1m5.9 0h.1M9 15h.1m5.9 0h.1M9 19h.1m5.9 0h.1',
 menu:'M3 5h18M3 12h18M3 19h18',
 home:'M3 11l9-8 9 8v10h-6v-7H9v7H3Z',
 wallet:'M3 6h17v14H3Z M3 6l13-3 1 3m3 5h-5v5h5m-4-2h.5',
 compass:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4 6-2 6-6 2 2-6Z',
 search:'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
 data:'M4 5C4 1 20 1 20 5S4 9 4 5V19C4 23 20 23 20 19V5 M4 12C4 16 20 16 20 12',
 star:'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1Z',
 close:'M5 5l14 14M19 5L5 19', down:'M5 9l7 7 7-7',
 arrow:'M5 19L19 5M6 5h13v13', send:'M12 20V4M5 11l7-7 7 7',
 calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M8 3v4M16 3v4M3 10h18',
 spark:'M10 4Q11 13 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4Z M19 1v7M15.5 4.5h7'
}
const icon=name=>'<svg aria-hidden="true" class="'+name+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[name]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(x=>x.innerHTML=icon(x.dataset.icon))
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const rupees=(n,digits=2)=>'₹'+Number(n).toLocaleString('en-IN',{minimumFractionDigits:digits,maximumFractionDigits:digits})
const day=x=>new Date(x+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})
const pct=n=>'<span class="pct '+(n<0?'red':'')+'">'+(n<0?'↘ ':n>0?'↗ ':'– ')+Math.abs(n).toFixed(2)+'%</span>'
const prompts=['Why is my Groww SIP missing after debit?','What is a mutual fund expense ratio?','How do I spot a fake trading app?']
let data, chart=[],code='122639',period=6,losers=false,view,version=0
let accountReady
let disclosureRequest

function loadDisclosures(){
 if(disclosures)return Promise.resolve(disclosures)
 if(!disclosureRequest)disclosureRequest=api('disclosures').then(result=>{
  disclosures=result
  return result
 }).finally(()=>{disclosureRequest=undefined})
 return disclosureRequest
}
let watch=JSON.parse(localStorage.getItem('iq-watch')||'[]')
async function api(url,input){
 const response=await fetch('/api/'+url,input?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}:{})
 if(!response.ok){
  const error=await response.json().catch(()=>({}))
  throw Error(typeof error.detail==='string'?error.detail:response.status===422?'Check the input values and try again.':'Data unavailable. Please retry.')
 }
 return response.json()
}
function show(title,html){
 $('modalTitle').textContent=title
 body.innerHTML=html
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
modal.onclick=e=>{if(e.target===modal && (e.clientX<modal.offsetLeft||e.clientX>modal.offsetLeft+modal.offsetWidth))modal.close()}

function star(c){
 const saved=watch.includes(c)
 return '<button class="iconbtn '+(saved?'active':'')+'" title="'+(saved?'Remove from':'Add to')+' watchlist" aria-pressed="'+saved+'" onclick="toggle(\''+c+'\')">'+icon('star')+'</button>'
}
async function toggle(c){
 if(profile){
  const existing=profile.watches.find(item=>item.code===c)
  if(existing&&(existing.threshold||existing.fees)&&!confirm('Remove this fund and stop its alerts?'))return
  try{await accountRequest('/watch',{code:c,remove:!!existing});await loadAccount()}
  catch(err){return alert(err.message)}
 }else{
  watch=watch.includes(c)?watch.filter(x=>x!==c):[...watch,c]
  localStorage.setItem('iq-watch',JSON.stringify(watch))
 }
 if($('save'))$('save').innerHTML=star(code)
 if($('watch'))$('watch').innerHTML=watchCard()
 if($('watchCount'))$('watchCount').firstChild.textContent=watch.length+' '
 if($('filter'))list()
}
function badge(name){
 const word=name.split(' ')[0]
 return '<span class="badge '+esc(word.toLowerCase())+'">'+esc(word==='Parag'?'PP':word.slice(0,2).toUpperCase())+'</span>'
}
function fundRows(items){
 return items.map(f=>`<div class="row entry"><button class="company" onclick="openFund('${f.code}')">${badge(f.name)}<span>${esc(f.name)}<small>Direct · Growth · ${day(f.day)}</small></span></button><div class="row"><strong>${rupees(f.nav_inr)}</strong>${star(f.code)}</div></div>`).join('')
}
function watchCard(){
 const saved=data.funds.filter(f=>watch.includes(f.code))
 const starters=['122639','130773','144394'].map(code=>data.funds.find(f=>f.code===code)).filter(Boolean)
 return '<div class="row sectiontitle"><h2>Watchlist</h2><a href="#'+(saved.length?'saved':'funds')+'">'+(saved.length?'View all':'Add funds')+' →</a></div>'+
 (saved.length?fundRows(saved.slice(0,4)):'<p class="sub">Star a fund to track its latest NAV here.</p>'+fundRows(starters))
}
function openFund(c){
 code=c
 if(view==='money')render()
 else location.hash='money'
}
function list(){
 const term=$('filter').value.trim().toLowerCase()
 const matches=data.funds.filter(f=>(view!=='saved'||watch.includes(f.code))&&(f.name.toLowerCase().includes(term)||f.code.includes(term)))
 $('fundCount').textContent=matches.length+' '+(matches.length===1?'fund':'funds')
 if($('fundSort').value==='name')matches.sort((a,b)=>a.name.localeCompare(b.name))
 if($('fundSort').value==='recent')matches.sort((a,b)=>b.day.localeCompare(a.day))
 if($('fundSort').value==='nav')matches.sort((a,b)=>b.nav_inr-a.nav_inr)
 $('funds').innerHTML=fundRows(matches)||(view==='saved'&&!watch.length?emptyPanel('star','Your watchlist is empty','Star a fund to follow its latest NAV here.',link('funds','Browse funds')):'<p class="empty">No matching funds. Try a shorter name or an AMFI code.</p>')
}
function movers(){
 const items=losers?[...data.stocks].reverse():data.stocks
 $('movers').innerHTML=`<div class="row sectiontitle"><h2>Nifty 50 movers</h2><div class="seg">${['Gainers','Losers'].map((t,i)=>`<button class="${Number(losers)===i?'on':''}" onclick="losers=Boolean(${i});movers()">${t}</button>`).join('')}</div></div>
 <table><thead><tr><th>Company</th><th>Close</th><th>1D change</th><th class="volume">Volume</th></tr></thead>
 <tbody>${items.filter(x=>losers?x.pct<0:x.pct>0).slice(0,5).map(s=>`<tr><td><div class="company">${badge(s.symbol)}<span><b>${esc(s.symbol)}</b><small>${esc(s.company)}</small></span></div></td><td>${rupees(s.close)}</td><td>${pct(s.pct)}</td><td class="volume">${Number(s.volume).toLocaleString('en-IN')}</td></tr>`).join('')}</tbody></table>
 <p class="sub">NSE closing prices · ${items.length?day(items[0].day):'Unavailable'}</p>`
}
function askbox(){
 return '<form class="askbox" onsubmit="event.preventDefault();ask(this.question.value)"><textarea name="question" rows="2" required minlength="3" maxlength="360" aria-label="Investment question" placeholder="Ask about funds, fees or SIPs…" onkeydown="if(event.key===\'Enter\'&&!event.shiftKey){event.preventDefault();this.form.requestSubmit()}"></textarea><button aria-label="Submit question">'+icon('send')+'</button></form>'
}
function assistant(){
 return `<aside class="assistant full"><div><span class="assistant-label">${icon('spark')} Ask AI</span><h2>Understand what you’re seeing</h2></div>${askbox()}</aside>`
}
function canvas(id){
 const c=$(id),w=c.clientWidth,h=c.clientHeight,d=devicePixelRatio||1
 c.width=w*d;c.height=h*d
 const ctx=c.getContext('2d')
 ctx.scale(d,d)
 return {c,w,h,ctx}
}
function chartWindow(){
 if(!chart.length)return []
 const start=new Date(chart.at(-1)[0])
 const date=start.getUTCDate()
 start.setUTCMonth(start.getUTCMonth()-period,1)
 start.setUTCDate(Math.min(date,new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate()))
 return chart.filter(r=>r[0]>=start.toISOString().slice(0,10))
}
let navStyle='bars'
function draw(){
 if(!$('plot'))return
 const values=chartWindow()
 if(view==="money")paintFundBreadth(values)
 $('tip').hidden=true
 $('explainChart').disabled=values.length<2||pending
 if(values.length<2){
  $('quote').textContent='Insufficient history for this period'
  $('chartMetrics').replaceChildren()
  const plot=$('plot')
  plot.width=plot.width
  plot.onpointermove=null
  plot.setAttribute('aria-label','No chart available for this period')
  return
 }
 const last=values.at(-1)[1]
 $('quote').innerHTML='<span class="value">'+rupees(last,4)+'</span>'+pct(100*(last/values[0][1]-1))
 const numbers=values.map(r=>r[1]),lo=Math.min(...numbers),hi=Math.max(...numbers)
 const gap=(hi-lo||1)*.09
 const low=lo-gap,high=hi+gap
 const X=i=>6+i*(w-67)/(values.length-1),Y=v=>12+(high-v)/(high-low)*(h-49)
 const metrics=$('chartMetrics')
 metrics.innerHTML=[['Opening NAV',values[0][1]],['Period low',lo],['Period high',hi]].map(([label,v])=>'<div><small>'+label+'</small><strong>'+rupees(v,4)+'</strong></div>').join('')
 const {ctx,c,w,h}=canvas('plot')
 c.setAttribute('aria-label', 'NAV from '+day(values[0][0])+' to '+day(values.at(-1)[0])+', closing at '+rupees(last,4))
 const theme=getComputedStyle(c),tone=name=>theme.getPropertyValue(name).trim()
 ctx.font='11px Arial';ctx.fillStyle=tone('--muted')
 for(let i=0;i<=4;i++){
  const v=high-(high-low)*i/4,y=Y(v)
  ctx.setLineDash([4,4]);ctx.strokeStyle='#e8e7e4';ctx.beginPath();ctx.moveTo(4,y);ctx.lineTo(w-53,y);ctx.stroke()
  ctx.textAlign='right';ctx.fillText(v.toFixed(hi<1000?2:0),w-2,y+4)
 }
 ctx.setLineDash([])
 const ticks=w<500?3:5
 for(let n=0;n<=ticks;n++){
  const i=Math.round(n*(values.length-1)/ticks)
  ctx.textAlign=n===0?'left':n===ticks?'right':'center'
  ctx.fillText(day(values[i][0]).slice(0,6),X(i),h-9)
 }
 const base=h-36
 const color=ctx.createLinearGradient(0,0,0,base)
 if(navStyle==='bars'){
  const step=(w-67)/(values.length-1)
  const width=Math.max(.65,Math.min(step*.55,10))
  color.addColorStop(0,'#32332a')
  color.addColorStop(1,'#c5c4b5')
  ctx.fillStyle=color
  values.forEach((r,i)=>ctx.fillRect(X(i)-width/2,Y(r[1]),width,base-Y(r[1])))
 }else{
  ctx.beginPath()
  values.forEach((r,i)=>ctx.lineTo(X(i),Y(r[1])))
  ctx.strokeStyle=tone('--deep-olive');ctx.lineWidth=2;ctx.lineJoin='round';ctx.stroke()
  ctx.lineTo(X(values.length-1),base);ctx.lineTo(6,base)
  color.addColorStop(0,tone('--olive')+'80');color.addColorStop(1,tone('--olive')+'02')
  ctx.fillStyle=color;ctx.fill()
  ctx.beginPath();ctx.arc(X(values.length-1),Y(last),4,0,Math.PI*2)
  ctx.fillStyle=tone('--deep-olive');ctx.fill()
 }
 const frame=code+'-'+period+'-'+navStyle
 if(c.dataset.frame!==frame&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  c.animate([{opacity:.25,clipPath:'inset(0 95% 0 0)'},{opacity:1,clipPath:'inset(0)'}],{duration:520,easing:'cubic-bezier(.16,.8,.27,1)'})
 }
 c.dataset.frame=frame
 c.onpointermove=e=>{
  const i=Math.min(values.length-1,Math.max(0,Math.round((e.offsetX-6)/(w-67)*(values.length-1))))
  const tip=$('tip')
  tip.hidden=false;tip.textContent=day(values[i][0])+' · '+rupees(values[i][1],4)
  tip.style.left=Math.min(w-tip.offsetWidth,Math.max(0,X(i)-80))+'px'
  tip.style.top=Math.max(0,Y(values[i][1])-42)+'px'
 }
 c.onpointerleave=()=>$('tip').hidden=true
}

function tools(){
 page.innerHTML=`<section class="card full"><div class="two">
 <form id="sip"><h2>SIP calculator</h2><p class="sub">Project monthly investments over time.</p>
 <label>Monthly contribution (₹)<input type="number" min="1" max="10000000" name="monthly" value="5000" required></label>
 <label>Years<input type="number" min="1" max="50" name="years" value="10" required></label>
 <div class="two"><label>Assumed annual return (%)<input type="number" min="-50" max="50" step=".01" name="annual" value="10" required></label>
 <label>Yearly SIP increase (%)<input type="number" min="0" max="25" step=".01" name="step" value="0" required></label></div>
 <button class="primary">Calculate projection</button><div class="output" id="sipOut"></div></form>
 <form id="fees"><h2>Compare fund fees</h2><p class="sub">Direct and regular plans from PPFAS.</p>
 <label>Mutual fund<select name="fund">${data.fees.filter(r=>r.plan==='Direct').map(r=>'<option '+(r.fund.includes('Flexi')?'selected':'')+'>'+esc(r.fund)+'</option>').join('')}</select></label>
 <label>Constant balance (₹)<input type="number" name="amount" value="100000" min="1" max="1000000000" required></label>
 <button class="primary">Compare plans</button><div class="output" id="feesOut"></div></form>
 </div></section>`
 for(const id of ['fees','sip']){
  const form=$(id),out=$(id+'Out')
  let revision=0
  form.oninput=()=>{revision++;out.textContent='Submit to update the results.'}
  form.onsubmit=async e=>{
   e.preventDefault()
   const ticket=++revision
   try{
    const r=await api(id,Object.fromEntries(new FormData(form)))
    if(ticket!==revision)return
    if(id==='sip'){
     const end=r.at(-1)
     out.innerHTML=`Illustrative value after ${end.year} years<strong>${rupees(end.total)}</strong>Contributions · ${rupees(end.deposits)}<br>Projected change · ${rupees(end.gain)}
     <small>Month-end payments, constant effective annual return, before taxes and inflation. Returns can vary.</small>
     <details><summary>Yearly balances</summary>${r.map(x=>'<div class="row">Year '+x.year+'<span>'+rupees(x.total)+'</span></div>').join('')}</details>`
    }else{
     out.innerHTML=`Annual cost difference<strong>${rupees(r.difference)}</strong>
     <table><tr><th>Plan</th><th>Base</th><th>Total</th><th>Cost</th></tr>${r.plans.map(x=>`<tr><td>${x.plan}</td><td>${x.ber_pct}%</td><td>${x.ter_pct}%</td><td>${rupees(x.annual)}</td></tr>`).join('')}</table>
     <small>Uses the total expense ratio on ${day(r.plans[0].day)} for a full year at this balance. Actual charges vary. <a target="_blank" rel="noopener" href="${esc(r.plans[0].url)}">PPFAS workbook ↗</a></small>`
    }
   }catch(err){if(ticket===revision)out.textContent=err.message}
  }
  form.requestSubmit()
 }
}
async function render(){
 stopSyntheticTrading()
 stopWorkspaceMotion()
 const token=version+1
 await renderScreen()
 if(token===version&&view!=='overview')mountWorkspaceMotion()
}
async function renderScreen(){
 stopDashboardMotion()
 if(expandedChart)sizeChart(false)
 const current=++version
 const titles={overview:'Market overview',funds:'Fund explorer',tools:'Calculators',saved:'Watchlist',analyze:'Document analyzer',xray:'Portfolio X-Ray',chat:'Ask InvestIQ',library:'My library',alerts:'Alerts'}
 Object.assign(titles,{signin:'Sign in',register:'Create an account'})
 view=location.hash.slice(1)
 if(view!=='analyze')queuedAnalyzerFiles=undefined
 if(view&&!['overview','dashboard','toolkit'].includes(view)){
  await accountReady
  if(current!==version)return
 }
 const intro=!view||view==='overview'
 if(view==='dashboard'||view==='toolkit')view='overview'
 document.body.classList.toggle('landing',intro)
 if(!intro)stopEntrance()
 Object.assign(titles,journeyTitles,{overview:'Market overview'})
 if(!Object.hasOwn(titles,view))view='overview'
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+view))
 $('title').textContent=titles[view]
 $('pageIntro').textContent=''
 document.body.dataset.view=view
 const section=Object.keys(groups).find(k=>view in groups[k])
 const category={overview:'Dashboard',money:'My money',explore:'Investing tools',chat:'Research',activity:'Activity'}
 $('sectionName').textContent=view==='overview'?(data.preview?'Historical preview · '+day(data.stocks[0].day):'Investment workspace'):category[section]||'Account'
 $('trailLabel').textContent=view==='overview'?'':' / '+titles[view]
 $('trail').querySelector('a').setAttribute('aria-current',view==='overview'?'page':'false')
 document.title=titles[view]+' · InvestIQ'
 closeRail()
 $('date').innerHTML=icon('calendar')+' Updated '+new Date(data.refresh).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})
 if((!data.preview||data.synthetic)&&['signin','register'].includes(view)){
  removeSubnav()
  document.querySelector('.headline').hidden=true
  window.scrollTo(0,0)
  return authPage(view==='register')
 }
 if(intro){
  homeComposerObserver?.disconnect()
  removeSubnav()
  document.querySelector('.headline').hidden=true
  window.scrollTo(0,0)
  return entrance()
 }
 if(data.synthetic&&view==='trading'){
  removeSubnav()
  document.querySelector('.headline').hidden=true
  window.scrollTo(0,0)
  return syntheticTrading(current)
 }
 if(data.preview&&!data.synthetic&&['signin','register','library','alerts','trading'].includes(view)){
  removeSubnav()
  document.querySelector('.headline').hidden=true
  const trading=view==='trading'
  page.innerHTML='<section class="card full"><h2>'+(trading?'Paper trading':'Personal accounts')+' · Local app</h2><p>Use the local edition for Google sign-in, private records, live quotes and background paper orders. The public preview uses a historical snapshot.</p><div class="choices"><a class="primary" href="#dashboard">Dashboard</a><a class="outline" href="https://github.com/yashvardhan24101-source/InvestIQ#quick-start">Get the local app</a></div></section>'
  return
 }
 if(['xray','analyze','compare'].includes(view)&&!disclosures){
  try{await loadDisclosures()}
  catch(error){
   if(current===version)page.innerHTML='<p>Could not load fund disclosures. <button onclick="render()">Retry</button></p>'
   return
  }
  if(current!==version)return
 }
 if(await journey(current)||current!==version)return
 if(['library','alerts'].includes(view))return personalPage()
 if(['analyze','xray','chat'].includes(view))return studio(view)
 if(view==='tools')return tools()
 if(['funds','saved'].includes(view)){
  page.innerHTML='<div class="card full catalog"><p class="muted">Direct growth plans with at least 180 observations. Stars are saved in this browser.</p><div class="catalogBar"><input id="filter" type="search" aria-label="Search funds" placeholder="Fund name or AMFI code"><select id="fundSort" aria-label="Sort funds"><option value="name">Name A–Z</option><option value="recent">Latest update</option><option value="nav">Highest NAV</option></select><small id="fundCount"></small></div><div id="funds"></div></div>'
  if(profile)page.querySelector('p').innerHTML='Direct growth plans · Saved to your account. <a href="#alerts">Manage alerts →</a>'
  $('fundSort').onchange=list
  $('filter').oninput=list
  list()
  return
 }
 page.innerHTML=chartCard()+'<section id="navBreadth" class="card breadth" aria-label="Daily NAV changes"></section>'+assistant()+'<section class="card" id="movers"></section><section class="card" id="watch">'+watchCard()+'</section>'
 movers();mountChart()
}
function chartCard(){
 const fund=data.funds.find(f=>f.code===code)||data.funds[0]
 code=fund.code
 return `<section class="card chartcard">
 <div class="row chart-heading"><div><button class="fundname" onclick="chooseChartFund()">${esc(fund.name)} ${icon('down')}</button><div class="sub">Direct growth · NAV as of ${day(fund.day)}</div></div><div class="row chartButtons"><div id="save">${star(code)}</div><button class="iconbtn" id="expandPlot" aria-label="Full screen" title="Full screen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/></svg></button></div></div>
 <div class="row quote"><div class="row" id="quote">Loading…</div><div class="seg" role="group" aria-label="Chart range">${[1,3,6,12].map(x=>`<button data-month="${x}" aria-pressed="${period===x}" class="${period===x?'on':''}">${x===12?'1Y':x+'M'}</button>`).join('')}</div></div>
 <div class="chartSummary"><div id="chartMetrics"></div><button id="chartMode" type="button" aria-label="Switch chart style"></button></div>
 <div class="graph"><canvas id="plot" aria-label="Historical net asset value"></canvas><div id="tip" hidden></div></div>
 <div class="row chart-footer"><span>AMFI · Historical NAV</span><button id="explainChart" disabled>${icon('spark')} Explain this chart</button></div>
 <form class="chartAsk" hidden><label for="chartQuestion">${icon('spark')} Ask AI</label><input id="chartQuestion" placeholder="Ask about investing…" required minlength="3" maxlength="360"><button class="primary" aria-label="Ask AI">${icon('send')}</button></form></section>`
}
function chooseChartFund(){
 show('Choose a fund','<input type="search" id="chartSearch" aria-label="Find fund" placeholder="Fund name or AMFI code"><div id="chartFunds"></div>')
 const search=$('chartSearch')
 search.oninput=()=>{
  const query=search.value.trim().toLowerCase()
  const matches=data.funds.filter(f=>(f.name+' '+f.code).toLowerCase().includes(query))
  $('chartFunds').innerHTML=matches.map(f=>'<button class="record entry" data-fund="'+esc(f.code)+'">'+esc(f.name)+'<small>Direct growth · '+esc(f.code)+'</small></button>').join('')||'No matching fund.'
 }
 $('chartFunds').onclick=e=>{
  const option=e.target.closest('[data-fund]')
  if(!option)return
  code=option.dataset.fund
  modal.close()
  const draft=$('chartQuestion').value
  page.querySelector('.chartcard').outerHTML=chartCard()
  $('chartQuestion').value=draft
  mountChart()
 }
 search.oninput()
 search.focus()
}
let expandedChart=false
function sizeChart(on){
 expandedChart=on
 const card=page.querySelector('.chartcard')
 if(!card)return
 card.classList.toggle('expanded',on)
 const b=$('expandPlot')
 b.title=on?'Exit full screen':'Full screen'
 b.setAttribute('aria-label',b.title)
 b.querySelector('path').setAttribute('d',on?'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5':'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5')
 card.querySelector('.chartAsk').hidden=!on
 for(const el of document.querySelectorAll('header,.headline,#subnav,#page > :not(.chartcard)'))el.inert=on
 if(chart.length)draw()
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&expandedChart&&!modal.open){sizeChart(false);$('expandPlot').focus()}
})
let loadedCode
async function mountChart(){
 const plot=$('plot')
 const mode=$('chartMode')
 function styleButton(){
  const label=navStyle==='bars'?'Line':'Bars'
  mode.textContent=label==='Line'?'⌁ Line':'▥ Bars'
  mode.setAttribute('aria-label','Show '+label.toLowerCase()+' chart')
 }
 styleButton()
 mode.onclick=()=>{navStyle=navStyle==='bars'?'line':'bars';styleButton();draw()}
 $('expandPlot').onclick=()=>sizeChart(!expandedChart)
 $('explainChart').onclick=()=>{if(expandedChart)sizeChart(false);explainChart()}
 plot.closest('.chartcard').querySelector('.chartAsk').onsubmit=e=>{
  e.preventDefault()
  const q=$('chartQuestion').value.trim()
  if(q.length<3||pending)return
  sizeChart(false)
  if(view==='chat')sendQuestion(q)
  else ask(q)
 }
 if(expandedChart)sizeChart(true)
 document.querySelectorAll('[data-month]').forEach(b=>b.onclick=()=>{
  period=Number(b.dataset.month)
  document.querySelectorAll('[data-month]').forEach(x=>{
   x.classList.toggle('on',x===b)
   x.setAttribute('aria-pressed', String(x===b))
  })
  draw()
 })
 if(loadedCode===code&&chart.length)return draw()
 mode.disabled=true
 plot.closest('.chartcard').querySelectorAll('[data-month]').forEach(b=>b.disabled=true)
 chart=[]
 if(view==='money')paintFundBreadth([])
 try{
  const prices=await api('fund/'+code)
  if(plot.isConnected){
   loadedCode=code;chart=prices
   mode.disabled=false
   plot.closest('.chartcard').querySelectorAll('[data-month]').forEach(b=>b.disabled=false)
   draw()
  }
 }catch(err){if(plot.isConnected){
   $('quote').textContent=err.message
   const retry=document.createElement('button')
   retry.className='outline'
   retry.textContent='Retry'
   retry.onclick=()=>{$('quote').textContent='Loading…';mountChart()}
   $('quote').append(retry)
  }}
}
function explainChart(){
 const rows=chartWindow()
 if(rows.length<2||pending)return
 const fund=data.funds.find(f=>f.code===code)
 const [start,a]=rows[0],[end,b]=rows.at(-1)
 const prices=rows.map(r=>r[1])
 const q='Explain the '+(period===12?'1Y':period+'M')+' chart for '+fund.name
 const change=100*(b/a-1)
 const text='From '+day(start)+' to '+day(end)+', the NAV '+(change===0?'was unchanged':(change>0?'rose ':'fell ')+Math.abs(change).toFixed(2)+'%')+', from '+rupees(a,4)+' to '+rupees(b,4)+' per unit. A single '+rupees(10000,0)+' investment at the start would be worth '+rupees(10000*b/a)+' at the end, before any taxes or exit charges. The chart alone cannot tell us why the price moved.'
 const hit={title:'AMFI · '+fund.name,locator:'Direct growth · '+code,text:rows.length+' published NAVs. Lowest '+rupees(Math.min(...prices),4)+', highest '+rupees(Math.max(...prices),4)+'. Percentage change = (closing NAV / opening NAV − 1) × 100.',url:''}
 turns.push({q,answer:{label:'Calculated from the chart',text,hits:[hit],follow:['What is NAV?','What is an expense ratio?']}})
 if(view==='chat')chatScreen()
 else location.hash='chat'
}
$('sources').onclick=()=>show('Data sources',`<p>${data.preview?'Historical snapshot exported':'Last local refresh'} · ${new Date(data.refresh).toLocaleString()}</p>
 <p>${data.preview?'The public dashboard uses a dated snapshot. The simulator uses fictional prices.':data.errors.length?esc(data.errors.join(', '))+' failed to refresh. Prior values may be visible.':'All tracked sources refreshed successfully.'}</p>
 <p><b>Fund NAVs</b><br>AMFI direct growth plans. Chart percentages measure the change between the first and last displayed values.</p>
 <p><b>Stock prices</b><br>NSE closing files and Nifty 50 constituents. Values reflect completed sessions.</p>
 <p><b>Fee comparison</b><br>PPFAS plan-level disclosures.</p>
 <p><b>Ask InvestIQ</b><br>${data.preview?'Public answers cover built-in explanations, calculations, and the document or portfolio context you supply. The full document index is available in the local edition.':data.chunks+' local passages from regulators, broker help pages and fund documents. The model selects excerpts. Check dates and context in the linked source.'}</p>`)
window.addEventListener('resize',()=>{if(chart.length)draw()})
async function init(){
 try{
  accountReady=loadAccount().then(syncWorkspace).catch(()=>{})
  const hosted=location.hostname==='investiq-zeta-flame.vercel.app'
  data=await (hosted?fetch('/dashboard-startup.json').then(response=>{
   if(!response.ok)throw Error('Dashboard snapshot unavailable')
   return response.json()
  }).catch(()=>api('dashboard')):api('dashboard'))
  if(data.preview&&!data.synthetic){
   $('account').textContent='Local app'
   document.title='InvestIQ preview'
  }
  window.onhashchange=transitionWorkspace
  await render()
 }catch(err){page.innerHTML='<p>Could not load the dashboard. <button onclick="init()">Retry</button></p>'}
}
window.addEventListener("DOMContentLoaded",init)
