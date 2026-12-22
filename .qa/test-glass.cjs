const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{await Promise.all([375,1366].map(async width=>{
 const p=await b.newPage({viewport:{width,height:812},isMobile:width===375,hasTouch:width===375,reducedMotion:'reduce'})
 p.setDefaultTimeout(4200)
 p.on('pageerror',e=>{console.error(width,e.message);process.exitCode=1})
 let book,revision=0,fresh=false
 await p.route('**/api/account/paper**',r=>{
 let {initial,action,order,cancel}=r.request().postDataJSON()
 if(!book){book=initial;book.positions[0]={qty:4,cost:5000}}
 if(action==='place')book.orders.unshift(order)
 if(action==='cancel')book.orders.splice(cancel,1)
 if(action==='reset')book=initial
 return r.fulfill({json:{book,revision:++revision,monitor:true}})})
 await p.route('**/api/paper/quote/*',r=>r.fulfill({json:{price:10500,usable:fresh,now:1000,ts:1000,closeAt:1002,status:fresh?'Fresh':'Closed',source:'Fixture',interval:'Daily',bars:[[1735700000,10000,11500,9900,10500],[1735786400,10500,11500,9900,10100]]}}))
 await p.goto('http://127.0.0.1:8765/#overview')
 if(!await p.locator('link[href*=tools-glass]').count())await p.addStyleTag({path:'web/tools-glass.css'})
 const l=s=>p.locator(s),c=s=>l(s).first().click(),fill=(k,v)=>l('[name='+k+']').first().fill(v),txt=s=>l(s).innerText()
 const go=async(route,s)=>{await p.goto('http://127.0.0.1:8765/#'+route);await l(s).first().waitFor()}
 await p.getByRole('link',{name:/Launch app/}).first().click(); await l('#plot').waitFor()
 const check=async id=>console.log(width,id,await p.evaluate(()=>[...document.querySelectorAll('#page *')].filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+2&&!['SELECT','INPUT','TEXTAREA'].includes(x.tagName)).slice(0,4).map(x=>x.id||x.className)))
 await go('explore','#parameters')
 await p.screenshot({path:'.qa/result'+width+'.jpg'});await fill('A','3000');await fill('B','4000');await fill('rate','0');await fill('years','1')
 assert.match(await txt('#numbers'),/36,000/)
 await fill('delay','13');assert.match(await txt('#numbers'),/within/)
 await fill('delay','1');await fill('when','1');await fill('take','1000000');assert.match(await txt('#numbers'),/exceeds/)
 await fill('take','0');await fill('miss','2');await fill('rise','10');await fill('inflation','5');await fill('goal','40000'); await check('explore')
 await c('#numbers a[href="#decisions"]');await l('[name=pair]').waitFor()
 for(const x of [1,2,3,0])await l('[name=pair]').selectOption({index:x})
 for(const k of ['n','budget','r','Au','Bu','Ad','Bd','Av','Bv','Am','Bm'])await fill(k,'4')
 await check('decisions')
 await go('costs','#costForm');await fill('rows','oops');await c('#costForm button');assert.match(await txt('#costResult'),/Check this row/)
 await fill('rows','2026-01-01,one,a,100\n2026-01-01,one,a,100');await fill('rate','2');await fill('amount','5000');await c('#costForm button');assert.match(await txt('#costResult'),/duplicate/);await check('costs')
 await fill('amount','6000');assert.doesNotMatch(await txt('#costResult'),/duplicate/)
 for(let r of ['history','practice']){
 await go(r,'#replayed h2');await c('#plus');await l('fieldset select').last().selectOption({index:1});await l('fieldset button').last().click();await fill('shock','15');await c('#replay .choices button');await l('#replayed h2').waitFor();await check(r)
 if(r==='practice'){await c('#savePractice');console.log(width,await txt('#savePractice'))}
 await c('fieldset button');await c('#replay .choices button');await p.waitForFunction(()=>!document.querySelector('#replayed').textContent.includes('Looking up'));assert.match(await txt('#replayed'),/Add between/)
 }
 await go('tools','#sipOut strong');await fill('monthly','1000');await fill('years','1');await fill('annual','0');await fill('step','2');await c('#sip button');await c('#sip summary');assert.match(await txt('#sipOut'),/12,000/);await fill('amount','1000000000')
 for(let i=0;i<await l('#fees option').count();i++){await l('#fees select').selectOption({index:i});await c('#fees button');await l('#feesOut strong').waitFor()};await check('tools')
 await go('trading','#barReadout');await l('#candles svg').press('ArrowLeft');await c('#refreshPaper');await c('#connectBroker');await c('#connectBroker');await c('[data-position]');await c('[data-stop]');await l('#paperTarget').fill('120');assert.ok(await l('#paperSubmit').isDisabled());await l('#paperTarget').fill('98');await c('#paperSubmit');await c('[data-cancel]');await c('.paperSides button');await l('#paperType').selectOption('Market');await c('#useLimit');await l('#paperTarget').fill('80');await l('#paperQty').fill('200000');assert.ok(await l('#paperSubmit').isDisabled());await c('#paperMax');await c('#paperSubmit');await c('[data-cancel]');await l('#paperStock').selectOption({index:1});p.once('dialog',d=>d.accept());await c('#resetPaper');await l('#paperType').waitFor();fresh=true;await c('#refreshPaper');await l('#quoteStatus[data-live=true]').waitFor();assert.ok(await l('#paperSubmit').isEnabled());await l('#quoteStatus[data-live=false]').waitFor();assert.ok(await l('#paperSubmit').isDisabled());await check('trading')
 })).catch(e=>{console.log(e);process.exitCode=1})}finally{await b.close()}
})()
