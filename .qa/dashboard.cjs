const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.INVESTIQ_URL||'http://127.0.0.1:8765/'
async function run(browser,width){
 const phone=width<1000
 const p=await browser.newPage({viewport:{width,height:phone?812:860},isMobile:phone,hasTouch:phone})
 p.setDefaultTimeout(8000)
 const errors=[]
 const click=async s=>phone?p.locator(s).tap():p.locator(s).click()
 const settled=()=>p.evaluate(async()=>{
  let stable=0, last=-1
  for(let n=0;n<240&&stable<6;n++){
   await new Promise(resolve=>requestAnimationFrame(resolve))
   stable=scrollY===last?stable+1:0
   last=scrollY
  }
 })
 const layout=async label=>{
  const bad=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('#page > *,#toolkit .kit-glass,.chartSummary,.chart-heading,.breadth,#watch .entry,.discovery-row')].filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+3&&getComputedStyle(x).overflowX==='visible').map(x=>[x.id||x.className||x.nodeName,x.scrollWidth-x.clientWidth]))
  if(bad.length)errors.push([label,'overflow',bad])
 }
 const checkJump=async id=>{
  await settled()
  const metrics=await p.evaluate(id=>{
   const dock=document.querySelector('.jump-dock').getBoundingClientRect()
   const target=document.getElementById(id).getBoundingClientRect()
   return {target:Math.round(target.top),dock:Math.round(dock.bottom),height:innerHeight,bottom:Math.round(document.documentElement.scrollHeight-innerHeight-scrollY)}
  },id)
  if(metrics.target<metrics.dock-2||metrics.target>metrics.height*.65||(metrics.target>metrics.dock+45&&metrics.bottom>2))errors.push([id,'misaligned jump',metrics])
 }
 p.on('pageerror',e=>errors.push(e.message))
 try{
  await p.goto(base+'#dashboard')
  await p.locator('#quote .value').waitFor()
  await layout('dashboard')
  await click('#expandPlot')
  await p.locator('.expanded #chartQuestion').waitFor()
  await settled()
  const rect=await p.locator('.chartcard.expanded').boundingBox()
  if(Math.abs(rect.x)>1||Math.abs(rect.y)>1||Math.abs(rect.width-width)>2||Math.abs(rect.height-p.viewportSize().height)>2)errors.push(['fullscreen',rect])
  await p.locator('#chartQuestion').fill('What is NAV?')
  await click('.chartAsk button')
  await p.locator('#messages article').first().waitFor({timeout:25000})
  assert.match(await p.locator('#messages').innerText(),/What is NAV/)
  await p.goto(base+'#dashboard')
  await p.locator('#quote .value').waitFor()
  for(const id of ['movers','discover','toolkit','disclosed-fees','quick-lessons']){
   await click('.home-jumps [data-jump="'+id+'"]')
   await checkJump(id)
   if(id==='toolkit'){
    const before=await p.evaluate(()=>scrollY)
    await click('#homeAsk')
    await p.locator('#quickQuestion').waitFor()
    await click('.modalhead button')
    await settled()
    if(Math.abs(await p.evaluate(()=>scrollY)-before)>5)errors.push('Ask AI lost position')
   }
  }
  await layout('after scroll')
  await click('[data-jump="content"]')
  await settled()
  if(await p.evaluate(()=>scrollY>3))errors.push('Back to top')
  await p.goto(base+'#toolkit')
  await p.locator('#homeAsk').waitFor()
  await checkJump('toolkit')
  await p.locator('#toolkit .kit-link').last().evaluate(a=>a.scrollIntoView({behavior:'instant',block:'center'}))
  await p.reload()
  await p.locator('#quote .value').waitFor()
  await p.locator('#homeAsk').waitFor()
  await checkJump('toolkit')
  await layout('reload')
  assert.deepEqual(errors,[])
  console.log('PASS',width,'chart expansion and question, jumps, Ask AI, Back to top, toolkit and reload')
 }catch(e){console.error(width,JSON.stringify(errors),e.message.slice(0,350));process.exitCode=1}
 finally{await p.context().close()}
}
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{await Promise.all([375,920,1024,1366].map(w=>run(b,w)))}finally{await b.close()}
})()
