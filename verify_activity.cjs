// Run against the local app with playwright installed. Account writes are mocked.
const {chromium}=require('./.qa/node_modules/playwright'), assert=require('node:assert/strict')
async function check(browser,width){
 const p=await browser.newPage({viewport:{width,height:width>500?860:812},isMobile:width<500,hasTouch:width<500})
 p.setDefaultTimeout(4000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',msg=>{if(msg.type()==='error')console.log(width,msg.text().slice(0,128))})
 let account=null
 const demo={id:42,name:'Demo',watches:[{code:'122639',fund:'Test Fund',last_fee:1}],alerts:[],library:[],activity:{}}
 await p.route('**/api/account**',route=>{
  const req=route.request(),url=new URL(req.url()).pathname
  if(url.endsWith('/account'))return route.fulfill({json:account})
  if(url.endsWith('/providers'))return route.fulfill({json:{google:false,x:false}})
  if(url.endsWith('/logout'))account=null
  if(url.includes('/session/'))account=demo
  if(url.endsWith('/library')){
   demo.library.push({...req.postDataJSON(),id:demo.library.length+1,saved:1700000000})
  }
  if(url.includes('/library/')){
   const id=Number(url.split('/').pop())
   if(req.method()==='DELETE')demo.library=demo.library.filter(x=>x.id!==id)
   else return route.fulfill({json:demo.library.find(x=>x.id===id).content})
  }
  if(url.endsWith('/watch'))Object.assign(demo.watches[0],req.postDataJSON())
  return route.fulfill({json:{}})
 })
 const click=s=>p.locator(s).click(), fill=(s,v)=>p.fill(s,v), select=(s,v)=>p.selectOption(s,v)
 const btn=name=>p.getByRole('button',{name,exact:true}).first().click()
 const go=async hash=>{await p.goto('http://127.0.0.1:8765/#'+hash);await p.waitForSelector('body[data-view='+hash+']');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))}
 await p.goto('http://127.0.0.1:8765/#overview')
 await p.getByRole('link',{name:/Launch app/}).first().click()
 await p.waitForSelector('#expandPlot')
 await click('#account')
 assert.equal(await p.getAttribute('#leaveAuth','href'),'#dashboard')
 await click('#leaveAuth')
 await go('calendar')
 await btn('Add a date');await fill('#newDate [name=title]','Demo date');await select('#newDate select','Goal review');await btn('Save date')
 await btn('Mark done');await btn('Reopen');await btn('Delete')
 await go('journal');await fill('#note [name=title]','My decision');await fill('#note textarea','Review costs');await btn('Save reflection');await btn('Review outcome');await fill('#reviewNote textarea','Done');await btn('Save review');await btn('Set review date');await btn('Save date');await btn('Delete')
 await go('journal');await btn('Delete')
 await go('resolve');await btn('New check');await select('#step select','Other')
 for(let i=0;i<3;i++)await btn('Continue')
 await fill('#step input','1234');await btn('Back');await btn('Continue')
 assert.equal(await p.inputValue('#step input'),'1234')
 await fill('#step input','1234');await btn('Continue');await select('#step select','Debit confirmed');await btn('Continue');await btn('Investigate')
 await btn('Draft request');await btn('Save draft to timeline');await fill('#reply textarea','Waiting');await btn('Add to timeline');await btn('Confirm resolved');await btn('Reopen');await btn('Set check date');await btn('Save date')
 await go('activity');await select('#page select','30');p.once('dialog',d=>d.dismiss());await click('#erase')
 await go('learn');await select('#prefs [name=language]','Hindi');await select('#prefs [name=language]','Hinglish');await select('#prefs [name=level]','Intermediate');await select('#prefs [name=level]','Advanced')
 for(let [name,a] of Object.entries({Diversification:'No',TER:'Yes',XIRR:'Yes',Volatility:'No',NAV:'Yes',SIP:'No'})){
 await btn(name);await btn(a==='Yes'?'No':'Yes');await btn(a);assert.match(await p.innerText('#feedback'),/Correct/)
 }
 await go('library');await click('#page .primary');await click('#leaveAuth')
 await go('alerts');await click('#page .primary');await click('.auth-switch a');await click('.auth-switch a');await click('.auth-switch a')
 if(await p.isVisible('#authMotion')){await click('#authMotion');await click('#authMotion')}
 await click('#authOptions summary');await fill('#signinUsername','demo-test');await fill('#signinPassword','SyntheticTest001')
 await click('#showPassword');assert.equal(await p.getAttribute('#signinPassword','type'),'text');await click('#showPassword')
 await click('.auth-submit');await btn('Edit rule');await fill('#rule [name=threshold]','1.25');await click('#rule [name=fees]');await btn('Save rule')
 await p.getByText(/NAV ±1.25/).waitFor();await go('library');await p.getByText('Saved work',{exact:true}).first().waitFor()
 for(const kind of ['chat','xray']){
  await go(kind)
  if(kind==='chat'){await click('#explainChart');await click('#saveChat')}
  else {await click('#demo');await btn('Save portfolio')}
  await fill('#saveForm input','Test '+kind)
  await btn('Save to library');await btn('Open library →')
  await click('#page .record')
  await p.waitForSelector(kind==='chat'?'#messages article':'#findStock')
  await go('library')
  p.once('dialog',d=>d.accept());await btn('Delete')
  await p.waitForSelector('#page .record',{state:'detached'})
 }
 console.log(width,'finished',errors);assert.deepEqual(errors,[]);await click('#account');await click('#logout');await p.waitForURL('**/#overview');await p.locator('a[href="#signin"]').first().click();await fill('#signinUsername','demo-test');await fill('#signinPassword','SyntheticTest001');await click('.auth-submit');await p.waitForURL('**/#dashboard');await p.close()
}
;(async()=>{const b=await chromium.launch({executablePath:process.env.QA_BROWSER||process.env.IQ_SHELL});try{for(let test of await Promise.allSettled([check(b,375),check(b,1366)]))if(test.reason){console.error(test.reason);process.exitCode=1}}finally{await b.close()}})()
