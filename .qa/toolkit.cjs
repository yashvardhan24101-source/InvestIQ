const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const base = process.env.INVESTIQ_URL || 'http://127.0.0.1:8765/'
const routes = ['analyze','xray','explore','trading','practice','history','compare','claim','resolve']

async function run(browser, width) {
  const touch = width < 1000
  const page = await browser.newPage({
    viewport:{width,height:touch ? 812 : 860}, hasTouch:touch, isMobile:touch
  })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const activate = (locator) => touch ? locator.tap() : locator.click()
  const noOverflow = async (label) => {
    const delta = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    assert.equal(delta,0,width+'px overflow on '+label)
  }
  try {
    await page.goto(base+'#overview')
    await activate(page.locator('a.launch:visible').first())
    await page.locator('#quote .value').waitFor()
    await activate(page.locator('[data-jump="toolkit"]').first())
    await page.waitForFunction(() => {
      const top = document.querySelector('#toolkit').getBoundingClientRect().top
      return top >= 0 && top < innerHeight / 3
    })
    await activate(page.locator('#homeAsk'))
    await page.locator('#quickQuestion').waitFor()
    const before = await page.evaluate(() => scrollY)
    await activate(page.locator('.modalhead button'))
    await page.locator('#modal').waitFor({state:'hidden'})
    assert(Math.abs(before - await page.evaluate(() => scrollY)) < 6, 'Ask AI lost scroll position')
    await noOverflow('toolkit')
    for (const route of routes) {
      // The section header can also have a shortcut to Explore.
      const target = page.locator('#toolkit a[href="#'+route+'"]').last()
      await target.waitFor()
      await target.evaluate(a => a.scrollIntoView({block:'center',behavior:'instant'}))
      await activate(target)
      await page.waitForURL(base+'#'+route)
      await page.locator('body[data-view="'+route+'"] #page > :visible').first().waitFor()
      await noOverflow(route)
      await page.goBack()
      await page.locator('#toolkit').waitFor()
    }
    assert.deepEqual(errors,[])
    console.log('PASS',width,'Launch, Tools, floating Ask AI, 9 destinations, overflow')
  } finally { await page.context().close() }
}

;(async()=>{
  const browser = await chromium.launch({channel:'chrome'})
  try {
    for(const result of await Promise.allSettled([375,920,1366].map(width=>run(browser,width)))){
      if(result.status==='rejected'){console.error(result.reason);process.exitCode=1}
    }
  } finally { await browser.close() }
})()
