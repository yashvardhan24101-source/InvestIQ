/* Amounts are integer paise. Only fresh exchange quotes can execute orders. */
const paperCapital = 10000000
function paperStart(stocks) {
 const quotes = stocks.filter(s=>s.close>0).map(s=>({
  symbol:s.symbol, company:s.company, price:Math.round(s.close*100)
 })).sort((a,b)=>a.symbol.localeCompare(b.symbol))
 if(!quotes.length) throw Error('No starting quotes available.')
 return {quotes, date:stocks[0].day, cash:paperCapital, positions:{}, trades:[], orders:[]}
}

function paperReady(tick,now=Date.now()){
 return !!tick?.usable && tick.price>0 && now>=tick.received && now-tick.received<20000 &&
  tick.now-tick.ts+(now-tick.received)/1000<=60 && now-tick.received<(tick.closeAt-tick.now)*1000
}
function paperFree(book,index,side){
 const buy=side==='Buy'
 return book.orders.reduce((free,o)=>o.side!==side ? free :
  buy ? free-o.qty*o.target : free-(o.index===index?o.qty:0),
  buy?book.cash:(book.positions[index]?.qty||0))
}
const paperMoney=n=>(n/100).toLocaleString('en-IN',{style:'currency',currency:'INR'})
const paperTime=(ts,opts={day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit'})=>
 new Date(ts*1000).toLocaleString('en-GB',{...opts,timeZone:'Asia/Kolkata'})
function paperChart(feed){
 const bars=feed?.bars||[]
 if(!bars.length){$('candles').textContent=feed?'No candles available.':'Loading market data…';return}
 const lo=Math.min(...bars.map(b=>b[3])), hi=Math.max(...bars.map(b=>b[2]))
 const y=v=>12+190*(hi-v)/(hi-lo||1)
 const dx=520/bars.length, w=Math.min(32,dx*.68)
 const time=b=>paperTime(b[0],feed.interval.startsWith('Daily')?{month:'short',day:'numeric'}:{hour:'2-digit',minute:'2-digit'})
 let svg=''
 for(let i=0;i<=4;i++){
  const v=hi-i*(hi-lo)/4, top=12+i*47.5
  svg+='<path stroke="#e6e6e6" d="M0 '+top+'h520"/><text x="529" y="'+(top+5)+'">'+(v/100).toFixed(2)+'</text>'
 }
 bars.forEach((b,i)=>{
  const [,o,h,l,c]=b,x=dx*(i+.5),color=c>=o?'var(--olive)':'var(--bronze)'
  svg+='<g fill="'+color+'"><path stroke="'+color+'" stroke-width="1.5" d="M'+x+' '+y(h)+'V'+y(l)+'"/><rect stroke="'+color+'" stroke-width="1.3" x="'+(x-w/2)+'" y="'+Math.min(y(o),y(c))+'" width="'+w+'" height="'+Math.max(1.4,Math.abs(y(o)-y(c)))+'"/></g>'
 })
 const label=i=>time(bars[i])
 $('candles').innerHTML=`<div class="paperBar muted"><span>${esc(feed.interval)}</span><span>${paperTime(bars.at(-1)[0],{day:'numeric',month:'short',year:'numeric'})} IST</span></div>
 <svg viewBox="0 0 610 236" role="img" aria-label="Candlestick chart" tabindex="0">${svg}
 ${bars.length>1?'<text y="229">'+label(0)+'</text><text x="520" y="229" text-anchor="end">'+label(bars.length-1)+'</text>':''}
 ${bars.length!==2?'<text x="260" y="229" text-anchor="middle">'+label(Math.floor(bars.length/2))+'</text>':''}</svg>
 <div id="barReadout"></div><small class="candleKey"><span>↗ Up or flat</span> &nbsp; <span>↘ Down</span></small>`
 let active=bars.length-1
 function inspect(i){
  active=Math.max(0,Math.min(bars.length-1,i))
  const b=bars[active]
  $('barReadout').textContent=label(active)+'   '+['O','H','L','C'].map((k,j)=>k+' '+(b[j+1]/100).toFixed(2)).join('   ')
 }
 const chart=$('candles').querySelector('svg')
 chart.onpointermove=chart.onpointerdown=e=>inspect(Math.floor((e.clientX-chart.getBoundingClientRect().left)*610/chart.clientWidth/dx))
 chart.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();inspect(active+(e.key==='ArrowLeft'?-1:1))}}
 inspect(active)
}

