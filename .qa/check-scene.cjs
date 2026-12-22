const {chromium}=require('playwright')
;(async()=>{const b=await chromium.launch({channel:'chrome'})
for(const width of [1366,375,920,1024]){const p=await b.newPage({viewport:{width,height:849},reducedMotion:'reduce'})
await p.goto('http://127.0.0.1:8765/#dashboard')
await p.locator('#quote .value').waitFor()
await p.screenshot({path:'.qa/dash'+width+'.jpg'})
if(width===920)for(const id of ['movers','disclosed-fees']){await p.locator('.home-jumps [data-jump="'+id+'"]').click();await p.locator('#homeAsk').waitFor();await p.screenshot({path:'.qa/dash'+id+'.jpg'})}
await p.close()}
await b.close()})()
