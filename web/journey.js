const groups={
 overview:{overview:'Home'},
 chat:{chat:'Ask AI',analyze:'Document analyzer',compare:'Compare records',claim:'Check a claim'},
 money:{money:'Fund performance',xray:'Portfolio X-Ray',history:'Time machine',costs:'Cost review',funds:'Fund explorer',saved:'Watchlist'},
 explore:{explore:'What if?',trading:'Trading simulator',decisions:'Decisions',practice:'Practice portfolio',tools:'Calculators',learn:'Learn'},
 activity:{activity:'My activity',resolve:'Track a SIP',calendar:'Calendar',journal:'Journal',library:'My library',alerts:'Alerts'}
}
const journeyTitles=Object.assign({},...Object.values(groups))
let notebook={},revision=0,writing=false
function syncWorkspace(){
 notebook=profile?.activity||{}
 revision=profile?.revision||0
}
async function persist(change){
 if(writing)return false
 const next=structuredClone(notebook)
 change(next)
 writing=true
 try{
  if(profile){
   const r=await accountRequest('/activity',{revision,activity:next})
   revision=r.revision
  }
  notebook=next
  return true
 }catch(err){alert(err.message);return false}
 finally{writing=false}
}
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
const link=(url,text)=>'<a class="outline" href="#'+url+'">'+text+' →</a>'
function emptyPanel(symbol,title,description,action=''){
 return `<div class="emptyPanel"><span>${icon(symbol)}</span><h3>${esc(title)}</h3><p>${esc(description)}</p>${action}</div>`
}
const heading=(text,info='')=>'<h2>'+esc(text)+'</h2><p class="sub">'+esc(info)+'</p>'
const input=(label,key,value='',type='text',attrs='')=>'<label>'+esc(label)+'<input name="'+key+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>'
const select=(label,key,options,current)=>'<label>'+esc(label)+'<select name="'+key+'">'+options.map(o=>{
 const [v,t]=Array.isArray(o)?o:[o,o]
 return '<option value="'+esc(v)+'" '+(current===v?'selected':'')+'>'+esc(t)+'</option>'
}).join('')+'</select></label>'
const fields=form=>Object.fromEntries(new FormData(form))
const guest=()=>profile?'':'<p class="sub guestNote">Guest work lasts until reload. <button onclick="signIn()">Sign in</button> before starting to keep records.</p>'
let homeComposerObserver
let homeChat
function homeChatStorageKey(){
 return 'investiq.homeChat.v1.'+(profile?.id??'guest')
}
function restoreHomeChat(){
 const key=homeChatStorageKey()
 if(homeChat?.key===key)return
 homeChat={key,turns:[],context:{},pending:false,draft:'',storageFailed:false}
 try{
  const saved=JSON.parse(sessionStorage.getItem(key)||'null')
  if(!saved)return
  homeChat.draft=typeof saved.draft==='string'?saved.draft.slice(0,360):''
  homeChat.context=saved.context&&typeof saved.context==='object'?saved.context:{}
  if(Array.isArray(saved.turns)){
   homeChat.turns=saved.turns.filter(turn=>typeof turn?.question==='string').map(turn=>({
    question:turn.question,
    answer:turn.answer??{label:'Interrupted',text:'The page refreshed before the answer arrived. Select the question below to try again.',hits:[],follow:[turn.question]}
   }))
  }
 }catch{
  homeChat.storageFailed=true
 }
}
function persistHomeChat(chat){
 try{
  const {turns,context,draft}=chat
  sessionStorage.setItem(chat.key,JSON.stringify({turns,context,draft}))
  chat.storageFailed=false
 }catch{
  chat.storageFailed=true
 }
}
function clearHomeChat(){
 const key=homeChatStorageKey()
 if(homeChat?.key===key)homeChat=undefined
 try{sessionStorage.removeItem(key)}catch{}
}
function removeSubnav(){
 const bar=$('subnav')
 bar?.disconnectSize?.()
 bar?.remove()
}
async function journey(token){
 homeComposerObserver?.disconnect()
 kitObserver?.disconnect()
 homeComposerObserver=undefined
 const section=Object.keys(groups).find(k=>view in groups[k])
 document.querySelectorAll('nav a').forEach(a=>{
  const group=a.closest('nav')
  const active=view==='overview'?a.hash==='#dashboard':a.hash==='#'+(group.querySelector('a[href="#'+view+'"]')?view:section)
  a.classList.toggle('active',active)
  if(active)a.setAttribute('aria-current','location')
  else a.removeAttribute('aria-current')
 })
 removeSubnav()
 if(section!=='overview'){
  const bar=document.createElement('div')
  bar.id='subnav'
  bar.setAttribute('aria-label','Section navigation')
  bar.innerHTML=Object.entries(groups[section]).map(([k,v])=>'<a '+(view===k?'class="selected" aria-current="page"':'')+' href="#'+k+'">'+v+'</a>').join('')
  page.before(bar)
  const selected=bar.querySelector('.selected')
  if(selected)bar.scrollLeft=Math.max(0,selected.offsetLeft+(selected.offsetWidth-bar.clientWidth)/2)
  const edges=()=>{
   bar.classList.toggle('canBack',bar.scrollLeft>1)
   bar.classList.toggle('canForward',bar.scrollWidth-bar.clientWidth-bar.scrollLeft>1)
  }
  edges()
  bar.addEventListener('scroll',edges,{passive:true})
  if(typeof ResizeObserver!=='undefined'){
   const size=new ResizeObserver(edges)
   size.observe(bar)
   bar.disconnectSize=()=>size.disconnect()
  }
 }
 document.querySelector('.headline').hidden=false
 window.scrollTo(0,0)
 const actions={overview:home,trading:tradingScreen,resolve:resolveScreen,activity:activityScreen,calendar:calendarScreen,claim:claimScreen,compare:comparison,history:()=>timeScreen(false),practice:()=>timeScreen(true),costs:costScreen,explore:simulate,decisions:decisions,learn:learnScreen,journal:journalScreen}
 if(!actions[view])return false
 await actions[view]()
 return true
}
function home(){
 const advancing=data.stocks.filter(stock=>stock.pct>0).length
 const declining=data.stocks.filter(stock=>stock.pct<0).length
 const marketDay=data.stocks[0]?.day
 page.innerHTML=chartCard()+breadthCard(advancing,declining,marketDay)+`
 <section class="hero full" aria-label="Ask AI">
  <div class="ai-intro"><span class="orb">${icon('spark')}</span><div><h2>Ask InvestIQ</h2><p>Funds, fees &amp; statements</p></div></div>
  <form id="universal">
    <textarea required minlength="2" maxlength="360" aria-label="Ask InvestIQ" placeholder="Ask about funds, fees or SIPs…" rows="1"></textarea>
    <div class="inputs"><button type="button" id="attach" title="Upload a screenshot or PDF" aria-label="Upload screenshot or PDF">${icon('file')}</button><button type="button" onclick="pasteLink()" title="Add a link" aria-label="Add a link"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 15l6-6M7 11l-2 2a4 4 0 006 6l3-3m-4-8 3-3a4 4 0 016 6l-2 2"/></svg></button><button type="button" id="speak" title="Voice input" aria-label="Voice input"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v4"/></svg></button><button class="primary" aria-label="Ask">${icon('send')}</button></div>
  </form>
  <div class="promptList">${['How does a SIP work?', 'What do fund fees cost me?', 'How do I compare two funds?'].map(q=>`<button type="button">${q}</button>`).join('')}</div>
  <input hidden id="picker" type="file" multiple accept="image/png,image/jpeg,application/pdf">
 </section>
 <div class="full jump-dock">
 <div class="full home-jumps" role="group" aria-label="Jump to dashboard section">
  <button data-jump="movers">Market movers</button><button data-jump="discover">Discover funds</button>
  <button data-jump="toolkit">Tools</button><button data-jump="disclosed-fees">Fund fees</button>
  <button data-jump="quick-lessons">Learn</button>
 </div>
 <button type="button" class="primary home-ask" id="homeAsk" aria-haspopup="dialog" hidden>${icon('spark')} Ask AI</button>
 </div>
 <section class="card home-anchor" id="movers" tabindex="-1"></section><section class="card" id="watch">${watchCard()}</section>
 <section class="card full home-anchor" id="discover" tabindex="-1">
  <div class="row sectiontitle"><h2>Discover funds</h2><a href="#funds">Full fund explorer →</a></div>
  <div class="seg" id="fundCategories" role="group" aria-label="Fund categories"></div>
  <div id="discoverRows" aria-live="polite"></div>
 </section>
 ${investingToolkit()}
 ${lowerDashboard()}`
 mountDashboardMotion()
 mountChart()
 movers()
 mountDiscovery()
 revealToolkit()
 page.querySelectorAll('[data-jump]').forEach(button=>button.onclick=()=>scrollHomeTo(button.dataset.jump))
 $('attach').onclick=()=>$('picker').click()
 $('picker').onchange=e=>{
  const files=[...e.target.files]
  location.hash='analyze'
  window.addEventListener('hashchange',()=>readFiles(files),{once:true})
 }
 const box=$('universal').querySelector('textarea')
 mountHomeAsk(box)
 if(location.hash==='#toolkit')requestAnimationFrame(()=>{
  if($('toolkit')&&location.hash==='#toolkit')scrollHomeTo('toolkit',true)
 })
 page.querySelectorAll('.promptList button').forEach(button=>button.onclick=()=>{
  box.value=button.textContent.trim()
  box.focus()
 })
 $('speak').onclick=()=>dictate(box)
 box.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('universal').requestSubmit()}}
 $('universal').onsubmit=e=>{e.preventDefault();routeInput(box.value.trim())}
}
function centerJump(){
 const strip=page.querySelector('.home-jumps')
 const selected=strip?.querySelector('[aria-current]')
 if(selected)strip.scrollLeft=selected.offsetLeft-strip.offsetLeft+(selected.offsetWidth-strip.clientWidth)/2
}
function scrollHomeTo(id,instant=false){
 for(const jump of page.querySelectorAll('.home-jumps button')){
  if(jump.dataset.jump===id)jump.setAttribute('aria-current','location')
  else jump.removeAttribute('aria-current')
 }
 centerJump()
 const target=$(id)
 const behavior=instant||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'
 target.focus({preventScroll:true})
 if(id==='content')window.scrollTo({top:0,behavior})
 else target.scrollIntoView({block:'start',behavior})
}
function mountHomeAsk(mainInput){
 const launcher=$('homeAsk')
 homeComposerObserver=new IntersectionObserver(([entry])=>{
  launcher.hidden=entry.boundingClientRect.bottom>entry.rootBounds?.top
  if(!launcher.hidden)centerJump()
 },{rootMargin:'-68px 0px 0px 0px'})
 homeComposerObserver.observe(mainInput.closest('.hero'))
 launcher.onclick=()=>{
  restoreHomeChat()
  window.scrollTo({top:window.scrollY,behavior:'instant'})
  show('Ask AI',`<div id="quickMessages" role="log" aria-label="Conversation" tabindex="0"></div>
   <div id="quickSuggestions" class="choices" role="group" aria-label="Suggested follow-ups" hidden></div>
   <form id="quickAsk">
   <label for="quickQuestion">Your question</label>
   <div class="quick-ask-compose"><textarea id="quickQuestion" rows="2" required minlength="2" maxlength="360" placeholder="Ask about funds, fees, or SIPs…"></textarea>
   <button class="primary" id="sendQuickAsk" aria-label="Send question">${icon('send')}</button></div>
   <p id="quickStorageStatus" class="muted" role="status" hidden>Chat could not be saved in this tab. A refresh may lose recent messages.</p>
   </form>`)
  const quickInput=$('quickQuestion')
  quickInput.value=homeChat.draft||(!homeChat.turns.length?mainInput.value:'')
  quickInput.oninput=()=>{
   homeChat.draft=quickInput.value
   persistHomeChat(homeChat)
   $('quickStorageStatus').hidden=!homeChat.storageFailed
  }
  quickInput.onkeydown=event=>{
   if(event.key==='Enter'&&!event.shiftKey){
    event.preventDefault()
    quickInput.form.requestSubmit()
   }
  }
  $('quickAsk').onsubmit=event=>{
   event.preventDefault()
   const question=quickInput.value.trim()
   if(question.length<2||homeChat.pending)return
   quickInput.value=homeChat.draft=''
   sendHomeQuestion(question)
  }
  renderHomeChat()
  quickInput.focus({preventScroll:true})
 }
}
function renderHomeChat(){
 const messages=$('quickMessages')
 if(!modal.open||!messages)return
 messages.innerHTML=homeChat.turns.length?homeChat.turns.map(({question,answer})=>
  '<div class="bubble">'+esc(question)+'</div>'+(answer?'<article>'+answerMarkup(answer)+'</article>':'')
 ).join(''):'<p class="muted">Ask a question to start the conversation.</p>'
 if(homeChat.pending)messages.insertAdjacentHTML('beforeend','<p class="muted">Checking the evidence…</p>')
 messages.scrollTop=messages.scrollHeight
 const suggestions=$('quickSuggestions')
 suggestions.replaceChildren()
 const follow=homeChat.pending?[]:homeChat.turns.at(-1)?.answer?.follow||[]
 suggestions.hidden=!follow.length
 for(const question of follow){
  const button=document.createElement('button')
  button.textContent=question
  button.onclick=()=>{
   $('quickQuestion').focus({preventScroll:true})
   sendHomeQuestion(question)
  }
  suggestions.append(button)
 }
 $('sendQuickAsk').disabled=homeChat.pending
 $('quickStorageStatus').hidden=!homeChat.storageFailed
}
async function sendHomeQuestion(question){
 const chat=homeChat
 if(chat.pending)return
 chat.pending=true
 const turn={question}
 chat.turns.push(turn)
 persistHomeChat(chat)
 renderHomeChat()
 try{
  turn.answer=await api('chat',{question,state:chat.context})
  chat.context=turn.answer.state||chat.context
 }catch(error){
  turn.answer={label:'Could not answer',text:error.message,hits:[]}
 }finally{
  chat.pending=false
  if(homeChat===chat){
   persistHomeChat(chat)
   renderHomeChat()
  }
 }
}
function mountDiscovery(){
 const categories=[
  ['All',()=>true],
  ['Index',name=>/\b(index|nifty|sensex)\b/i.test(name)],
  ['Flexi cap',name=>/flexi[\s-]*cap/i.test(name)],
  ['Hybrid',name=>/\b(hybrid|balanced advantage)\b/i.test(name)],
  ['Debt',name=>/\b(bond|liquid|gilt|overnight|money market)\b/i.test(name)]
 ]
 const tabs=$('fundCategories')
 const results=$('discoverRows')
 const renderDiscovery=category=>{
  for(const button of tabs.querySelectorAll('button')){
   const current=button.textContent===category[0]
   button.classList.toggle('on',current)
   button.setAttribute('aria-pressed',String(current))
  }
  const matches=data.funds.filter(fund=>category[1](fund.name))
  results.innerHTML=matches.length?matches.slice(0,6).map(fund=>`
   <div class="row entry discovery-row"><button class="company" data-chart-fund="${esc(fund.code)}">${badge(fund.name)}<span>${esc(fund.name)}<small>NAV as of ${day(fund.day)}</small></span></button>
   <strong>${rupees(fund.nav_inr,4)}</strong></div>`).join(''):'<p class="empty">No funds in this category.</p>'
  results.querySelectorAll('[data-chart-fund]').forEach(button=>button.onclick=()=>openFund(button.dataset.chartFund))
 }
 for(const category of categories){
  const button=document.createElement('button')
  button.textContent=category[0]
  button.onclick=()=>renderDiscovery(category)
  tabs.append(button)
 }
 renderDiscovery(categories[0])
}
function dashboardFees(){
 const pairs=data.fees.filter(fee=>fee.plan==='Direct').map(direct=>[direct,
  data.fees.find(fee=>fee.fund===direct.fund&&fee.plan==='Regular'&&fee.day===direct.day)
 ]).filter(([,regular])=>regular).slice(0,4)
 return `<section class="card full home-anchor" id="disclosed-fees" tabindex="-1">
  <div class="row sectiontitle"><h2>Disclosed fund fees</h2><a href="#tools">Compare fees →</a></div>
  <p class="sub">Published total expense ratios for selected PPFAS funds.</p>
  ${pairs.length?`<table><thead><tr><th scope="col">Fund</th><th scope="col">Direct</th><th scope="col">Regular</th></tr></thead><tbody>
  ${pairs.map(([direct,regular])=>`<tr><td><strong>${esc(direct.fund)}</strong><small>${day(direct.day)}</small></td><td>${direct.ter_pct.toFixed(2)}%</td><td>${regular.ter_pct.toFixed(2)}%</td></tr>`).join('')}
  </tbody></table>`:'<p class="empty">No matching fee disclosures available.</p>'}
 </section>`
}
function routeInput(q){
 if(/https?:\/\/\S+/i.test(q)&&!/\s/.test(q))return pasteLink(q)
 if(/what if.*sip|miss(?:ed|ing)? (?:a |one |[0-9]+ )?sip payment/i.test(q)){simSeed=q;location.hash='explore'}else if(/missing|not (?:showing|allotted|visible)|deducted|debited|कट गया/i.test(q)){
  issueSeed=q
  location.hash='resolve'
 }else if(/fraud|scam|guaranteed|guarantee|assured return|double your/i.test(q)){
  claimSeed=q;location.hash='claim'
 }else if(/overlap|same companies|एक ही|same stocks|teeno|एक जैसी/i.test(q)){
  if(portfolio)switchChat({topic:'portfolio'},'Show overlap')
  else location.hash='xray'
 }else if(/increase.*sip|miss.*sip|what if.*sip/i.test(q)){
  simSeed=q;location.hash='explore'
 }else switchChat({},q)
}
function pasteLink(start=''){
 show('Investigate a source','<p>Paste an indexed source URL or include the text of an email, article, social post or YouTube transcript. Only local sources are looked up.</p><form id="linkForm">'+input('Source URL (optional)','url',start,'url')+'<label>Text or transcript<textarea name="text" rows="6"></textarea></label><button class="primary">Review text</button><p role="alert"></p></form>')
 $('linkForm').onsubmit=async e=>{
  e.preventDefault()
  const form=e.currentTarget,{url,text}=fields(form)
  try{
   if(!url&&!text.trim())throw Error('Enter text or a link.')
   const parts=text.trim()?[mask(text)]: (await api('link',{question:url})).slice(0,30).map(x=>x.text)
   if(!parts.length)throw Error('Paste the text from this source.')
   resetReview();drafts=parts;scanStatus=text?'Pasted text · source unverified':'Local index · first 30 passages'
   navigateTo('analyze')
  }catch(err){form.querySelector('[role=alert]').textContent=err.message}
 }
}
function dictate(target){
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
 const canCheck=!!navigator.mediaDevices?.getUserMedia
 const local=canCheck&&window.AudioContext&&window.AudioWorkletNode
 show('Voice input',`<p>${local?'On-device English uses a 42 MB model loaded from InvestIQ. Audio stays in this browser. ':''}${Speech?'Browser dictation may send audio to its speech service. ':''}Review your text before sending.</p>
 <div class="choices">${local?'<button id="localListen" class="primary">On-device English</button>':''}
 ${Speech?'<button id="listen">Browser dictation</button>':''}
 ${canCheck?'<button id="checkMic">Check microphone</button>':''}</div>
 <p id="mic" role="status" aria-live="polite">${!local&&!Speech?'Use your keyboard microphone or type instead.':''}</p>`)
 const listen=$('listen'),offline=$('localListen'),check=$('checkMic'),status=$('mic')
 let active,stream,timer,closed=false
 const release=()=>{
  clearTimeout(timer)
  stream?.getTracks().forEach(track=>track.stop())
  stream=null
 }
 const ready=message=>{
  release()
  active=null
  if(check)check.disabled=false
  if(listen){listen.disabled=false;listen.textContent='Browser dictation'}
  if(offline){offline.disabled=false;offline.textContent='On-device English'}
  status.textContent=message
 }
 const errors={
  'local':'Local speech recognition could not start. Try browser dictation or your keyboard.',
  'not-allowed':'Allow microphone access in this site’s browser settings and try again.',
  'service-not-allowed':'Speech recognition is blocked. Use keyboard dictation or type instead.',
  'audio-capture':'No microphone available. Check your input device and close other recording apps.',
  'no-speech':'No speech detected. Try again closer to the microphone.',
  'network':'Speech service unavailable. Check your connection or use keyboard dictation.',
  'language-not-supported':'Your speech service does not support the selected language.',
  'aborted':'Listening cancelled.'
 }
 modal.addEventListener('close',()=>{
  closed=true
  const previous=active
  active=null
  release()
  previous?.abort()
 },{once:true})
 if(check)check.onclick=async()=>{
  check.disabled=true
  if(listen)listen.disabled=true
  if(offline)offline.disabled=true
  status.textContent='Checking microphone access locally. No audio is saved or sent.'
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true})
   if(closed||!modal.open||!status.isConnected)return release()
   const track=stream.getAudioTracks()[0]
   const works=track?.readyState==='live'&&!track.muted
   ready(works?'Microphone connected. Access confirmed.':errors['audio-capture'])
  }catch(e){ready(e.name==='NotAllowedError'?errors['not-allowed']:errors['audio-capture'])}
 }
 for(const button of [listen,offline].filter(Boolean))button.onclick=()=>{
  if(active){
   button.disabled=true
   status.textContent='Finishing…'
   try{active.stop()}catch{ready('Listening ended. Try again.')}
   return
  }
  try{
   const mic=active=button===offline?new LocalDictation():new Speech()
   mic.lang=notebook.language==='Hindi'?'hi-IN':'en-IN'
   if(check)check.disabled=true
   for(const other of [listen,offline])if(other)other.disabled=other!==button
   button.textContent='Stop listening'
   status.textContent=button===offline?'Preparing local speech recognition…':'Starting microphone…'
   mic.onpartial=text=>{if(active===mic)status.textContent=text}
   mic.onstart=()=>{if(active===mic)status.textContent='Listening…'}
   mic.onresult=e=>{
    if(active!==mic||!modal.open||!target.isConnected)return
    const text=e.results[0][0].transcript.trim()
    if(!text)return ready(errors['no-speech'])
    const next=[target.value.trim(),text].filter(Boolean).join(' ')
    if(next.length>target.maxLength)return ready('That exceeds the question length. Shorten the draft and try again.')
    target.value=next
    target.dispatchEvent(new Event('input',{bubbles:true}))
    modal.close()
    target.focus()
   }
   mic.onerror=e=>{if(active===mic)ready(errors[e.error]||'Could not transcribe. Try again or type instead.')}
   mic.onend=()=>{if(active===mic)ready(errors['no-speech'])}
   timer=setTimeout(()=>{if(active===mic){ready('Listening timed out. Try again.');mic.abort()}},30000)
   mic.start()
  }catch{ready('Could not start speech recognition. Try keyboard dictation.')}
 }
}
function recent(){
 const saved=(profile?.library||[]).slice(0,3).map(r=>'<button class="record entry" onclick="restore('+r.id+')">'+esc(r.title)+'</button>').join('')
 return (turns.length?'<a class="record entry" href="#chat">'+esc(turns.at(-1).q)+'</a>':'')+saved+
 (saved||turns.length?link('library','All saved work'):'<p class="sub">Ask a question to start. Save it to your library to return later.</p><div class="choices">'+link('chat','Start a chat')+'</div>')
}
function attention(){
 const lines=(notebook.issues||[]).filter(x=>!x.closed).map(x=>'<a class="record entry" href="#resolve">'+esc(x.platform)+' SIP · '+esc(x.status)+'</a>')
 for(const e of notebook.events||[])if(e.remind&&e.date<=today()&&!e.done)lines.push('<a class="record entry" href="#calendar">'+esc(e.title)+' · '+day(e.date)+'</a>')
 for(const a of profile?.alerts||[])if(!a.seen)lines.push('<a class="record entry" href="#alerts">'+esc(a.fund)+' · '+a.kind+' changed</a>')
 return lines.join('')||'<p class="sub">No pending items. Start a check or set a reminder.</p>'
}
function evidence(hit){
 const q=turns.find(t=>t.answer?.hits.includes(hit))?.q||''
 const words=q.match(/[a-z]{4,}/gi)||[]
 const highlighted=esc(hit.text).replace(/\b[a-z]{4,}\b/gi,s=>words.some(w=>w.toLowerCase()===s.toLowerCase())?'<mark>'+s+'</mark>':s)
 show('Evidence viewer','<h3>'+esc(hit.title)+'</h3><p>'+esc(hit.locator)+'</p><blockquote>'+highlighted+'</blockquote><p>'+(hit.fetched?'Retrieved '+new Date(hit.fetched).toLocaleDateString():'No retrieval date recorded')+'. Publication and effective dates require confirmation in the source.</p>'+(/^https:\/\//.test(hit.url)?'<a href="'+esc(hit.url)+(String(hit.locator).match(/^page \d+/)?'#page='+hit.locator.split(' ')[1].replace(',',''):'')+'" target="_blank" rel="noopener">Open original ↗</a>':''))
}
