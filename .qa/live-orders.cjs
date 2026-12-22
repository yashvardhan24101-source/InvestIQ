const {chromium}=require('playwright'),assert=require('node:assert/strict')
const base=process.argv[2]
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(base)&&!base.endsWith(':8765'))
async function run(browser,width){
 const ctx=await browser.newContext({viewport:{width,height:812},hasTouch:width===375,isMobile:width===375})
 const p=await ctx.newPage()
 p.setDefaultTimeout(30000)
 await p.goto(base+'/#overview')
 await p.locator('a.launch').first().click()
 await p.locator('#practiceLink').click()
 await p.waitForSelector('#quoteStatus[data-live=true]')
 if(!process.env.IQ_REPLAY_DIR){
  assert.match(await p.locator('#quoteStatus').innerText(),/Upstox/)
  assert.match(await p.locator('#candles').innerText(),/Upstox.*(Intraday|Forming)/)
  assert.match(await p.locator('#monitorStatus').innerText(),/monitor on/)
  console.log(width,await p.locator('#candles .paperBar').innerText(),await p.locator('#barReadout').innerText())
 }
 const ticker=await p.locator('#paperStock').inputValue()
 console.log(width,await p.locator('#quoteStatus').innerText())
 async function send(){
  const response=p.waitForResponse(r=>r.url().endsWith('/api/account/paper')&&r.request().postDataJSON().action==='place')
  await p.locator('#paperSubmit').click()
  const result=await (await response).json()
  assert(result.book,result.detail)
  return result
 }
 const buy=await send()
 assert(buy.filled)
 const ref=buy.book.trades[0].price
 await p.locator('[data-stop="'+ticker+'"]').click()
 await p.locator('#paperTarget').fill(((ref-1)/100).toFixed(2))
 const stop=await send()
 assert(!stop.filled)
 await p.locator('.paperSides button').first().click()
 await p.locator('#paperType').selectOption('Limit')
 await p.locator('#paperTarget').fill(((ref-1)/100).toFixed(2))
 const limit=await send()
 assert.equal(limit.book.orders.length,2)
 await p.close()
 const closed=Math.floor(Date.now()/1000)
 if(process.env.IQ_REPLAY_DIR)require('node:fs').writeFileSync(require('node:path').join(process.env.IQ_REPLAY_DIR,width+'.closed'),'')
 console.log(width,'closed simulator, pending orders at',(ref-1)/100)
 for(let i=0;i<20;i++){
  await new Promise(r=>setTimeout(r,6000))
  const res=await ctx.request.post(base+'/api/account/paper',{headers:{'X-InvestIQ-User':'guest'},data:{action:'sync'}})
  const {book}=await res.json()
  if(!book.orders.length){
   assert.equal(book.trades.length,3)
   if(process.env.IQ_REPLAY_DIR)for(const trade of book.trades.slice(0,2)){
    assert.equal(trade.price,Number(process.env.IQ_REPLAY_FILL))
    assert.equal(trade.ts,Number(process.env.IQ_REPLAY_TS))
    assert.equal(trade.filledAt,trade.ts)
   }
   assert.deepEqual(book.trades.slice(0,2).map(t=>t.type).sort(),['Limit','Stop loss'])
   for(const t of book.trades.slice(0,2)){
    assert(t.price<=t.target&&t.ts<=t.filledAt&&t.filledAt-t.ts<=60)
    if(!process.env.IQ_REPLAY_DIR)assert(t.filledAt>=closed)
   }
   console.log(width,book.trades.map(t=>[t.type,t.price/100,new Date(t.filledAt*1000).toISOString()]))
   const reopened=await ctx.newPage()
   await reopened.goto(base+'/#trading')
   await reopened.waitForSelector('#paperHistory div')
   assert.match(await reopened.locator('#paperHistory').innerText(),/Stop loss/)
   assert.match(await reopened.locator('#paperHistory').innerText(),/Limit/)
   return
  }
 }
 throw Error('Price trigger not observed in time')
}
;(async()=>{const b=await chromium.launch({channel:'chrome'});try{await Promise.all([375,1366].map(w=>run(b,w)))}finally{await b.close()}})()