async function tradingScreen(){
 const key='investiq.paper.v1.'+(profile?.id??'guest')
 const routeVersion=version
 let revision=0,busy=false,book,index=0,side='Buy',ticks={}
 try{
  const saved=localStorage.getItem(key)
  book=saved?JSON.parse(saved):paperStart(data.stocks)
  // Preserve old trades and cost basis, discard synthetic marks.
  if(!book.orders){
   book.orders=[]
   book.quotes.forEach(q=>{
    q.price=Math.round(data.stocks.find(s=>s.symbol===q.symbol)?.close*100)||q.prices[0]
    delete q.prices
   })
  }
  const state=await accountRequest('/paper',{action:'sync',initial:book})
  if(routeVersion!==version)return
  book=state.book
  revision=state.revision
 }catch(e){
  if(routeVersion===version)page.innerHTML='<div class="card full">Cannot open the paper portfolio. '+esc(e.message)+' <button onclick="render()">Retry</button></div>'
  return
 }
 const money=paperMoney
 const gain=n=>'<b class="'+(n<0?'loss':'profit')+'">'+(n>0?'+':'')+money(n)+'</b>'
 page.innerHTML=`<div class="full paper">
  <div class="paperBar"><strong>Paper trading · NSE</strong><button class="outline" id="refreshPaper">Refresh quotes ↻</button></div>
  <div class="paperStats" id="paperStats"></div>
  <section class="card">
   <select id="paperStock" aria-label="Choose stock">${book.quotes.map((s,i)=>`<option value="${i}">${esc(s.symbol)} · ${esc(s.company)}</option>`).join('')}</select>
   <div class="paperQuote" id="paperPrice"></div>
   <div class="muted" id="quoteStatus"></div>
   <div id="candles"></div>
  </section>
  <form class="card" id="paperTicket">
   <div class="paperSides"><button type="button">Buy</button><button type="button">Sell</button></div>
   <label>Order type<select id="paperType"><option>Market</option><option>Limit</option><option disabled>Stop loss</option></select></label>
   <div class="paperBar"><label for="paperQty" id="paperOwned"></label><button type="button" id="paperMax"></button></div>
   <input id="paperQty" type="number" inputmode="numeric" min="1" step="1" required value="1">
   <label id="targetLabel" hidden><span></span><input id="paperTarget" type="number" max="10000000" min=".01" step=".01" inputmode="decimal" required></label>
   <small id="paperHint"></small>
   <div class="paperBar"><small id="ticketStatus"></small><button class="outline" type="button" id="useLimit">Switch to limit</button></div>
   <div class="paperBar">Estimated value <strong id="paperTotal"></strong></div>
   <button class="primary" id="paperSubmit" type="submit"></button>
   <p id="paperNote" role="status"></p>
  </form>
  <div class="full card" id="paperService">
   <div class="paperBar"><strong id="monitorStatus">Checking order monitor…</strong><button class="outline" id="connectBroker">Connect Upstox</button></div>
   <small>Keep this computer awake and the InvestIQ server running. You can close the browser. Only virtual orders are filled.</small>
   <form id="upstoxForm" hidden>
    <p>Open <a href="https://account.upstox.com/developer/apps" target="_blank" rel="noopener noreferrer">Upstox Developer Apps ↗</a> and select Analytics. Paste your read-only Analytics Token here. It will be verified with Upstox and protected by Windows for this local server, shared across InvestIQ profiles.</p>
    <label>Analytics Token<input required type="password" id="brokerToken" autocomplete="off" spellcheck="false"></label>
    <button class="primary">Verify and connect</button><span role="status" id="brokerResult"></span>
   </form>
  </div>
  <section class="card full paperList" id="openOrders"></section>
  <section class="card paperList" id="paperHoldings"></section>
  <section class="card paperList" id="paperHistory"></section>
  <p class="muted">Virtual money only. Quotes may be delayed. The server checks pending orders during NSE hours, about every 5 seconds with Upstox. Stale quotes pause execution. Moves between checks can be missed. No fees or taxes.</p>
  <div class="paperBar"><small>Saved on this computer · ₹1,00,000 starting balance</small><button class="outline" id="resetPaper">Reset simulation</button></div>
 </div>`
 const root=$('paperTicket'), input=$('paperQty'), target=$('paperTarget'), kind=$('paperType')
 const current=()=>root.isConnected && key==='investiq.paper.v1.'+(profile?.id??'guest')
 const note=s=>$('paperNote').textContent=s
 function status(state){
  $('monitorStatus').textContent=(state.monitor?'Background monitor on':'Monitor unavailable')+' · '+(state.broker?'Upstox configured':'Yahoo Finance')
  $('connectBroker').textContent=state.broker?'Update Upstox token':'Connect Upstox'
 }
 function apply(state){
  if(!current()||state.revision<revision)return
  status(state)
  if(state.revision!==revision){
   if(state.book.trades.length>book.trades.length)note('Virtual fill recorded. See trade history.')
   // A sync returns persisted transaction prices, not the current marks.
   // Keep a cached quote only if it still matches the symbol and latest fill.
   const recent=state.book.trades.slice(0,Math.max(0,state.book.trades.length-book.trades.length))
   for(const [i,tick] of Object.entries(ticks)){
    const q=state.book.quotes[i]
    if(!q||q.symbol!==book.quotes[i]?.symbol||recent.some(t=>t.index===Number(i)&&(!tick.ts||t.ts>tick.ts||(t.ts===tick.ts&&t.price!==tick.price)))){
     delete ticks[i]
    }else if(tick.price)q.price=tick.price
   }
   revision=state.revision
   book=state.book
  }
 }
 async function commit(payload){
  if(busy)return
  busy=true
  root.inert=true
  $('paperStock').disabled=true
  try{
   const state=await accountRequest('/paper',{...payload,revision})
   if(!current())return
   apply(state)
   if(payload.action==='place'){
    const o=payload.order
    const detail=o.qty+' × '+book.quotes[o.index].symbol
    note(state.filled?'Filled '+detail+' at '+money(book.trades[0].price)+'.':o.type+' queued for '+detail+' at '+money(o.target)+'.')
   }else if(payload.action==='cancel')note('Order cancelled.')
   if(!ticks[index]&&payload.action!=='reset')refresh()
   return true
  }catch(e){
   if(current())note(e.message)
   if(current()&&e.status===409)await refresh()
   return false
  }finally{
   busy=false
   if(current()){
    root.inert=false
    $('paperStock').disabled=false
    draw()
   }
  }
 }
 $('connectBroker').onclick=()=>{
  $('upstoxForm').hidden=!$('upstoxForm').hidden
  $('brokerToken').value=''
  if(!$('upstoxForm').hidden)$('brokerToken').focus()
 }
 $('upstoxForm').onsubmit=async e=>{
  e.preventDefault()
  const form=e.currentTarget
  form.inert=true
  const token=$('brokerToken').value.trim()
  $('brokerToken').value=''
  $('brokerResult').textContent='Verifying…'
  try{
   const result=await accountRequest('/paper/connect',{token})
   if(!current())return
   $('brokerResult').textContent='Connected · '+result.quotes+' quotes verified'
   ticks={}
   draw()
   await refresh()
  }catch(err){if(current())$('brokerResult').textContent=err.message}
  finally{form.inert=false}
 }
 function ticket(){
  const q=book.quotes[index], market=kind.value==='Market', stop=kind.value==='Stop loss'
  const price=market?q.price:Math.round(target.valueAsNumber*100)
  const free=paperFree(book,index,side)
  const max=side==='Buy'?Math.min(100000000,Math.floor(free/(price>0?price:q.price))):free
  input.max=String(max)
  const stopInvalid=stop&&price>=q.price
  target.setCustomValidity(stopInvalid?'Set the stop below the last price.':'')
  $('paperOwned').textContent='Shares · '+(book.positions[index]?.qty||0)+' held'
  $('paperMax').textContent='Max '+max
  $('paperMax').disabled=!max
  $('paperMax').onclick=()=>{input.value=max;ticket()}
  $('targetLabel').hidden=target.disabled=market
  $('targetLabel').querySelector('span').textContent=stop?'Stop price (₹)':'Limit price (₹)'
  $('paperHint').textContent=market?'Requires a fresh quote. Choose Limit to queue an order.':stop?'Sell at the first observed price at or below your stop. The fill may be lower.':side==='Buy'?'Buy at your limit or lower. Cash is reserved.':'Sell at your limit or higher. Shares are reserved.'
  const tick=ticks[index]
  const quoteLabel=tick?.usable&&!paperReady(tick)?'Waiting for fresh quote':tick?.status||'Checking quote'
  const problem=!max?(side==='Sell'?'No shares available to sell.':'Insufficient virtual cash.'):
   !input.validity.valid?'Enter 1 to '+max+' whole shares.':stopInvalid?'Set the stop below the last price.':
   !market&&!target.validity.valid?'Enter a price from ₹0.01 to ₹1,00,00,000 with up to two decimals.':''
  $('ticketStatus').textContent=problem||quoteLabel+' · '+money(q.price)
  $('useLimit').hidden=!market||paperReady(ticks[index])
  $('paperSubmit').textContent=(market?side:stop?'Set stop loss for':'Place '+side.toLowerCase()+' limit for')+' '+q.symbol+' · Virtual'
  $('paperSubmit').disabled=!!problem||market&&!paperReady(tick)
  $('paperTotal').textContent=price>0&&input.validity.valid&&target.validity.valid?money(price*input.valueAsNumber):'—'
 }
 function draw(){
  const tick=ticks[index], q=book.quotes[index]
  $('paperPrice').textContent=money(q.price)
  $('quoteStatus').textContent=tick?(tick.usable&&!paperReady(tick)?'Waiting for fresh quote':tick.status)+' · '+tick.source+(tick.ts?' · '+paperTime(tick.ts)+' IST':' · Last saved price'):'Last saved price · Checking feed…'
  $('quoteStatus').dataset.live=paperReady(tick)
  paperChart(tick)
  let value=0,cost=0
  const holdings=Object.entries(book.positions).map(([i,p])=>{
   const stock=book.quotes[i], amount=p.qty*stock.price
   value+=amount
   cost+=p.cost
   return `<button data-position="${i}"><span><strong>${esc(stock.symbol)}</strong><small>${p.qty} shares · Avg ${money(p.cost/p.qty)} · ${paperReady(ticks[i])?'Fresh':'Last known'}</small></span><span>${money(amount)}<small>${gain(amount-p.cost)}</small></span></button><button class="outline" data-stop="${i}" ${paperFree(book,+i,'Sell')?'':'disabled'}>Set stop loss · ${esc(stock.symbol)}</button>`
  }).join('')
  $('paperStats').innerHTML=`<div>Account value<strong>${money(value+book.cash)}</strong></div>
    <div>Available cash<strong>${money(paperFree(book,index,'Buy'))}</strong></div>
    <div>Total gain / loss<strong>${gain(value+book.cash-paperCapital)}</strong></div>
    <div>Realised gain / loss<strong>${gain(book.cash+cost-paperCapital)}</strong></div>`
  $('paperHoldings').innerHTML='<h2>Holdings · '+money(value)+'</h2>'+(holdings||'<p>Your virtual shares will appear here.</p>')
  $('openOrders').innerHTML='<h2>Open orders · '+book.orders.length+'</h2>'+(book.orders.map((o,i)=>`<div><span>${o.side} ${o.qty} × ${esc(book.quotes[o.index].symbol)}<small>${o.type} · ${money(o.target)} · ${paperReady(ticks[o.index])?'Watching':'Awaiting fresh quote'}</small></span><button class="outline" data-cancel="${i}">Cancel</button></div>`).join('')||'<p>No pending orders.</p>')
  $('paperHistory').innerHTML='<h2>Trade history</h2>'+(book.trades.map(t=>`<div><span>${esc(t.side)} ${t.qty} × ${esc(book.quotes[t.index].symbol)}<small>${t.ts?esc(t.type)+' · '+paperTime(t.ts)+' IST':'Legacy simulation'} · ${money(t.price)} each</small></span><strong>${money(t.qty*t.price)}</strong></div>`).join('')||'<p>Filled orders will appear here.</p>')
  page.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=()=>commit({action:'cancel',cancel:+b.dataset.cancel}))
  page.querySelectorAll('[data-position]').forEach(b=>b.onclick=()=>{
   $('paperStock').value=b.dataset.position
   selectSide('Sell')
   $('paperStock').onchange()
   $('paperStock').scrollIntoView({block:'center'})
  })
  page.querySelectorAll('[data-stop]').forEach(b=>b.onclick=()=>{
   $('paperStock').value=b.dataset.stop
   $('paperStock').onchange()
   selectSide('Sell')
   kind.value='Stop loss'
   input.value=paperFree(book,index,'Sell')
   kind.onchange()
   target.focus()
  })
  ticket()
 }
 async function refresh(){
  if(!current()) return
  try{
   const state=await accountRequest('/paper',{action:'sync'})
   if(!current())return
   apply(state)
   draw()
  }catch{
   if(current())$('monitorStatus').textContent='Unable to reach order monitor'
   return
  }
  const ids=new Set([index,...Object.keys(book.positions).map(Number),...book.orders.map(o=>o.index)])
  const stamp=book

  await Promise.all([...ids].map(async i=>{
   const start=Date.now()
   let feed
   try{
    const r=await fetch('/api/paper/quote/'+encodeURIComponent(stamp.quotes[i].symbol),{cache:'no-store',signal:AbortSignal.timeout(12000)})
    if(!r.ok) throw Error()
    feed=await r.json()
   }catch{feed={status:'Unavailable',source:'Feed offline',bars:ticks[i]?.bars}}
   if(!current()||stamp!==book||ticks[i]?.received>start)return
   ticks[i]={...feed,received:start}
   if(feed.price) book.quotes[i].price=feed.price
  }))
  if(!current()||stamp!==book)return
  draw()
 }
 function selectSide(s){
  side=s
  kind.options[2].disabled=s==='Buy'
  if(s==='Buy'&&kind.value==='Stop loss')kind.value='Market'
  page.querySelectorAll('.paperSides button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===s)))
  target.value=''
  note('')
  ticket()
 }
 page.querySelectorAll('.paperSides button').forEach(b=>b.onclick=()=>selectSide(b.textContent))
 $('paperStock').onchange=()=>{
  index=Number($('paperStock').value)
  target.value=''
  input.value=1
  note('')
  draw()
  refresh()
 }
 kind.onchange=()=>{target.value='';note('');ticket()}
 $('useLimit').onclick=()=>{kind.value='Limit';kind.onchange();target.focus()}
 input.oninput=target.oninput=ticket
 root.onsubmit=e=>{
  e.preventDefault()
  const order={index,side,qty:input.valueAsNumber,type:kind.value,target:kind.value==='Market'?null:Math.round(target.valueAsNumber*100)}
  commit({action:'place',order})
 }
 $('refreshPaper').onclick=async e=>{
  const button=e.currentTarget
  button.disabled=true
  button.textContent='Refreshing…'
  await refresh()
  button.textContent='Refresh quotes ↻'
  button.disabled=false
 }
 $('resetPaper').onclick=async()=>{
  if(confirm('Clear all virtual trades and orders and restart with ₹1,00,000?')){
   if(!await commit({action:'reset',initial:paperStart(data.stocks)}))return
   ticks={}
   $('paperStock').value='0'
   kind.value='Market'
   selectSide('Buy')
   $('paperStock').onchange()
   // Changing the stock clears old ticket messages, so announce the reset last.
   note('Simulation reset.')
  }
 }
 selectSide('Buy')
 draw()
 refresh().finally(schedulePoll)
 // A quote may expire between network polls, even if the next request stalls.
 const expiry=setInterval(()=>{
  if(!current()){clearInterval(expiry);return}
  if(ticks[index]&&$('quoteStatus').dataset.live==='true'&&!paperReady(ticks[index])){
   $('quoteStatus').dataset.live='false'
   $('quoteStatus').textContent='Waiting for fresh quote · '+ticks[index].source
   ticket()
  }
 },1000)
 // Schedule after the last request finishes so a slow chart cannot pile up polls.
 function schedulePoll(){
  const tick=ticks[index]
  const delay=tick?.source==='Upstox'&&tick.status!=='Market closed'?5000:15000
  setTimeout(async()=>{
   if(!current())return
   if(!document.hidden&&!busy)await refresh()
   if(current())schedulePoll()
  },delay)
 }
}
