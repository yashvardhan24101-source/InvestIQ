let entranceAbort
function stopEntrance(){entranceAbort?.abort()}
function entrance(){
 stopEntrance()
 entranceAbort=new AbortController()
 const {signal}=entranceAbort
 const first=data.funds.find(f=>f.code===code)||data.funds[0]
 const rising=data.stocks.filter(s=>s.pct>0).length
 document.title='InvestIQ · Investing made clearer'
 page.innerHTML=`<div id="front">
  <svg width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true"><defs>
   <filter id="ridgeEdge" color-interpolation-filters="sRGB">
    <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  -3 -7 -4 14.2 -1"/>
   </filter>
  </defs></svg>
  <div class="stage"><div class="scene">
   <div class="frontBar">
    <a href="#overview" class="wordmark">investiq</a>
    <div class="frontLinks"><a href="#dashboard">Dashboard</a><a href="#funds">Funds</a><a href="#xray">Analytics</a><a href="#trading">Trading</a></div>
    <div class="access"><a href="${profile?'#library':'#signin'}">${data.preview&&!data.synthetic?'Local app':profile?'My library':'Sign in'}</a><a class="launch" href="#dashboard"><b>↗</b> Launch app</a><button id="frontToggle" aria-label="Show navigation" aria-expanded="false">${icon('menu')}</button></div>
   </div>
   <div class="frontIntro"><div class="eyebrow">InvestIQ · AI for investors</div>
    <h1><span>A clearer view</span>of your investments</h1>
    <p>${data.preview?'Explore a historical snapshot of funds and stocks.<br>Compare plans and try the investing tools.':'Explore funds and practice trading with AI that<br> explains the numbers behind your investments.'}</p>
   </div>
   <section class="preview" aria-label="InvestIQ dashboard preview">
    <div class="previewRail">
     <a href="#dashboard" class="railName"><b>↗</b> InvestIQ</a>
     <button id="previewSearch">${icon('search')} Search</button>
     ${[['dashboard','grid','Dashboard'],['funds','layers','Fund explorer'],['xray','pie','Portfolio X-Ray'],['trading','trade','Paper trading'],['saved','star','Watchlist'],['chat','spark','Ask AI']].map(([to,ic,label])=>`<a href="#${to}">${icon(ic)}${label}</a>`).join('')}
    </div>
    <div class="previewBody">
     <div class="pvRow"><strong>${icon('wallet')} Market overview</strong><a href="#dashboard">Open dashboard ↗</a></div>
     <div class="pvHeading"><a href="#money">${esc(first?.name||'Fund explorer')} ↗</a><div id="pvRanges">${[1,3,6,12].map(n=>`<button data-period="${n}" aria-pressed="${n===6}">${n===12?'1Y':n+'M'}</button>`).join('')}</div></div>
     <div class="pvValue">${first?rupees(first.nav_inr,4):'—'}<span id="pvChange"></span></div>
     <div class="pvMetrics"><a href="#funds">Mutual funds<b>${data.funds.length}</b></a><a href="#dashboard">Nifty 50 up<b>${rising} / ${data.stocks.length}</b></a><a href="#saved">Watchlist<b>${watch.length}</b></a></div>
     <div id="pvChart">Loading NAV history…</div>
     <div class="pvRow pvDates"><small id="pvStart"></small><small>AMFI · Historical NAV</small><small>${first?day(first.day):''}</small></div>
     <div class="pvRow pvEnd"><span>Questions about this fund?</span><a href="#chat">Ask InvestIQ ↗</a></div>
    </div>
   </section>
   <div class="crag leftCrag"></div><div class="crag rightCrag"></div>
   <div class="fog"></div><button class="exploreDown" id="exploreDown">↓ &nbsp; Scroll to explore</button>
  </div></div>
  <section id="frontTools"><div class="eyebrow">Inside InvestIQ</div><h2>From your first question<br>to your first practice trade.</h2>
   <div class="frontToolsGrid">${[['chat','spark','Ask InvestIQ','Get plain-language answers to investing questions.'],['xray','pie','Portfolio X-Ray','Find overlapping investments across funds.'],['trading','trade','Practice trading','Try limit orders and stop losses with ₹1 lakh in virtual cash.']].map(([to,ic,title,desc])=>`<a href="#${to}"><div>${icon(ic)}${icon('arrow')}</div><h3>${title}</h3><p>${desc}</p></a>`).join('')}</div>
   <a class="launch" href="#dashboard"><b>↗</b> Launch app</a>
  </section>
 </div>`
 const stage=page.querySelector('.stage'), scene=page.querySelector('.scene')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 function position(){
  const t=Math.max(0,Math.min(1,window.scrollY/Math.max(1,stage.offsetHeight-scene.offsetHeight)))
  const p=reduced.matches?0:t*t*(3-2*t)
  scene.style.setProperty('--move',p)
  scene.classList.toggle('revealed',p>.6)
 }
 window.addEventListener('scroll',position,{passive:true,signal})
 window.addEventListener('resize',position,{signal})
 position()
 $('exploreDown').onclick=()=>window.scrollTo({top:stage.offsetHeight-scene.offsetHeight,behavior:reduced.matches?'instant':'smooth'})
 $('frontToggle').onclick=e=>{
  const open=page.querySelector('.frontLinks').classList.toggle('shown')
  e.currentTarget.setAttribute('aria-expanded',open)
 }
 $('previewSearch').onclick=searchWorkspace
 if(!first){$('pvChart').textContent='No fund history';return}
 api('fund/'+first.code).then(rows=>{
  if(signal.aborted)return
  function plotPreview(months){
   const start=new Date(rows.at(-1)[0])
   const date=start.getUTCDate()
   start.setUTCDate(1)
   start.setUTCMonth(start.getUTCMonth()-months)
   start.setUTCDate(Math.min(date,new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate()))
   const series=rows.filter(r=>r[0]>=start.toISOString().slice(0,10))
   if(!series.length)return
   const values=series.map(r=>r[1]),low=Math.min(...values),high=Math.max(...values)
   const count=Math.min(120,values.length)
   const bars=Array.from({length:count},(_,i)=>{
    const n=values[Math.round(i*(values.length-1)/Math.max(1,count-1))]
    return `<i style="height:${12+88*(n-low)/(high-low||1)}%" title="${rupees(n,4)}"></i>`
   })
   $('pvChart').innerHTML=bars.join('')
   $('pvStart').textContent=day(series[0][0])
   $('pvChange').innerHTML=pct((values.at(-1)/values[0]-1)*100)
   $('pvRanges').querySelectorAll('button').forEach(b=>{
    b.setAttribute('aria-pressed',+b.dataset.period===months)
    b.onclick=()=>plotPreview(+b.dataset.period)
   })
  }
  plotPreview(6)
 }).catch(()=>{if(!signal.aborted)$('pvChart').textContent='History unavailable'})
}
