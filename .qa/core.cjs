const {chromium}=require('playwright'),assert=require('node:assert/strict')
const base=process.env.INVESTIQ_URL||'http://127.0.0.1:8765/'
async function test(b,mobile){
 const width=mobile?375:1366, p=await b.newPage({viewport:{width,height:mobile?812:830},isMobile:mobile,hasTouch:mobile})
 p.setDefaultTimeout(3600)
 let errors=[],passes=0,clicks=0
 p.on('pageerror',e=>errors.push(e.message))
 const l=s=>p.locator(s).first(), click=async s=>{await l(s).click();clicks++},wait=s=>l(s).waitFor(),fill=(s,v)=>l(s).fill(v)
 const go=async r=>{await p.goto(base+'#'+r);await wait('body[data-view="'+(r==='dashboard'?'overview':r)+'"]:not(.landing) #page>*')}
 async function check(name,fn){
 try{await fn();passes++}catch(e){console.log(width,name,e.message.slice(0,490));errors.push(name);await p.keyboard.press('Escape');await p.keyboard.press('Escape')}
 }
 await p.goto(base+'#overview')
 await click('a.launch:visible')
 await wait('#quote .value')
 await check('navigation',async()=>{
 if(mobile){await click('#menuToggle');await click('#rail a[href="#funds"]');await wait('#filter');await click('#mobileNav a[href="#dashboard"]');await wait('#plot');await click('#menuToggle');await click('#railSearch')}
 else await click('#railSearch')
 await fill('#queryAll','zzzzz123');assert.match(await l('#resultsAll').innerText(),/No matching/)
 await fill('#queryAll','122639');await click('#resultsAll [data-code]');await wait('body[data-view=money] #plot')
 await p.keyboard.press('Control+k');await fill('#queryAll','Calculator');await p.keyboard.press('Enter');await wait('#sipOut')
 })
 await check('header',async()=>{await go('dashboard');await click('#sources');await wait('#modal[open]');await click('.modalhead button');await click('#inbox');await wait('body[data-view=alerts]');await click('#account');await wait('.auth-layout')})
 for(const route of ['dashboard','money','chat'])await check(route+' chart',async()=>{
 await go(route);await wait('#quote .value')
 for(const month of [1,3,6,12]){await click('[data-month="'+month+'"]');assert.equal(await l('[data-month="'+month+'"]').getAttribute('aria-pressed'),'true')}
 await click('#chartMode');await click('#chartMode');await l('#plot').hover();await wait('#tip')
 await click('#expandPlot');await fill('#chartQuestion','What is NAV?');await click('.fundname');await fill('#chartSearch','zzzzzzz');assert.match(await l('#chartFunds').innerText(),/No matching/)
 await fill('#chartSearch','122639');await click('#chartFunds button');await wait('#quote .value');assert.equal(await l('#chartQuestion').inputValue(),'What is NAV?')
 await click('#expandPlot');assert.equal(await l('#chartQuestion').isVisible(),false)
 await click('#expandPlot');await p.keyboard.press('Escape');await click('#explainChart');await wait('#messages article')
 })
 await check('watch',async()=>{
 await go('funds');await fill('#filter','zzzzzz');await wait('#funds .empty');await fill('#filter','')
 for(const sort of ['nav','recent','name'])await l('#fundSort').selectOption(sort)
 await fill('#filter','122639');await click('#funds .iconbtn');await click('#funds .company');await wait('#save button[aria-pressed=true]')
 await go('saved');await wait('#funds .company');await p.reload();await wait('#funds .company');await click('#funds .iconbtn');await wait('.emptyPanel');await click('.emptyPanel a');await wait('#filter')
 })
 await check('home controls',async()=>{
 await go('dashboard')
 for(const s of ['#save button','#watch .iconbtn','#movers button:last-child','#movers button:first-child'])await click(s)
 for(const s of ['.promptList button','#fundCategories button','.lesson-grid summary','.home-jumps button'])for(const elem of await p.locator(s).all()){await elem.click();clicks++}
 await click('.dashboard-end button')
 await click('[aria-label="Add a link"]');await wait('#modal[open]');await p.keyboard.press('Escape')
 await click('#speak');if(await l('#modal').isVisible())await p.keyboard.press('Escape')
 })
 await check('floating chat',async()=>{
 await go('dashboard');await l('#quick-lessons').scrollIntoViewIfNeeded();await click('#homeAsk')
 const y=await p.evaluate(()=>scrollY)
 await fill('#quickQuestion','What is NAV?');await click('#sendQuickAsk');await l('#quickMessages article').waitFor({timeout:30000})
 await fill('#quickQuestion','What about SIP?');await click('#sendQuickAsk');await l('#quickMessages article:nth-of-type(2)').waitFor({timeout:30000})
 await click('.modalhead button');assert(Math.abs(y-await p.evaluate(()=>scrollY))<6)
 await p.reload();await wait('#plot');await l('#quick-lessons').scrollIntoViewIfNeeded();await click('#homeAsk');assert.equal(await p.locator('#quickMessages article').count(),2);await click('.modalhead button')
 })
 await check('chart question and retry',async()=>{
 await go('dashboard');await wait('#quote .value');await click('#expandPlot');await fill('#chartQuestion','What is a fund?');await click('.chartAsk button');await l('#messages article').waitFor({timeout:20000})
 await p.route('**/api/fund/*',r=>r.fulfill({status:503,json:{detail:'Temporary outage'}}),{times:1})
 await go('dashboard');await p.reload();await click('#quote button');await wait('#quote .value')
 })
 await check('all dashboard links',async()=>{
 await go('dashboard')
 const links=await p.locator('#page a[href^="#"]').evaluateAll(as=>as.map(a=>a.hash))
 for(const hash of new Set(links)){
 await click('#page a[href="'+hash+'"]');await wait('body[data-view="'+hash.slice(1)+'"] #page>*');await go('dashboard')
 }
 await click('#discoverRows button');await wait('body[data-view=money] #plot')
 await go('dashboard');await click('#practiceLink');await wait('#paperStock')
 })
 await check('paste and review',async()=>{
 await go('dashboard');await click('[aria-label="Add a link"]');await click('#linkForm button')
 assert.match(await l('#linkForm [role=alert]').innerText(),/Enter text/)
 await fill('#linkForm textarea','Monthly SIP 5000');await click('#linkForm button');await wait('body[data-view=analyze] textarea')
 })
 await check('all section links',async()=>{
 for(const parent of ['chat','money','activity','explore']){
 await go(parent)
 const links=await p.locator('#subnav a').evaluateAll(list=>list.map(a=>a.hash))
 for(const hash of links){await click('#subnav a[href="'+hash+'"]');await wait('body[data-view="'+hash.slice(1)+'"] #page>*');assert.equal(await l('#subnav .selected').getAttribute('href'),hash)}
 }
 })
 console.log(width,{clicks,passes,errors});if(errors.length)process.exitCode=1
 await p.context().close()
}
;(async()=>{const b=await chromium.launch({executablePath:process.env.QA_BROWSER});try{await Promise.all([test(b,false),test(b,true)])}finally{await b.close()}})()
