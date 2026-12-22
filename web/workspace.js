// Workspace navigation and command search
function closeRail(){
 document.body.classList.remove('railOpen')
 $('veil').hidden=true
 $('menuToggle').setAttribute('aria-expanded','false')
}
$('menuToggle').onclick=()=>{
 document.body.classList.add('railOpen')
 $('veil').hidden=false
 $('menuToggle').setAttribute('aria-expanded','true')
 document.querySelector('#rail a').focus()
}
$('veil').onclick=closeRail
$('rail').onclick=e=>{if(e.target.closest('a'))closeRail()}
matchMedia('(min-width: 1001px)').addEventListener('change',closeRail)
$('studyArt').innerHTML=Array.from({length:22},(_,i)=>
 `<path d="M-5 ${36+i} Q32 ${4+i*2} 84 ${29+i} T178 ${-16+i*2}" fill="none" stroke="#8d8c59" opacity=".52" stroke-width="1"/>`).join('')

function searchWorkspace(){
 if(!data||modal.open||expandedChart)return
 closeRail()
 show('Search InvestIQ','<input id="queryAll" type="search" placeholder="Fund, AMFI code or tool" aria-label="Search funds and tools"><div id="resultsAll"></div>')
 const input=$('queryAll'),results=$('resultsAll')
 function populate(){
  const terms=input.value.toLowerCase().trim().split(/\s+/)
  const hasMatch=str=>terms.every(t=>str.toLowerCase().includes(t))
  const tools=Object.entries({...journeyTitles,overview:'InvestIQ home',dashboard:'Market overview',money:'My money · Fund performance',trading:'Trading simulator · Paper trading',explore:'What if? · SIP simulator'})
   .filter(([id,label])=>hasMatch(id+' '+label)).slice(0,7)
  const funds=data.funds.filter(f=>hasMatch(f.name+' '+f.code)).slice(0,10)
  results.innerHTML=(tools.length?'<small>Pages & tools</small>':'')+tools.map(([id,label])=>
   `<button data-page="${id}">${icon('grid')}${esc(label)}${icon('arrow')}</button>`).join('')+
   (funds.length?'<small>Funds</small>':'')+funds.map(f=>
   `<button data-code="${esc(f.code)}">${badge(f.name)}${esc(f.name)}${icon('arrow')}</button>`).join('')||'<p>No matching funds or tools.</p>'
 }
 input.oninput=populate
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();results.querySelector('button')?.click()}}
 results.onclick=e=>{
  const choice=e.target.closest('button')
  if(!choice)return
  modal.close()
  if(choice.dataset.code)openFund(choice.dataset.code)
  else if(choice.dataset.page==='overview')location.hash='overview'
  else navigateTo(choice.dataset.page)
 }
 populate()
 input.focus()
}
$('lookup').onclick=searchWorkspace
$('railSearch').onclick=searchWorkspace
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();searchWorkspace()}
 if(e.key==='Escape'&&!$('veil').hidden){closeRail();$('menuToggle').focus()}
 if(e.key==='Tab'&&!$('veil').hidden){
  const links=$('rail').querySelectorAll('a')
  if(e.shiftKey&&document.activeElement===links[0]){e.preventDefault();links[links.length-1].focus()}
  else if(!e.shiftKey&&document.activeElement===links[links.length-1]){e.preventDefault();links[0].focus()}
 }
})

function breadthCard(up,down,date){
 return '<section class="card breadth">'+distributionPanel(up,down,data.stocks.length,'Market breadth','Nifty 50','Advancing')+
  `<div class="row marketFoot"><small>${date?day(date):'Unavailable'}</small><button data-jump="movers">View movers ${icon('arrow')}</button></div></section>`
}
function distributionPanel(up,down,total,title,tag,label){
 const flat=total-up-down
 const ratio=total?up/total:0
 const ticks=Array.from({length:64},(_,i)=>{
  const color=!total?'var(--line)':i<Math.round(ratio*64)?'var(--olive)':i<Math.round((up+flat)*64/total)?'var(--stone)':'var(--bronze)'
  return `<rect style="--tick:${i}" x="8" y="114" rx="1.9" width="29" height="3.8" transform="rotate(${i*180/63} 116 116)" fill="${color}"/>`
 }).join('')
 return `<div class="row"><h2>${title}</h2><span class="exchange">${tag}</span></div>
  <div class="gauge"><svg viewBox="0 0 232 121" aria-hidden="true">${ticks}</svg><div><strong>${total?Math.round(100*ratio)+'%':'—'}</strong><small>${label}</small></div></div>
  <div class="distribution">${[['Up',up],['Flat',flat],['Down',down]].map(([label,n])=>`<div><strong>${n}</strong><small>${label}</small></div>`).join('')}</div>
`
}

