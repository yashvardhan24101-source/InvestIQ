const { chromium } = require('playwright')
const assert = require('node:assert/strict')

async function research(browser, width) {
  const phone = width === 375
  const p = await browser.newPage({ viewport: {width, height:812}, isMobile:phone, hasTouch:phone })
  p.setDefaultTimeout(20000)
  const errors = []
  p.on('pageerror', error => errors.push(error.message))
  const click = selector => p.locator(selector).first().click()
  const check = async () => {
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, p.url())
    assert.deepEqual(errors, [])
  }

  await p.goto((process.env.IQ_URL || 'http://127.0.0.1:8765/') + '#overview')
  await p.getByText('Launch app').first().click()
  await p.waitForSelector('#plot')
  if (phone) {
    await click('#mobileNav a[href="#chat"]')
    await click('#subnav a[href="#analyze"]')
  } else await click('#rail a[href="#analyze"]')

  await click('#review')
  assert.match(await p.innerText('#progress'), /paste text first/)
  await click('#sample')
  await click('#review')
  await p.waitForSelector('#transfer')
  await click('#clear')
  const fixture = await browser.newPage()
  await fixture.setContent('<h1>Parag Parikh Flexi Cap Fund</h1><h2>Direct Plan 17 Dec 2026</h2><p>TER: 0.68%</p>')
  const pdf = await fixture.pdf()
  const png = await fixture.screenshot({clip:{x:0,y:0,width:750,height:180}})
  await fixture.close()
  await p.setInputFiles('#files', [
    {name:'sample.pdf', mimeType:'application/pdf', buffer:pdf},
    {name:'sample.png', mimeType:'image/png', buffer:png}
  ])
  await p.waitForSelector('#drafts textarea')
  const drafts = await p.locator('#drafts textarea').evaluateAll(xs => xs.map(x => x.value))
  assert.equal(drafts.length, 2)
  for (const text of drafts) assert.match(text, /Parag Parikh/i)
  await click('#review')
  await p.waitForSelector('#transfer')
  await check()

  await click('#findings a[href="#compare"]')
  await click('#samplePair')
  await p.waitForSelector('#matched table')
  assert.equal(await p.inputValue('[name=pick0]'), '')
  assert.match(await p.innerText('#matched'), /Return methods differ/)
  await check()

  await click('#subnav a[href="#claim"]')
  await click('#runClaim')
  assert.match(await p.innerText('#warningList'), /Add a claim first/)
  await p.fill('#claim','Guaranteed profit https://example.com SEBI Telegram transfer now download')
  await click('#runClaim')
  assert.equal(await p.locator('#warningList mark').count(), 6)
  await click('#usePages')
  assert.equal(await p.locator('#warningList mark').count(), 0)
  await check()

  await click('#subnav a[href="#analyze"]')
  await click('#transfer')
  await click('#run')
  assert.match(await p.innerText('#warning'), /positive amount/)
  await click('#add')
  await click('.allocation button')
  await click('#basis button:nth-child(2)')
  await click('#demo')
  await p.waitForSelector('#findStock')
  await click('#stockRows summary')
  await p.fill('#findStock','zzzzzz')
  assert.match(await p.innerText('#stockRows'), /No matching security/)
  await check()

  await click('#summary button')
  await click('#chips button')
  await p.waitForSelector('#messages article')
  assert.doesNotMatch(await p.innerText('#messages'), /Could not answer/)
  await click('.talk .outline')
  await p.fill('.talk textarea','What is a mutual fund?')
  await click('.talk .askbox button')
  await p.waitForSelector('#messages article')
  assert.doesNotMatch(await p.innerText('#messages'), /Could not answer/)
  await click('#chartMode')
  await click('#expandPlot')
  await p.waitForSelector('.expanded')
  await p.keyboard.press('Escape')
  await click('#explainChart')
  assert.match(await p.innerText('#messages'), /Calculated from the chart/)
  await check()
  console.log('PASS research',width)
}

;(async () => {
  const browser = await chromium.launch({executablePath:process.env.QA_BROWSER})
  try { await Promise.all([375,1366].map(width => research(browser,width))) }
  finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode=1 })
