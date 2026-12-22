const {chromium}=require('playwright')
;(async()=>{const b=await chromium.launch({channel:'chrome'})
for(const width of [1366,375,920]){const p=await b.newPage({viewport:{width,height:812},reducedMotion:'reduce'})
await p.goto('http://127.0.0.1:8765/#dashboard')
await p.locator('.home-jumps [data-jump=toolkit]').click()
await p.locator('#homeAsk').waitFor()
await p.screenshot({path:'.qa/tools'+width+'.jpg'})
await p.close()}
await b.close()})()
