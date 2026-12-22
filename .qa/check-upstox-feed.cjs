const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{const b=await chromium.launch({channel:'chrome'})
try{await Promise.all([375,1366].map(async width=>{
 const p=await b.newPage({viewport:{width,height:820},isMobile:width===375,hasTouch:width===375})
 const prices=[]
 p.on('response',async r=>{if(r.url().includes('/api/paper/quote/'))prices.push(await r.json())})
 await p.goto('http://127.0.0.1:8765/?v=35#trading')
 await p.getByText(/Market closed · Upstox/).waitFor()
 await p.locator('#refreshPaper').click()
 await p.getByRole('button',{name:/Refresh quotes/}).waitFor()
 assert.match(await p.locator('#monitorStatus').innerText(),/monitor on · Upstox configured/)
 assert(await p.locator('#paperSubmit').isDisabled());assert.match(await p.locator('#candles .paperBar').innerText(),/Upstox.*Historical/)
 console.log(width,await p.locator('#quoteStatus').innerText(),await p.locator('#paperPrice').innerText(),prices.length)
 assert(prices.length>1&&prices.every(q=>q.source==='Upstox'&&!q.usable))
}))}finally{await b.close()}})()

