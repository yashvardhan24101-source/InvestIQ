const {chromium}=require('playwright')
const routes='money funds saved chat analyze compare claim xray history costs explore decisions practice tools learn activity resolve calendar journal library alerts register signin trading'.split(' ')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{await Promise.all([320,390,1024,1440].map(async width=>{
 const p=await b.newPage({viewport:{width,height:780},isMobile:width<500,hasTouch:width<500,reducedMotion:width===1024?'reduce':'no-preference'})
 p.setDefaultTimeout(16000)
 p.on('pageerror',e=>{console.log(width,e.message);process.exitCode=1})
 for(const r of routes){
 await p.goto('http://127.0.0.1:8765/?v=32#'+r)
 await p.waitForSelector('body[data-view="'+r+'"] #page>*',{state:'visible'})
 await p.waitForTimeout(130)
 const report=await p.evaluate(()=>{
 let cards=[...document.querySelectorAll('#page>*')]
 const overflow=[...document.querySelectorAll('#page button,#page a,#page h2,#page label,#page .row,#subnav a')].filter(e=>e.clientWidth>0&&e.scrollWidth-e.clientWidth>4&&getComputedStyle(e).textOverflow!=='ellipsis'&&getComputedStyle(e).overflowX!=='auto').map(e=>e.outerHTML.slice(0,56))
 const sel=document.querySelector('#subnav a.selected')?.getBoundingClientRect();const delta=(sel&&(sel.x<0||sel.right>innerWidth))?999:document.documentElement.scrollWidth-innerWidth
 const animation=document.getAnimations().filter(a=>a.effect?.target?.closest('#page')&&a.constructor.name==='Animation').length
 window.scrollTo({top:document.body.scrollHeight,behavior:'instant'})
 return {delta,overflow,animation,panels:cards.map(e=>e.className).join(',')}
 })
 await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))))
 const bad=await p.evaluate(()=>scrollY>110&&!document.body.classList.contains('workspace-scrolled'))
 if(width===1440)console.log(r,report.animation)
 if(bad||report.delta>0||report.overflow.length||width===1024&&report.animation)console.log('inspect',width,r,bad,report.delta,report.overflow.slice(0,2))
 }
 await p.close()
 }))}finally{await b.close()}
})()

