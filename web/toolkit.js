function investingToolkit(){
 const bars=(heights)=>`<span class="kit-bars">${heights.map((h,i)=>`<i style="--h:${h}%;--i:${i}"></i>`).join('')}</span>`
 const chart=(id,points)=>`<svg viewBox="0 0 200 72" class="kit-chart" preserveAspectRatio="none">
  <defs><linearGradient id="fill-${id}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".45"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>
  <path d="M0 12H200M0 36H200M0 60H200" stroke="#ffffff33" stroke-dasharray="2 3"/>
  <path d="${points}V72H0Z" fill="url(#fill-${id})"/>
  <path class="kit-draw" d="${points}" fill="none" stroke="currentColor" stroke-width="2" pathLength="1"/></svg>`
 const rows=(...items)=>`<span class="kit-rows">${items.map(([label,value])=>`<span>${label}<b>${value}</b></span>`).join('')}</span>`
 const candles=[42,38,45,32,34,20,27,18,12,22,28,37,31,21,24,17,8,13,6]
 const tools=[
  ['xray','Portfolio X-Ray','See which companies you own across funds and where your holdings overlap.','layers','Portfolio overview',
   `<span class="kit-value">₹1,50,000</span><span class="kit-split"><i></i><i></i><i></i></span>${rows(['Equity','65%'],['Debt','25%'],['Cash','10%'])}`],
  ['explore','SIP simulator','Compare two monthly plans and see how a late start changes your investment.','spark','Monthly SIP',
   `<span class="kit-value">₹5,000 <em>↗</em></span>${chart('growth','M0 66 Q30 63 55 54 T101 39 T145 26 T199 3')}${rows(['10 years','₹6L invested'])}`],
  ['trading','Trading simulator','Practise buying and selling stocks with ₹1 lakh in virtual cash.','trade','Virtual balance',
   `<span class="kit-value">₹1,00,000</span><svg class="kit-chart" viewBox="0 0 200 64">${candles.slice(1).map((y,i)=>`<g stroke="${candles[i]>y?'white':'#eeb172'}" transform="translate(${5+i*11} 0)"><path d="M0 ${Math.min(y,candles[i])-4}V${Math.max(y,candles[i])+7}"/><path d="M0 ${candles[i]}V${y}" stroke-width="6"/></g>`).join('')}</svg>${rows(['Paper trading','NSE'])}`],
  ['analyze','Document analyzer','Upload a statement or fee notice to find charges, dates and key terms.','file','Document scan',
   `<span class="kit-value">2 pages</span><span class="kit-scan"><i></i><i></i><i></i><i></i></span>${rows(['Statement','PDF'])}`],
  ['practice','Practice portfolio','Replay trades with virtual money to see how your choices would have performed.','wallet','Virtual holdings',
   `<span class="kit-value">3 funds</span>${bars([42,56,60,47,69,61,74,80,64,77,91,83,96])}${rows(['Allocation','50 / 30 / 20'])}`],
  ['history','Portfolio time machine','Pick a past date and follow the value of your portfolio over time.','calendar','Portfolio replay',
   `<span class="kit-value">12 months</span>${chart('past','M0 54 L12 49 22 56 31 47 44 52 54 38 66 41 76 28 91 40 103 31 111 38 121 27 134 32 144 27 153 11 166 19 180 8 191 14 200 5')}${rows(['January','December'])}`],
  ['compare','Compare records','Check two statements side by side for differences in fees and return methods.','grid','Fee comparison',
   `<span class="kit-value">0.25 <em>pp</em></span>${bars([53,78,0,53,78,0,53,78])}${rows(['Record A','0.53%'],['Record B','0.78%'])}`],
  ['claim','Check a claim','Review an investment offer for warning signs before you act.','search','Offer review',
   `<span class="kit-value">2 flags</span><span class="kit-scan"><i></i><i></i><i></i></span>${rows(['Guaranteed profit','!'],['Urgent transfer','!'])}`],
  ['resolve','Track a missing SIP','Trace a payment, record a support reply and schedule your next check.','calendar','Payment check',
   `<span class="kit-value">Step 3 <em>/ 6</em></span><span class="kit-steps">${'<i></i>'.repeat(6)}</span>${rows(['Debit date','12 Jun'],['Status','In review'])}`]
 ]
 return `<section class="full home-anchor" id="toolkit" tabindex="-1" aria-labelledby="kit-heading">
 <div class="kit-sheet">
  <div class="kit-title"><h2 id="kit-heading">Investing toolkit</h2><span>Illustrative previews</span></div>
  <div class="kit-grid">${tools.map(([route,title,copy,symbol,caption,preview],i)=>`
   <a class="kit-link" href="#${route}" aria-label="${title}" style="--column:${i%3}">
    <span class="kit-index" aria-hidden="true">[ ${i+1} ] ${icon('arrow')}</span>
    <h3>${title}</h3><p>${copy}</p>
    <span class="kit-art" aria-hidden="true">
     <span class="kit-scene"></span>
     <span class="kit-glass"><span class="kit-caption">${icon(symbol)}${caption}<i></i></span>${preview}</span>
    </span>
   </a>`).join('')}</div>
  <a class="kit-more" href="#tools">Open calculators ${icon('arrow')}</a>
 </div></section>`
}

let kitObserver
function revealToolkit(){
 kitObserver?.disconnect()
 if(!window.IntersectionObserver||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 kitObserver=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){
   entry.target.classList.add('kit-visible')
   kitObserver.unobserve(entry.target)
  }
 },{threshold:.12})
 document.querySelectorAll('#toolkit .kit-art').forEach(el=>kitObserver.observe(el))
}
