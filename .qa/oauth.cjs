const {chromium}=require('playwright'),assert=require('node:assert/strict')
const base=process.argv[2]
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 for(const width of [375,1366])for(const provider of ['google']){
 const page=await browser.newPage({viewport:{width,height:812},hasTouch:width===375,isMobile:width===375})
 page.setDefaultTimeout(14000)
 let cancelled=true
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url())
  if(u.origin===base)return r.continue()
  if(!['accounts.google.com'].includes(u.hostname))return r.abort()
  const callback=new URL(u.searchParams.get('redirect_uri'))
  assert.equal(callback.href,base+'/api/account/oauth/'+provider+'/callback')
  callback.searchParams.set('state',u.searchParams.get('state'))
  if(cancelled)callback.searchParams.set('error','access_denied')
  else callback.searchParams.set('code','fixture')
  return r.fulfill({status:302,headers:{location:callback.href}})
 })
 await page.goto(base+'/#overview')
 await page.locator('a.launch').first().click()
 await page.locator('#account').click()
 const button=page.locator('#signInGoogle')
 await button.click()
 await page.getByText(/Sign-in was cancelled/).waitFor()
 cancelled=false
 await button.click()
 await page.locator('#account').filter({hasText:provider+' demo'}).waitFor()
 await page.locator('#plot').waitFor()
 assert.equal(page.url(),base+'/#dashboard')
 await page.reload()
 const signedIn=page.locator('#account').filter({hasText:provider+' demo'})
 await signedIn.click()
 await page.locator('#logout').click()
 await page.waitForURL(base+'/#overview')
 await page.locator('a.launch').first().click()
 await page.locator('#plot').waitFor()
 await page.locator('#account').click()
 await page.locator('#auth').waitFor()
 assert.equal(await signedIn.count(),0)
 console.log('PASS simulated OAuth',width,provider)
 await page.close()
 }
 }finally{await browser.close()}
})()

