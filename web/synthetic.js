async function syntheticTrading(versionAtOpen) {
 const shell=document.createElement('section')
 shell.className='card full synthetic-market'
 page.replaceChildren(shell)
 shell.innerHTML='<h2>Fictional market</h2><p role="status">Loading practice prices…</p>'
 const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(value/100)
 const isOpen=()=>shell.isConnected&&versionAtOpen===version
 let market,book
 try {
  ;[market,book]=await Promise.all([
   accountRequest('/synthetic/market'),
   profile?accountRequest('/synthetic'):null
  ])
 }catch(error){
  if(isOpen())shell.querySelector('[role="status"]').textContent=error.message
  return
 }
 if(!isOpen())return
 const labels={market:'Market',limit:'Limit',stop:'Stop loss'}
 const stamp=market.heartbeat?new Date(market.heartbeat).toLocaleString():null
 const holdings=new Map(book?.holdings.map(h=>[h.symbol,h.qty]))
 shell.innerHTML=`
  <p class="synthetic-label">SIMULATION · FICTIONAL STOCKS</p>
  <h2>Practice in the fictional market</h2>
  <p>All companies and prices are invented. Trade with virtual cash. Prices follow a repeating exercise and carry no real market information.</p>
  <p>Market orders use the current fictional price. The background worker checks limit and stop-loss orders every 15 minutes, even after you close this page. It checks fictional prices recorded at one-minute intervals after placement.</p>
  <div class="synthetic-toolbar">
   <span>${stamp?'Last background check: '+esc(stamp):'Waiting for the first background check'}</span>
   <button type="button" class="outline" data-synthetic-refresh>Refresh prices and orders</button>
  </div>
  <div class="synthetic-quotes">${market.stocks.map(s=>`
   <article><strong>${esc(s.symbol)}</strong><span>${esc(s.name)}</span>
    <b>${money(s.price)}</b><small>Fictional price${book?' · '+(holdings.get(s.symbol)||0)+' shares held':''}</small>
   </article>`).join('')}</div>
  ${book?`
   <div class="synthetic-panels">
    <section>
     <h3>Place a practice order</h3>
     <p>${money(book.cash)} virtual cash · Pending orders may reserve part of this balance.</p>
     <form data-synthetic-form>
      <label>Fictional stock<select name="symbol">${market.stocks.map(s=>`<option value="${esc(s.symbol)}">${esc(s.symbol)}</option>`).join('')}</select></label>
      <label>Order type<select name="kind"><option value="market">Market</option><option value="limit">Limit</option><option value="stop">Stop loss</option></select></label>
      <label>Side<select name="side"><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
      <label>Shares<input name="qty" type="number" min="1" max="1000" step="1" value="1" required></label>
      <label data-synthetic-target hidden>Target price (₹)<input name="target" type="number" min="0.01" max="1000000" step="0.01"></label>
      <button class="primary" type="submit">Place practice order</button>
      <p data-synthetic-message role="status"></p>
     </form>
    </section>
    <section>
     <h3>Your practice orders</h3>
     <p data-synthetic-cancel-status role="status"></p>
     ${book.orders.length?`<ul class="synthetic-orders">${book.orders.map(o=>`
      <li><div><strong>${esc(o.symbol)} · ${labels[o.kind]}</strong>
      <span>${o.side==='buy'?'Buy':'Sell'} ${o.qty} · ${o.state}${o.target?' · Target '+money(o.target):''}</span>
      ${o.state==='filled'?`<span>Fill ${money(o.price)} · Processed ${esc(new Date(o.processed_at).toLocaleString())}</span>`:''}</div>
      ${o.state==='pending'?`<button type="button" class="outline" data-synthetic-cancel="${o.id}">Cancel</button>`:''}</li>`).join('')}</ul>`:'<p>No practice orders yet.</p>'}
    </section>
   </div>`:`
   <div class="choices"><button class="primary" type="button" data-synthetic-signin>Sign in to practice</button>
    <button class="outline" type="button" data-synthetic-register>Create an account</button></div>`}
 `
 const refresh=()=>syntheticTrading(versionAtOpen)
 shell.querySelector('[data-synthetic-refresh]').onclick=refresh
 if(!book){
  shell.querySelector('[data-synthetic-signin]').onclick=()=>signIn()
  shell.querySelector('[data-synthetic-register]').onclick=()=>signIn(true)
  return
 }
 const form=shell.querySelector('[data-synthetic-form]')
 const field=name=>form.elements.namedItem(name)
 const amount=field('target')
 const updateFields=()=>{
  const kind=field('kind').value
  if(kind==='stop')field('side').value='sell'
  field('side').disabled=kind==='stop'
  amount.closest('label').hidden=kind==='market'
  amount.required=kind!=='market'
 }
 field('kind').onchange=updateFields
 updateFields()
 let requestId=crypto.randomUUID()
 form.oninput=()=>{requestId=crypto.randomUUID()}
 form.onsubmit=async event=>{
  event.preventDefault()
  const button=form.querySelector('button[type="submit"]')
  if(button.disabled)return
  button.disabled=true
  try{
   await accountRequest('/synthetic/orders',{
    request_id:requestId,symbol:field('symbol').value,side:field('side').value,
    kind:field('kind').value,qty:Number(field('qty').value),
    target:amount.required?Math.round(Number(amount.value)*100):null
   })
   if(isOpen())await refresh()
  }catch(error){
   shell.querySelector('[data-synthetic-message]').textContent=error.message
  }finally{button.disabled=false}
 }
 for(const button of shell.querySelectorAll('[data-synthetic-cancel]')){
  button.onclick=async()=>{
   button.disabled=true
   try{
    await accountRequest('/synthetic/orders/'+button.dataset.syntheticCancel,null,'DELETE')
    if(isOpen())await refresh()
   }catch(error){
    shell.querySelector('[data-synthetic-cancel-status]').textContent=error.message
    button.disabled=false
   }
  }
 }
}