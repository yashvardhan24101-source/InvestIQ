const {chromium}=require('playwright')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{await Promise.all([375,920,1024,1366].map(async width=>{
 const p=await b.newPage({viewport:{width,height:830},isMobile:width===375,hasTouch:width===375,reducedMotion:'reduce'})
 p.setDefaultTimeout(5000)
 p.on('pageerror',e=>console.log(width,e.message))
 for(let route of 'money funds saved dashboard chat analyze compare claim xray history costs explore decisions practice tools learn activity resolve calendar journal library alerts register signin trading'.split(' ')){
 await p.goto('http://127.0.0.1:8765/#'+route)
 try{await p.waitForSelector('body[data-view="'+(route==='dashboard'?'overview':route)+'"] #page>*',{state:'attached'})}catch{console.log(width,route,'missing');continue}
 await p.waitForTimeout(180)
 const err=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('#page,.card,.headline,.entry,.catalogBar')].filter(e=>e.scrollWidth-e.clientWidth>4).map(e=>[e.className,e.scrollWidth-e.clientWidth]).slice(0,3))
 if(err.length)console.log(width,route,err)
 if(width===375||width===1366||route==='money')await p.screenshot({path:__dirname+'/glass'+width+route+'.jpg',quality:72})
 }
 await p.close()
 }))}finally{await b.close()}
})()