function paintFundBreadth(values){
 const panel=$('navBreadth')
 if(!panel)return
 const key=[code,period,values.length,values.at(-1)?.[0]].join('/')
 if(panel.dataset.key===key)return
 panel.dataset.key=key
 let up=0,down=0
 for(let i=1;i<values.length;i++){
  const difference=values[i][1]-values[i-1][1]
  if(difference>0)up++
  if(difference<0)down++
 }
 const count=Math.max(0,values.length-1)
 panel.innerHTML=distributionPanel(up,down,count,'Daily NAV moves',period===12?'1Y':period+'M','Up days')+
  `<div class="row marketFoot"><small>${count?count+' changes between consecutive published NAVs':'Waiting for NAV history'}</small></div>`
}

// Morph the public preview into the working dashboard only on launch.
// Route entry effects run once, never on polling or chat updates.
async function transitionWorkspace(){
 const launch=document.body.classList.contains('landing')&&location.hash==='#dashboard'
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
 if(launch&&document.startViewTransition&&!reduce){
  document.documentElement.classList.add('launching')
  const change=document.startViewTransition(()=>render())
  try{await change.finished}finally{document.documentElement.classList.remove('launching')}
  return
 }
 const target=location.hash
 await render()
 if(reduce||view!=='overview'||location.hash!==target||document.body.classList.contains('landing'))return
 const panels=document.querySelectorAll('.headline:not([hidden]),#subnav,#page > .card,#page > .hero,#page > .assistant,#page > .auth-layout,.paper > .card,.paperStats')
 panels.forEach((panel,i)=>{
  if(!panel.offsetHeight||panel.matches('.chartcard.expanded')||panel.getBoundingClientRect().top>window.innerHeight)return
  panel.animate([{opacity:0,translate:'0 8px'},{opacity:1,translate:'0 0'}],
   {duration:320,delay:Math.min(i,4)*32,fill:'backwards',easing:'cubic-bezier(.2,.75,.25,1)'})
 })
}
let workspaceCleanup
function stopWorkspaceMotion(){
 workspaceCleanup?.()
 workspaceCleanup=null
 document.body.classList.remove('workspace-scrolled')
 document.body.style.removeProperty('--scene-drift')
}
function mountWorkspaceMotion(){
 const title=$('title'), words=title.textContent.trim().split(/\s+/)
 if(words.length>1){
  const soft=document.createElement('span')
  soft.textContent=words.slice(0,-1).join(' ')+' '
  title.replaceChildren(soft,words.at(-1))
 }
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const running=new Set()
 function reveal(el,frames,duration,delay=0){
  const animation=el.animate(frames,{duration,delay,fill:'backwards',easing:'cubic-bezier(.2,.75,.25,1)'})
  running.add(animation)
  animation.onfinish=animation.oncancel=()=>running.delete(animation)
 }
 let frame,observer,drift
 function preference(){
  if(reduced.matches)for(const animation of running)animation.cancel()
  paint()
 }
 reduced.addEventListener('change',preference)
 function paint(){
  frame=0
  document.body.classList.toggle('workspace-scrolled',scrollY>105)
  const next=reduced.matches?0:Math.min(50,Math.max(0,scrollY)*.09)
  if(next!==drift)document.body.style.setProperty('--scene-drift',(drift=next)+'px')
 }
 function scroll(){if(!frame)frame=requestAnimationFrame(paint)}
 paint()
 addEventListener('scroll',scroll,{passive:true})
 if(!reduced.matches && 'IntersectionObserver' in window){
  if(title.offsetHeight)reveal(title,[{opacity:.35,filter:'blur(4px)',translate:'0 9px'},{opacity:1,filter:'blur(0)',translate:'0 0'}],510)
  observer=new IntersectionObserver(entries=>{
   let i=0
   for(const {target,isIntersecting} of entries)if(isIntersecting){
    observer.unobserve(target)
    if(reduced.matches||target.matches('.expanded')||target.contains(document.activeElement))continue
    const row=target.matches('.entry')
    reveal(target,[{opacity:.38,translate:row?'0 7px':'0 16px'},{opacity:1,translate:'0 0'}],
     row?330:540,Math.min(i++,4)*(row?30:60))
   }
  })
  document.querySelectorAll('#page>.card:not(.chartcard,.catalog),#page>.auth-layout,#page>.assistant,.paper>.card,.paperStats,.catalog>p,.catalogBar,#funds>.entry,#funds>.emptyPanel,#page>.hero:not(.card)').forEach(el=>observer.observe(el))
 }
 workspaceCleanup=()=>{
  reduced.removeEventListener('change',preference)
  for(const animation of running)animation.cancel()
  observer?.disconnect()
  cancelAnimationFrame(frame)
  removeEventListener('scroll',scroll)
 }
}
