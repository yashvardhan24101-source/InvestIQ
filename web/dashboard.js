let dashboardCleanup
function stopDashboardMotion(){
 dashboardCleanup?.()
 dashboardCleanup=null
 document.body.classList.remove('market-scrolled')
}
function mountDashboardMotion(){
 const heading=$('title')
 heading.innerHTML='<span>Market</span> overview'
 const scene=document.createElement('div')
 scene.className='market-scene'
 scene.setAttribute('aria-hidden','true')
 page.prepend(scene)
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 const links=[...page.querySelectorAll('.home-jumps button')]
 const sections=links.map(button=>$(button.dataset.jump))
 const hero=page.querySelector('.hero')
 const dock=page.querySelector('.jump-dock')
 const animation=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
   if(!isIntersecting)continue
   animation.unobserve(target)
   if(reduce.matches)continue
   target.classList.add('market-arrive')
  }
 },{rootMargin:'0px 0px -4% 0px'})
 for(const el of [hero,$('movers'),$('watch'),$('discover'),$('disclosed-fees'),$('quick-lessons'),page.querySelector('.iq-close')])animation.observe(el)
 let frame,active
 function update(){
  frame=null
  const y=Math.max(0,scrollY)
  document.body.classList.toggle('market-scrolled',y>105)
  if(y<1200)scene.style.setProperty('--drift',reduce.matches?'0px':Math.min(58,y*.105)+'px')
  const edge=dock.getBoundingClientRect().bottom+60
  let next=-1
  if(hero.getBoundingClientRect().bottom<110){
   sections.forEach((section,i)=>{if(section.getBoundingClientRect().top<=edge)next=i})
  }
  if(next!==active){
   active=next
   links.forEach((link,i)=>{
    if(i===active)link.setAttribute('aria-current','location')
    else link.removeAttribute('aria-current')
   })
   if(active>=0)centerJump()
  }
 }
 const queue=()=>{if(!frame)frame=requestAnimationFrame(update)}
 const events=new AbortController()
 for(const name of ['scroll','resize'])window.addEventListener(name,queue,{passive:true,signal:events.signal})
 reduce.addEventListener('change',queue,{signal:events.signal})
 update()
 dashboardCleanup=()=>{
  animation.disconnect()
  events.abort()
  cancelAnimationFrame(frame)
 }
}
