const {chromium}=require('playwright')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{for(const width of [320,375,1366]){
 const p=await b.newPage({viewport:{width,height:810},isMobile:width<500})
 for(const r of ['dashboard','money','funds']){
 await p.goto('http://127.0.0.1:8765/#'+r)
 await p.waitForSelector('#page>.card')
 await p.waitForTimeout(750)
 console.log(width,r,await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,...[...document.querySelectorAll('#page,.card,.market-scene,.distribution,.marketFoot,.gauge')].filter(e=>e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().right>innerWidth).map(e=>[e.className,e.scrollWidth-e.clientWidth,e.getBoundingClientRect().right])]))
 if(r==='money'&&width<500){await p.locator('#navBreadth').evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await p.waitForTimeout(800);await p.screenshot({path:__dirname+'/glass'+width+'gauge.jpg'})}
 }
 await p.close()
 }}finally{await b.close()}
})()
