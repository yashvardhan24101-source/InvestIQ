const {chromium}=require('playwright'), assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{await Promise.all(['reduce','no-preference'].map(async reducedMotion=>{
 const p=await b.newPage({viewport:{width:375,height:765},reducedMotion})
 p.setDefaultTimeout(15000)
 await p.goto('http://127.0.0.1:8765/?v=31#money')
 await p.waitForSelector('#navBreadth .distribution')
 for(let m of [1,3,6,12]){
 await p.locator('[data-month="'+m+'"]').click()
 await p.waitForFunction(t=>document.querySelector('#navBreadth .exchange').textContent===t,m===12?'1Y':m+'M')
 const nums=await p.locator('#navBreadth .distribution strong').allTextContents()
 const sum=nums.reduce((a,n)=>a+Number(n),0)
 assert.equal(parseInt(await p.locator('#navBreadth .marketFoot').innerText()),sum)
 assert.equal(parseInt(await p.locator('#navBreadth .gauge strong').innerText()),Math.round(100*nums[0]/sum))
 }
 await p.locator('#navBreadth').evaluate(el=>el.scrollIntoView({behavior:'instant',block:'center'}))
 await p.waitForSelector('body.workspace-scrolled')
 const motion=await p.evaluate(()=>[document.body.style.getPropertyValue('--scene-drift'),document.querySelector('#navBreadth').getAnimations().length])
 assert.equal(motion[0]==='0px',reducedMotion==='reduce')
 console.log(reducedMotion,motion)
 await p.goto('http://127.0.0.1:8765/?v=31#dashboard')
 await p.waitForSelector('.market-scene')
 assert.equal(await p.evaluate(()=>document.body.style.getPropertyValue('--scene-drift')),'')
 }))}finally{await b.close()}
})()

