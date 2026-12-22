const {chromium}=require("playwright")
;(async()=>{
 const b=await chromium.launch({channel:"chrome"})
 try{await Promise.all([375,1366,920,320].map(async width=>{
 const p=await b.newPage({viewport:{width,height:812},isMobile:width<500,hasTouch:width<500,reducedMotion:"reduce"})
 for(let route of ["chat","analyze","compare","claim","xray","money","funds","saved"]){
 await p.goto("http://127.0.0.1:8765/#"+route)
 await p.locator("body[data-view="+route+"] #page .card").first().waitFor()
 if(!await p.locator('link[href*="research-glass"]').count())await p.addStyleTag({path:"web/research-glass.css"})
 if(route==="xray"){await p.locator("#demo").click();await p.waitForSelector("#summary .value")}
 if(route==="compare")await p.locator("#samplePair").click()
 if(route==="claim"){await p.locator("#claim").fill("Guaranteed profit");await p.locator("#runClaim").click()}
 await p.screenshot({fullPage:true,path:".qa/research-"+route+width+".jpg"})
 console.log(width,route,await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll('#page>.card,#matched,.two>div')].filter(x=>x.scrollWidth-x.clientWidth>2).map(x=>x.id||x.className)]))
 }
 }))}finally{await b.close()}
})()

