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
 let orderTime,highlightedOrder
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
    <div class="synthetic-chart-controls">
     <label>Chart stock <select data-synthetic-chart-stock></select></label>
     <button type="button" class="outline" data-synthetic-live hidden>Back to live</button>
     ${signedIn?'<button type="button" class="outline synthetic-chart-orders-link" data-chart-orders-link>Orders</button>':''}
     <button type="button" class="outline" data-synthetic-expand aria-expanded="false">Full screen</button>
    </div>
   </div>
   <div class="synthetic-chart-workspace">
    <div class="synthetic-chart-display">
     <div class="synthetic-chart-surface">
      <svg role="img" tabindex="0" class="synthetic-chart-plot"></svg>
      <div class="synthetic-drag-surface" aria-label="Editable pending order lines"></div>
     </div>
     <p class="synthetic-ohlc"></p>
     ${signedIn?`<form class="synthetic-target-editor" hidden>
      <strong data-target-edit-label></strong>
      <label>New target price (₹)<input name="amendedTarget" type="number" min="0.01" max="1000000" step="0.01" required></label>
      <button type="submit" class="primary">Save price</button>
      <button type="button" class="outline" data-target-edit-discard>Discard change</button>
      <p data-target-edit-error role="status"></p>
     </form>`:''}
     <small><span class="synthetic-up">▲ Up or flat</span> · <span class="synthetic-down">▼ Down</span> · Times shown in your local timezone</small>
    </div>
    <aside data-chart-ticket hidden aria-label="Chart trading">
     ${signedIn?'':'<p>Sign in to place fictional orders with virtual cash.</p><button type="button" class="primary" data-chart-signin>Sign in to trade</button>'}
    </aside>
    <details class="synthetic-chart-orders" open>
    <summary>Orders on chart <span data-chart-pending-count></span></summary>
     <p data-chart-order-note>Sign in to see your practice orders on the chart.</p>
     <p data-chart-order-status role="status"></p>
     <div data-chart-orders></div>
    </details>
   </div>
  </section>
  <dialog class="synthetic-chart-fullscreen" aria-label="Full-screen fictional candlestick chart"></dialog>
  ${signedIn?`
   <section class="synthetic-fills" aria-label="Recent fills">
    <h3>Recent fills</h3>
    <div data-synthetic-fills>Loading completed orders…</div>
   </section>
   <div class="synthetic-panels">
    <section class="synthetic-ticket">
     <h3>Place a practice order</h3>
     <p data-synthetic-cash>Loading virtual balance…</p>
     <div class="synthetic-order-shortcuts" aria-label="Chart order shortcuts">
      <button type="button" class="outline" data-order-mode="buy">Buy</button>
      <button type="button" class="outline" data-order-mode="sell">Sell</button>
      <button type="button" class="outline" data-order-mode="limit">Limit</button>
      <button type="button" class="outline" data-order-mode="stop">Stop loss</button>
     </div>
     <form data-synthetic-form>
      <label>Fictional stock<select name="symbol" required></select></label>
      <label>Order type<select name="kind"><option value="market">Market</option><option value="limit">Limit</option><option value="stop">Stop loss</option></select></label>
      <label>Side<select name="side"><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
      <label>Shares<input name="qty" type="number" min="1" max="1000" step="1" value="1" required></label>
      <label data-synthetic-target hidden>Target price (₹)<input name="target" type="number" min="0.01" max="1000000" step="0.01"></label>
      <button type="button" class="outline synthetic-use-candle" hidden>Use selected candle close</button>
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
 const dragSurface=find('.synthetic-drag-surface')
 const editor=find('.synthetic-target-editor')
 const newTarget=editor?.elements.namedItem('amendedTarget')
 const chartStock=find('[data-synthetic-chart-stock]')
 const dialog=find('.synthetic-chart-fullscreen')
 const expand=find('[data-synthetic-expand]'),live=find('[data-synthetic-live]')
 const chartOrderSummary=find('.synthetic-chart-orders summary')
 const chartHome=document.createComment('Inline chart position')
 chart.before(chartHome)
 const ticket=find('.synthetic-ticket'),chartTicket=find('[data-chart-ticket]')
 const ticketHome=document.createComment('Inline order ticket position')
 ticket?.before(ticketHome)
 const form=find('[data-synthetic-form]')
 const money=syntheticAmount
 let book,submitting=false,bars=[],plotWidth=0
 let drag,scale,edit,savingTarget=false
 const cancelling=new Set()
 const quoteCards=find('.synthetic-quotes')
 const orderButton=form?.querySelector('button[type="submit"]')
 const field=name=>form.elements.namedItem(name)
 const options=stocks=>stocks.map(s=>`<option value="${esc(s.symbol)}">${esc(s.symbol)}</option>`).join('')
 const time=minute=>syntheticTime.format(new Date(minute*60000))
 const orderType=order=>order.kind==='market'?order.side:order.kind
 const orderName=order=>order.kind==='market'?(order.side==='buy'?'Buy':'Sell'):syntheticOrderTypes[order.kind]
 const markerLabel=order=>({buy:'B',sell:'S',limit:'L',stop:'SL'})[orderType(order)]
 function cancelButton(order){
  const action=`Cancel ${orderName(order).toLowerCase()} ${order.side} for ${order.symbol}`
  return `<button type="button" class="outline" aria-label="${esc(action)}" data-synthetic-cancel="${order.id}" ${cancelling.has(order.id)?'disabled':''}>${cancelling.has(order.id)?'Cancelling…':'Cancel'}</button>`
 }
 function chartOrders(){
  const orders=new Map()
  for(const fill of book?.recent_fills||[]){
   if(fill.symbol===selected)orders.set(fill.id,{...fill,state:'filled'})
  }
  for(const order of book?.orders||[]){
   if(order.symbol===selected&&order.state!=='cancelled')orders.set(order.id,order)
  }
  return [...orders.values()]
 }
 function showChartOrders(){
  const orders=chartOrders()
  const count=orders.filter(order=>order.state==='pending').length
  find('[data-chart-pending-count]').textContent=count?`· ${count} pending`:''
  if(signedIn)find('[data-chart-orders-link]').textContent=count?`Orders (${count})`:'Orders'
  find('[data-chart-order-note]').textContent=book
   ?orders.length?'Select a fill to jump to its candle. Drag a pending line in full screen to edit its target.':'No orders for this stock yet.'
   :'Sign in to see your practice orders on the chart.'
  find('[data-chart-orders]').innerHTML=orders.map(order=>{
   const text=order.state==='filled'?fillDetails(order):
    `${order.side==='buy'?'Buy':'Sell'} ${order.qty} · Target ${money(order.target)}`
   const detail=`<b class="synthetic-marker-key ${orderType(order)}">${markerLabel(order)}</b><span><strong>${orderName(order)} · ${order.state}</strong><br>${text}</span>`
   return order.state==='filled'
    ?`<button type="button" class="outline" data-chart-order="${order.id}">${detail}</button>`
    :`<div class="synthetic-marker-detail" data-chart-pending="${order.id}">${detail}<button type="button" class="outline synthetic-edit-price" data-edit-target="${order.id}">Edit price</button>${cancelButton(order)}</div>`
  }).join('')
 }
 function readCandle(index){
  const candle=bars[Math.max(0,Math.min(bars.length-1,index))]
  if(!candle)return
  inspected=candle.minute
  find('.synthetic-ohlc').textContent=`${time(candle.minute)} · Open ${money(candle.open)} · High ${money(candle.high)} · Low ${money(candle.low)} · Close ${money(candle.close)}`
  plot.querySelectorAll('[data-candle-minute]').forEach(el=>el.classList.toggle('selected',Number(el.dataset.candleMinute)===inspected))
 }
 function drawChart(){
  if(!market||!isOpen()||tick===undefined||drag)return
  const stock=market.stocks.find(s=>s.symbol===selected)
  if(!stock)return
  const end=orderTime===undefined?tick:Math.min(tick,orderTime+8)
  bars=syntheticCandles(stock.cycle,end)
  const width=Math.max(220,Math.floor(plot.clientWidth))
  const height=Math.max(180,Math.floor(plot.clientHeight)),right=64,span=width-right
  plotWidth=span
  const dx=span/bars.length,w=Math.min(24,dx*.62)
  const floor=Math.min(...bars.map(b=>b.low)),ceiling=Math.max(...bars.map(b=>b.high))
  const padding=Math.max(100,Math.round((ceiling-floor)*.12))
  const low=Math.max(1,floor-padding),high=ceiling+padding
  const topEdge=21,bottomEdge=height-32
  const y=value=>topEdge+(bottomEdge-topEdge)*(high-value)/(high-low||1)
  scale={low,high,topEdge,bottomEdge,width,height,span}
  const guides=Array.from({length:4},(_,i)=>{
   const value=high-i*(high-low)/3,top=y(value)
   return `<path class="synthetic-grid" d="M0 ${top}H${span}"/><text x="${span+6}" y="${top+4}">${(value/100).toFixed(2)}</text>`
  }).join('')
  const candles=bars.map(({minute,open,high,low,close},i)=>{
   const x=dx*(i+.5)
   return `<g data-candle-minute="${minute}" class="${close>=open?'synthetic-up':'synthetic-down'}">
    <rect class="synthetic-cursor" x="${x-dx/2}" y="${topEdge-3}" width="${dx}" height="${bottomEdge-topEdge+6}"/>
    <path d="M${x} ${y(high)}V${y(low)}"/>
    <rect class="synthetic-body" x="${x-w/2}" y="${Math.min(y(open),y(close))}" width="${w}" height="${Math.max(1.5,Math.abs(y(open)-y(close)))}"/>
   </g>`
  }).join('')
  plot.setAttribute('viewBox',`0 0 ${width} ${height}`)
  plot.setAttribute('aria-label',`${stock.symbol} fictional candlestick chart. Use Left and Right arrows to inspect candles.`)
  const overlaps=new Map()
  const orders=chartOrders()
  const pending=orderTime===undefined?orders.filter(order=>order.state==='pending'):[]
  const targets=pending.map((order,index)=>{
   const bounded=Math.max(low,Math.min(high,order.target))
   const position=y(bounded)
   const x=(span-20)*(index+.5)/pending.length+10
   return `<g class="synthetic-order-marker ${orderType(order)}" data-marker-order="${order.id}" data-marker-state="pending">
    <title>${orderName(order)} ${order.side} pending at ${money(order.target)}${order.target!==bounded?' (outside chart range)':''}</title>
    <path class="synthetic-target-line" d="M0 ${position}H${span}"/>
    ${dialog.open?'':`<rect class="synthetic-pending-tag" x="${x-9}" y="${position-8}" width="18" height="16" rx="4"/>
    <text x="${x}" y="${position+3.6}" text-anchor="middle">${markerLabel(order)}</text>`}
   </g>`
  }).join('')
  // Keep a full-width drag area for isolated levels and split it when levels overlap.
  const levels=pending.map(order=>({order,position:y(Math.max(low,Math.min(high,order.target)))}))
   .sort((a,b)=>a.position-b.position)
  const clusters=[]
  for(const level of levels){
   const cluster=clusters.at(-1)
   if(!cluster||level.position-cluster.at(-1).position>=36)clusters.push([level])
   else cluster.push(level)
  }
  dragSurface.innerHTML=dialog.open?clusters.map(cluster=>cluster.map(({order,position},index)=>{
    const left=span*index/cluster.length,width=span/cluster.length
    const label=`Edit ${orderName(order).toLowerCase()} ${order.side} target at ${money(order.target)}`
    return `<button type="button" class="synthetic-drag-handle ${orderType(order)}" data-drag-target="${order.id}"
     aria-label="${esc(label)}" style="left:${left}px;width:${width}px;top:${position}px">
     <span>${markerLabel(order)} ${money(order.target)}</span></button>`
   }).join('')).join(''):''
  const fills=orders.filter(order=>order.state==='filled'&&order.fill_tick>=bars[0].minute&&order.fill_tick<=end).map(order=>{
   const x=dx*(order.fill_tick-bars[0].minute+.5),position=y(order.price)
   const key=`${order.fill_tick}:${order.price}`
   const offset=overlaps.get(key)||0
   overlaps.set(key,offset+1)
   const badgeY=Math.max(11,Math.min(height-40,position+(position<height/2?1:-1)*(16+offset*19)))
   return `<g class="synthetic-order-marker ${orderType(order)} ${highlightedOrder===order.id?'active':''}" data-marker-order="${order.id}" data-marker-state="filled">
    <title>${orderName(order)} ${order.side} filled at ${money(order.price)}</title>
    <path d="M${x} ${position}V${badgeY}"/><circle cx="${x}" cy="${position}" r="3"/>
    <rect x="${x-9}" y="${badgeY-8}" width="18" height="16" rx="4"/>
    <text x="${x}" y="${badgeY+3.6}" text-anchor="middle">${markerLabel(order)}</text>
   </g>`
  }).join('')
  plot.innerHTML=guides+candles+targets+fills+`<text x="0" y="${height-7}">${time(bars[0].minute)}</text>
   <text x="${span/2}" y="${height-7}" text-anchor="middle">${time(bars[9].minute)}</text>
   <text x="${span}" y="${height-7}" text-anchor="end">${time(end)}</text>`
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
   showChartOrders()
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
     ${order.state==='pending'?cancelButton(order):''}</li>`).join('')}</ul>`:'<p>No practice orders yet.</p>'
   showHoldings()
   showChartOrders()
   drawChart()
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
 function selectChartStock(symbol){
  discardTargetEdit()
  selected=chartStock.value=symbol
  if(form&&field('symbol').value!==symbol){
   field('symbol').value=symbol
   form.dispatchEvent(new Event('input'))
  }
  resumeLiveChart()
  showChartOrders()
 }
 listen(chartStock,'change',()=>selectChartStock(chartStock.value))
 function resumeLiveChart(){
  orderTime=highlightedOrder=inspected=undefined
  live.hidden=true
  drawChart()
 }
 listen(live,'click',()=>{
  resumeLiveChart()
  plot.focus()
 })
 listen(find('[data-chart-orders]'),'click',event=>{
  const editButton=event.target.closest('[data-edit-target]')
  if(editButton){
   const order=chartOrders().find(order=>order.id===Number(editButton.dataset.editTarget))
   if(order)openTargetEditor(order,order.target,editButton)
   return
  }
  const row=event.target.closest('[data-chart-order]')
  if(!row)return
  const order=chartOrders().find(order=>order.id===Number(row.dataset.chartOrder))
  if(!order||order.fill_tick==null)return
  orderTime=inspected=order.fill_tick
  highlightedOrder=order.id
  live.hidden=false
  drawChart()
  plot.focus()
 })
 function restoreChart(){
  discardTargetEdit()
  if(ticket)ticketHome.after(ticket)
  chartTicket.hidden=true
  chartHome.after(chart)
  expand.textContent='Full screen'
  expand.setAttribute('aria-expanded','false')
  document.body.classList.remove('synthetic-chart-expanded')
 }
 listen(expand,'click',()=>{
  if(dialog.open){dialog.close();return}
  dialog.append(chart)
  if(ticket)chartTicket.append(ticket)
  chartTicket.hidden=false
  expand.textContent='Exit full screen'
  expand.setAttribute('aria-expanded','true')
  dialog.showModal()
  document.body.classList.add('synthetic-chart-expanded')
  expand.focus({preventScroll:true})
  drawChart()
 })
 listen(dialog,'close',()=>{
  restoreChart()
  drawChart()
  expand.focus({preventScroll:true})
 })
 function discardTargetEdit(){
  drag=edit=undefined
  if(editor)editor.hidden=true
 }
 function openTargetEditor(order,target,control){
  if(!editor||!dialog.open||savingTarget||order.state!=='pending'||cancelling.has(order.id))return
  edit={id:order.id,original:order.target,control}
  find('[data-target-edit-label]').textContent=`${order.symbol} ${orderName(order)} · Current ${money(order.target)}`
  find('[data-target-edit-error]').textContent=''
  newTarget.value=(target/100).toFixed(2)
  editor.hidden=false
  editor.querySelector('[type="submit"]').focus()
 }
 function startDrag(event){
  const handle=event.target.closest('[data-drag-target]')
  if(!handle||drag||!event.isPrimary||event.button!==0||savingTarget)return
  const order=chartOrders().find(order=>order.id===Number(handle.dataset.dragTarget))
  if(!order||cancelling.has(order.id))return
  event.preventDefault()
  const rect=plot.getBoundingClientRect()
  drag={order,handle,scale,rect,pointer:event.pointerId,start:event.clientY,target:order.target,moved:false}
  handle.setPointerCapture(event.pointerId)
 }
 function moveDrag(event){
  if(!drag||drag.pointer!==event.pointerId)return
  if(!drag.moved&&Math.abs(event.clientY-drag.start)<4)return
  event.preventDefault()
  drag.moved=true
  const {height,topEdge,bottomEdge,high,low}=drag.scale
  const position=(event.clientY-drag.rect.top)*height/drag.rect.height
  const y=Math.max(topEdge,Math.min(bottomEdge,position))
  drag.target=Math.round(high-(y-topEdge)*(high-low)/(bottomEdge-topEdge))
  drag.handle.style.top=y+'px'
  drag.handle.classList.add('is-dragging')
  drag.handle.querySelector('span').textContent=markerLabel(drag.order)+' '+money(drag.target)
 }
 function endDrag(event){
  if(!drag||drag.pointer!==event.pointerId)return
  const current=drag
  drag=undefined
  drawChart()
  if(event.type==='pointerup')openTargetEditor(current.order,current.target,current.handle)
 }
 listen(dragSurface,'pointerdown',startDrag)
 listen(dragSurface,'pointermove',moveDrag)
 listen(dragSurface,'pointerup',endDrag)
 listen(dragSurface,'pointercancel',endDrag)
 listen(dragSurface,'lostpointercapture',endDrag)
 listen(dragSurface,'click',event=>{
  if(event.detail!==0)return
  const handle=event.target.closest('[data-drag-target]')
  const order=handle&&chartOrders().find(order=>order.id===Number(handle.dataset.dragTarget))
  if(order)openTargetEditor(order,order.target,handle)
 })
 if(editor){
  function closeEditor(){
   const control=edit?.control
   discardTargetEdit()
   if(control?.isConnected)control.focus({preventScroll:true})
   else plot.focus({preventScroll:true})
  }
  listen(find('[data-target-edit-discard]'),'click',closeEditor)
  listen(editor,'submit',async event=>{
   event.preventDefault()
   if(!edit||savingTarget)return
   const draft=edit
   const target=Math.round(Number(newTarget.value)*100)
   const submit=editor.querySelector('[type="submit"]')
   const errorMessage=find('[data-target-edit-error]')
   savingTarget=true
   submit.disabled=true
   errorMessage.textContent=''
   try{
    await accountRequest('/synthetic/orders/'+draft.id,{target,expected_target:draft.original},'PATCH')
    if(isOpen())await loadOrders()
    if(edit===draft)closeEditor()
    if(isOpen())find('[data-chart-order-status]').textContent='Practice order price updated.'
   }catch(error){
    if(error.status===409&&isOpen()){
     if(edit===draft)closeEditor()
     await loadOrders()
     find('[data-chart-order-status]').textContent=error.message
    }else if(edit===draft)errorMessage.textContent=error.message
   }finally{
    savingTarget=false
    submit.disabled=false
   }
  })
 }
 if(signedIn)listen(find('[data-chart-orders-link]'),'click',()=>{
  chartOrderSummary.parentElement.open=true
  chartOrderSummary.focus()
 })
 listen(plot,'click',event=>{
  const marker=event.target.closest('[data-marker-state="pending"]')
  if(!marker||!dialog.open)return
  const row=find(`[data-chart-pending="${marker.dataset.markerOrder}"]`)
  if(row){
   row.closest('details').open=true
   row.querySelector('button').focus()
  }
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
 observer.observe(plot)
 stopSyntheticTrading=()=>{
  clearTimeout(timer)
  if(dialog.open)dialog.close()
  restoreChart()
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
  listen(find('[data-chart-signin]'),'click',()=>{
   dialog.close()
   signIn()
  })
  listen(find('[data-synthetic-signin]'),'click',()=>signIn())
  listen(find('[data-synthetic-register]'),'click',()=>signIn(true))
 }else{
  const amount=field('target')
  const useCandle=form.querySelector('.synthetic-use-candle')
  const shortcuts=[...ticket.querySelectorAll('[data-order-mode]')]
  const updateFields=()=>{
   const kind=field('kind').value
   if(kind==='stop')field('side').value='sell'
   field('side').disabled=kind==='stop'
   amount.closest('label').hidden=kind==='market'
   amount.required=kind!=='market'
   useCandle.hidden=kind==='market'
   const mode=kind==='market'?field('side').value:kind
   shortcuts.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.orderMode===mode)))
  }
  listen(field('kind'),'change',updateFields)
  listen(field('side'),'change',updateFields)
  listen(field('symbol'),'change',()=>selectChartStock(field('symbol').value))
  updateFields()
  let requestId=crypto.randomUUID()
  listen(form,'input',()=>{requestId=crypto.randomUUID()})
  for(const button of shortcuts){
   listen(button,'click',()=>{
    const mode=button.dataset.orderMode
    field('kind').value=mode==='buy'||mode==='sell'?'market':mode
    if(mode==='buy'||mode==='sell')field('side').value=mode
    else if(mode==='limit')field('side').value='buy'
    updateFields()
    form.dispatchEvent(new Event('input'))
    ;(amount.required?amount:field('qty')).focus()
   })
  }
  listen(useCandle,'click',()=>{
   const candle=bars.find(item=>item.minute===inspected)
   if(!candle)return
   amount.value=(candle.close/100).toFixed(2)
   form.dispatchEvent(new Event('input'))
   amount.focus()
  })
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
     if(dialog.open)resumeLiveChart()
     await loadOrders()
    }
   }catch(error){message.textContent=error.message}
   finally{submitting=false;updateSubmit()}
  })
  listen(shell,'click',async event=>{
   const button=event.target.closest('[data-synthetic-cancel]')
   if(!button||button.disabled)return
   const id=Number(button.dataset.syntheticCancel)
   if(cancelling.has(id))return
   cancelling.add(id)
   button.disabled=true
   const cancelledFromChart=dialog.open
   const status=find(cancelledFromChart?'[data-chart-order-status]':'[data-synthetic-order-status]')
   status.textContent='Cancelling practice order…'
   try{
    await accountRequest('/synthetic/orders/'+id,null,'DELETE')
    if(isOpen()){
     await loadOrders()
     status.textContent='Practice order cancelled.'
     if(cancelledFromChart&&dialog.open&&document.activeElement===dialog)chartOrderSummary.focus({preventScroll:true})
    }
   }catch(error){
    if(isOpen()&&error.status===409)await loadOrders()
    status.textContent=error.message
   }finally{
    cancelling.delete(id)
    shell.querySelectorAll(`[data-synthetic-cancel="${id}"]`).forEach(control=>{
     control.disabled=false
     control.textContent='Cancel'
    })
   }
  })
 }
 lastResume=performance.now()
 await refresh()
}
