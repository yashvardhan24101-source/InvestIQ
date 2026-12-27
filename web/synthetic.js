const syntheticMoney=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'})
const syntheticTime=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit'})
const syntheticOrderTypes={market:'Market',limit:'Limit',stop:'Stop loss'}
const syntheticAmount=paise=>syntheticMoney.format(paise/100)
let stopSyntheticTrading=()=>{}

function syntheticCandles(cycle,tick,count=18){
 const closeAt=minute=>cycle[((minute%cycle.length)+cycle.length)%cycle.length]
 return Array.from({length:count},(_,i)=>{
  const minute=tick-count+1+i
  const open=closeAt(minute-1),close=closeAt(minute)
  return {minute,open,close,high:Math.max(open,close),low:Math.min(open,close)}
 })
}

async function syntheticTrading(versionAtOpen){
 stopSyntheticTrading()
 const events=new AbortController()
 let timer,market,tick,anchor,selected,inspected,marketRequest=0,bookRequest=0,lastResume=0
 const shell=document.createElement('section')
 shell.className='card full synthetic-market'
 page.replaceChildren(shell)
 const isOpen=()=>shell.isConnected&&versionAtOpen===version&&!events.signal.aborted
 const find=selector=>shell.querySelector(selector)
 const listen=(el,type,callback)=>el.addEventListener(type,callback,{signal:events.signal})
 const signedIn=Boolean(profile)
 shell.innerHTML=`
  <p class="synthetic-label">SIMULATION · FICTIONAL STOCKS</p>
  <h2>Practice in the fictional market</h2>
  <p>All companies and prices are invented. Trade with virtual cash.</p>
  <div class="synthetic-toolbar">
   <span data-synthetic-heartbeat>Checking background worker…</span>
   <button type="button" class="outline" data-synthetic-refresh>Refresh market and orders</button>
  </div>
  <p data-synthetic-market-status role="status">Loading practice prices…</p>
  <div class="synthetic-quotes" aria-label="Fictional stock prices"></div>
  <section class="synthetic-chart" hidden>
   <div class="synthetic-toolbar">
    <div><h3>Fictional candlestick chart</h3><p>One candle per minute. Select a candle to inspect its prices.</p></div>
    <label>Chart stock <select data-synthetic-chart-stock></select></label>
   </div>
   <svg role="img" tabindex="0" class="synthetic-chart-plot"></svg>
   <p class="synthetic-ohlc"></p>
   <small><span class="synthetic-up">▲ Up or flat</span> · <span class="synthetic-down">▼ Down</span> · Times shown in your local timezone</small>
  </section>
  ${signedIn?`
   <section class="synthetic-fills" aria-label="Recent fills">
    <h3>Recent fills</h3>
    <div data-synthetic-fills>Loading completed orders…</div>
   </section>
   <div class="synthetic-panels">
    <section>
     <h3>Place a practice order</h3>
     <p data-synthetic-cash>Loading virtual balance…</p>
     <form data-synthetic-form>
      <label>Fictional stock<select name="symbol" required></select></label>
      <label>Order type<select name="kind"><option value="market">Market</option><option value="limit">Limit</option><option value="stop">Stop loss</option></select></label>
      <label>Side<select name="side"><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
      <label>Shares<input name="qty" type="number" min="1" max="1000" step="1" value="1" required></label>
      <label data-synthetic-target hidden>Target price (₹)<input name="target" type="number" min="0.01" max="1000000" step="0.01"></label>
      <button class="primary" type="submit" disabled>Place practice order</button>
      <p data-synthetic-message role="status"></p>
     </form>
    </section>
    <section>
     <h3>Your practice orders</h3>
     <p>Background checks run every 15 minutes, even with the simulator closed.</p>
     <p data-synthetic-order-status role="status"></p>
     <div data-synthetic-orders>Loading orders…</div>
    </section>
   </div>`:`
   <div class="choices"><button class="primary" type="button" data-synthetic-signin>Sign in to practice</button>
    <button class="outline" type="button" data-synthetic-register>Create an account</button></div>`}
 `
 const chart=find('.synthetic-chart'),plot=find('.synthetic-chart-plot')
 const chartStock=find('[data-synthetic-chart-stock]')
 const form=find('[data-synthetic-form]')
 const money=syntheticAmount
 let book,submitting=false,bars=[],plotWidth=0
 const quoteCards=find('.synthetic-quotes')
 const orderButton=form?.querySelector('button[type="submit"]')
 const field=name=>form.elements.namedItem(name)
 const options=stocks=>stocks.map(s=>`<option value="${esc(s.symbol)}">${esc(s.symbol)}</option>`).join('')
 const time=minute=>syntheticTime.format(new Date(minute*60000))
 function readCandle(index){
  const candle=bars[Math.max(0,Math.min(bars.length-1,index))]
  if(!candle)return
  inspected=candle.minute
  find('.synthetic-ohlc').textContent=`${time(candle.minute)} · Open ${money(candle.open)} · High ${money(candle.high)} · Low ${money(candle.low)} · Close ${money(candle.close)}`
  plot.querySelectorAll('[data-candle-minute]').forEach(el=>el.classList.toggle('selected',Number(el.dataset.candleMinute)===inspected))
 }
 function drawChart(){
  if(!market||!isOpen()||tick===undefined)return
  const stock=market.stocks.find(s=>s.symbol===selected)
  if(!stock)return
  bars=syntheticCandles(stock.cycle,tick)
  const width=Math.max(245,Math.floor(plot.clientWidth))
  const height=190,right=64,span=width-right
  plotWidth=span
  const dx=span/bars.length,w=Math.min(24,dx*.62)
  const low=Math.min(...bars.map(b=>b.low)),high=Math.max(...bars.map(b=>b.high))
  const y=value=>12+149*(high-value)/(high-low||1)
  const guides=Array.from({length:4},(_,i)=>{
   const value=high-i*(high-low)/3,top=y(value)
   return `<path class="synthetic-grid" d="M0 ${top}H${span}"/><text x="${span+6}" y="${top+4}">${(value/100).toFixed(2)}</text>`
  }).join('')
  const candles=bars.map(({minute,open,high,low,close},i)=>{
   const x=dx*(i+.5)
   return `<g data-candle-minute="${minute}" class="${close>=open?'synthetic-up':'synthetic-down'}">
    <rect class="synthetic-cursor" x="${x-dx/2}" y="9" width="${dx}" height="154"/>
    <path d="M${x} ${y(high)}V${y(low)}"/>
    <rect class="synthetic-body" x="${x-w/2}" y="${Math.min(y(open),y(close))}" width="${w}" height="${Math.max(1.5,Math.abs(y(open)-y(close)))}"/>
   </g>`
  }).join('')
  plot.setAttribute('viewBox',`0 0 ${width} ${height}`)
  plot.setAttribute('aria-label',`${stock.symbol} fictional candlestick chart. Use Left and Right arrows to inspect candles.`)
  plot.innerHTML=guides+candles+`<text x="0" y="183">${time(bars[0].minute)}</text>
   <text x="${span/2}" y="183" text-anchor="middle">${time(bars[9].minute)}</text>
   <text x="${span}" y="183" text-anchor="end">${time(tick)}</text>`
  readCandle(inspected===undefined?bars.length-1:inspected-bars[0].minute)
 }
 function updatePrices(){
  if(!isOpen()||!market)return
  clearTimeout(timer)
  const now=market.server_ms+performance.now()-anchor
  const minute=Math.floor(now/60000)
  if(tick!==minute){
   if(inspected===tick)inspected=undefined
   tick=minute
   for(const [index,stock] of market.stocks.entries()){
    quoteCards.children[index].querySelector('b').textContent=money(syntheticCandles(stock.cycle,tick,1)[0].close)
   }
   drawChart()
  }
  if(!document.hidden)timer=setTimeout(updatePrices,60000-now%60000+40)
 }
 async function loadMarket(){
  const request=++marketRequest
  try{
   const snapshot=await accountRequest('/synthetic/market')
   if(!isOpen()||request!==marketRequest)return
   if(!snapshot.stocks.length||!Number.isFinite(snapshot.server_ms))throw Error('Fictional prices are temporarily unavailable.')
   const first=!market
   market=snapshot
   anchor=performance.now()
   if(first){
    chartStock.innerHTML=options(market.stocks)
    if(form)field('symbol').innerHTML=options(market.stocks)
    selected=chartStock.value
    quoteCards.innerHTML=market.stocks.map(s=>`<article><strong>${esc(s.symbol)}</strong><span>${esc(s.name)}</span><b></b><small>Fictional price</small></article>`).join('')
    chart.hidden=false
   }
   find('[data-synthetic-heartbeat]').textContent=market.heartbeat
    ?'Last background check: '+new Date(market.heartbeat).toLocaleString()
    :'Waiting for the first background check'
   find('[data-synthetic-market-status]').textContent=''
   tick=undefined
   updatePrices()
   showHoldings()
   updateSubmit()
  }catch(error){
   if(isOpen()&&request===marketRequest)find('[data-synthetic-market-status]').textContent=error.message
  }
 }
 function showHoldings(){
  if(!market||!book)return
  const holdings=new Map(book.holdings.map(item=>[item.symbol,item.qty]))
  for(const [index,stock] of market.stocks.entries()){
   quoteCards.children[index].querySelector('small').textContent='Fictional price · '+(holdings.get(stock.symbol)||0)+' shares held'
  }
 }
 function updateSubmit(){
  if(orderButton)orderButton.disabled=!market||!book||submitting
 }
 function fillDetails(fill){
  return `${fill.side==='buy'?'Buy':'Sell'} ${fill.qty} at ${money(fill.price)} · ${esc(new Date(fill.processed_at).toLocaleString())}`
 }
 async function loadOrders(){
  if(!signedIn)return
  const request=++bookRequest
  const status=find('[data-synthetic-order-status]')
  try{
   const next=await accountRequest('/synthetic')
   if(!isOpen()||request!==bookRequest)return
   const previous=book
   book=next
   const fills=book.recent_fills
   const oldIds=new Set(previous?.recent_fills.map(fill=>fill.id))
   const newCount=previous?fills.filter(fill=>!oldIds.has(fill.id)).length:0
   status.textContent=newCount?`${newCount} practice ${newCount===1?'order filled':'orders filled'}.`:''
   find('[data-synthetic-cash]').textContent=money(book.cash)+' virtual cash · Pending orders may reserve part of this balance.'
   find('[data-synthetic-fills]').innerHTML=fills.length?`<ul class="synthetic-orders">${fills.map(fill=>`
    <li><div><strong>${esc(fill.symbol)} · ${syntheticOrderTypes[fill.kind]} filled</strong><span>${fillDetails(fill)}</span></div></li>`).join('')}</ul>`:'<p>No fills yet.</p>'
   find('[data-synthetic-orders]').innerHTML=book.orders.length?`<ul class="synthetic-orders">${book.orders.map(order=>`
    <li><div><strong>${esc(order.symbol)} · ${syntheticOrderTypes[order.kind]}</strong>
     <span>${order.side==='buy'?'Buy':'Sell'} ${order.qty} · ${order.state}${order.target?' · Target '+money(order.target):''}</span>
     ${order.state==='filled'?`<span>${fillDetails(order)}</span>`:''}</div>
     ${order.state==='pending'?`<button type="button" class="outline" data-synthetic-cancel="${order.id}">Cancel</button>`:''}</li>`).join('')}</ul>`:'<p>No practice orders yet.</p>'
   showHoldings()
   updateSubmit()
  }catch(error){
   if(isOpen()&&request===bookRequest){
    status.textContent='Could not update orders. '+error.message
    if(!book) {
     find('[data-synthetic-fills]').textContent='Fills unavailable. Try refreshing.'
     find('[data-synthetic-orders]').textContent='Orders unavailable.'
    }
   }
  }
 }
 const refresh=()=>Promise.all([loadMarket(),loadOrders()])
 listen(find('[data-synthetic-refresh]'),'click',refresh)
 listen(chartStock,'change',()=>{
  selected=chartStock.value
  inspected=undefined
  drawChart()
 })
 const inspectPointer=event=>{
  if(event.type==='pointermove'&&event.pointerType==='touch')return
  const left=event.clientX-plot.getBoundingClientRect().left
  readCandle(Math.floor(left*bars.length/plotWidth))
 }
 listen(plot,'pointerdown',inspectPointer)
 listen(plot,'pointermove',inspectPointer)
 listen(plot,'keydown',event=>{
  if(!['ArrowLeft','ArrowRight'].includes(event.key)||!bars.length)return
  event.preventDefault()
  readCandle(inspected-bars[0].minute+(event.key==='ArrowLeft'?-1:1))
 })
 const observer=new ResizeObserver(drawChart)
 observer.observe(chart)
 stopSyntheticTrading=()=>{
  clearTimeout(timer)
  events.abort()
  observer.disconnect()
 }
 function resume(){
  if(!isOpen()||document.hidden)return
  updatePrices()
  if(performance.now()-lastResume<4000)return
  lastResume=performance.now()
  refresh()
 }
 listen(document,'visibilitychange',()=>{
  if(document.hidden)clearTimeout(timer)
  else resume()
 })
 listen(window,'focus',resume)
 listen(window,'pageshow',event=>{if(event.persisted)resume()})
 listen(window,'online',resume)
 if(!signedIn){
  listen(find('[data-synthetic-signin]'),'click',()=>signIn())
  listen(find('[data-synthetic-register]'),'click',()=>signIn(true))
 }else{
  const amount=field('target')
  const updateFields=()=>{
   const kind=field('kind').value
   if(kind==='stop')field('side').value='sell'
   field('side').disabled=kind==='stop'
   amount.closest('label').hidden=kind==='market'
   amount.required=kind!=='market'
  }
  listen(field('kind'),'change',updateFields)
  updateFields()
  let requestId=crypto.randomUUID()
  listen(form,'input',()=>{requestId=crypto.randomUUID()})
  listen(form,'submit',async event=>{
   event.preventDefault()
   if(orderButton.disabled)return
   submitting=true
   updateSubmit()
   const message=find('[data-synthetic-message]')
   message.textContent=''
   try{
    const order=await accountRequest('/synthetic/orders',{
     request_id:requestId,symbol:field('symbol').value,side:field('side').value,
     kind:field('kind').value,qty:Number(field('qty').value),
     target:amount.required?Math.round(Number(amount.value)*100):null
    })
    requestId=crypto.randomUUID()
    if(isOpen()){
     message.textContent=order.state==='filled'?'Practice order filled.':'Practice order queued.'
     await loadOrders()
    }
   }catch(error){message.textContent=error.message}
   finally{submitting=false;updateSubmit()}
  })
  listen(find('[data-synthetic-orders]'),'click',async event=>{
   const button=event.target.closest('[data-synthetic-cancel]')
   if(!button||button.disabled)return
   button.disabled=true
   try{
    await accountRequest('/synthetic/orders/'+button.dataset.syntheticCancel,null,'DELETE')
    if(isOpen())await loadOrders()
   }catch(error){
    find('[data-synthetic-order-status]').textContent=error.message
    button.disabled=false
   }
  })
 }
 lastResume=performance.now()
 await refresh()
}