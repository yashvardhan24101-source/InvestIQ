let profile=null
const accountButton=$('account')
const authChannel=new BroadcastChannel('investiq-session')
authChannel.onmessage=()=>location.reload()
async function accountRequest(path,body,method=body?'POST':'GET'){
 const r=await fetch('/api/account'+path,{
  method,headers:{'X-InvestIQ-User':profile?.id||'guest','Content-Type':'application/json'},
  body:body?JSON.stringify(body):undefined,cache:'no-store'
 })
 const result=await r.json().catch(()=>undefined)
 if(!r.ok){
  if(r.status===401&&profile)location.reload()
  const err=new Error(typeof result?.detail==='string'?result.detail:r.status>=500?'InvestIQ couldn’t reach the account service. Try again.':'Check the fields and try again.')
  err.status=r.status
  throw err
 }
 if(result===undefined)throw Error('InvestIQ received an incomplete account response. Try again.')
 return result
}
async function loadAccount(){
 const next=await accountRequest('')
 if(profile&&next?.id!==profile.id){location.reload();return}
 profile=next
 if(profile)watch=profile.watches.map(w=>w.code)
 accountButton.textContent=profile?profile.name:'Sign in'
 const count=profile?.alerts.filter(a=>!a.seen).length||0
 $('inbox').innerHTML='<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none"><path d="M5 10a7 7 0 0114 0v4l2 4H3l2-4Z M9 20q3 4 6 0"/></svg>'+(count?'<b>'+count+'</b>':'')
}
let authReturn='overview', afterSignIn
function signIn(create=false,after){
 if(!['signin','register'].includes(view))authReturn=view==='overview'&&!document.body.classList.contains('landing')?'dashboard':view||'overview'
 afterSignIn=after
 navigateTo(create?'register':'signin')
}
function authPage(create){
 if(profile){
  navigateTo('dashboard')
  return
 }
 const errorCode=new URLSearchParams(location.search).get('auth')
 const authErrors={
  expired:'That sign-in request expired. Choose a provider to try again.',
  cancelled:'Sign-in was cancelled. Choose a provider to try again.',
  failed:'The provider could not complete sign-in. Try again or use your username.'
 }
 if(errorCode)history.replaceState(null,'',location.pathname+location.hash)
 page.innerHTML=`<section class="auth-layout full">
  <div class="auth-intro">
   <div class="auth-intro-copy">
    <h2>Research your next move</h2>
    <p>Follow markets and pick up your saved research.</p>
   </div>
   <div class="auth-scene" aria-hidden="true">
    <div class="auth-chart-art">
     <div class="auth-bars"><i></i><i></i><i></i><i></i><i></i><i></i></div>
    </div>
    <span class="auth-float auth-float-watch">${icon('star')}</span>
    <span class="auth-float auth-float-portfolio">${icon('wallet')}</span>
    <span class="auth-float auth-float-insight">${icon('spark')}</span>
    <span class="auth-float auth-float-growth">${icon('arrow')}</span>
   </div>
   <div class="auth-topic-row">
    <div class="auth-topics" aria-hidden="true">
     <span id="authTopic">Stocks</span>
     <span class="auth-static-topics">Stocks · Mutual Funds · IPO</span>
     <div class="auth-topic-track"><div id="authTopicProgress" class="auth-topic-fill"></div></div>
    </div>
    <button type="button" class="auth-motion-toggle" id="authMotion" aria-label="Pause illustration">Pause</button>
   </div>
  </div>
  <div class="auth-panel">
   <a class="auth-back" href="#${esc(authReturn)}" id="leaveAuth">← Back to InvestIQ</a>
   <h1>${create?'Create your account':'Sign in to InvestIQ'}</h1>
   <p class="sub">${create?'Choose a username and password for InvestIQ.':'Open your saved portfolios, watchlists, and alerts.'}</p>
   <p id="authError" role="alert">${esc(authErrors[errorCode]||'')}</p>
   <form id="auth">
    <label for="signinUsername">Username</label>
    <input id="signinUsername" required name="username" autocomplete="username" minlength="3" maxlength="32" pattern="[A-Za-z0-9_.\x5c-]{3,32}" title="Use letters, numbers, dots, underscores or hyphens">
    <label for="signinPassword">Password</label>
    <div class="auth-password">
     <input type="password" id="signinPassword" name="password" required minlength="${create?10:1}" maxlength="128" autocomplete="${create?'new-password':'current-password'}" ${create?'aria-describedby="passwordHint"':''}>
     <button id="showPassword" type="button" aria-controls="signinPassword" aria-pressed="false">Show</button>
    </div>
    ${create?'<small id="passwordHint">Use at least 10 characters.</small>':''}
    <button class="primary auth-submit">${create?'Create account':'Sign in'}</button>
   </form>
   <p class="auth-switch">${create?'Already registered? <a href="#signin">Sign in</a>':'New to InvestIQ? <a href="#register">Create an account</a>'}</p>
   <details class="auth-options" id="authOptions" ${data.synthetic?'hidden':''}>
    <summary>Google sign-in</summary>
    <div id="providerChoices">
     <div class="auth-providers">
      <button type="button" id="signInGoogle" disabled aria-describedby="providerHint"><span class="provider-google" aria-hidden="true">G</span> Continue with Google</button>
     </div>
     <p class="sub" id="providerHint" role="status">Checking available providers…</p>
     <div class="auth-divider" id="providerDivider" hidden><span>or use a username</span></div>
    </div>
   </details>
  </div>
 </section>`
 $('leaveAuth').onclick=()=>{afterSignIn=undefined}
 const motion=$('authMotion')
 const topics=['Stocks','Mutual Funds','IPO']
 let currentTopic=0
 $('authTopicProgress').addEventListener('animationiteration',()=>{
  currentTopic=(currentTopic+1)%topics.length
  $('authTopic').textContent=topics[currentTopic]
 })
 motion.onclick=()=>{
  const paused=motion.closest('.auth-intro').classList.toggle('motion-paused')
  motion.textContent=paused?'Play':'Pause'
  motion.setAttribute('aria-label',paused?'Play illustration':'Pause illustration')
 }
 $('showPassword').onclick=()=>{
  const input=$('signinPassword')
  const visible=input.type==='password'
  input.type=visible?'text':'password'
  $('showPassword').textContent=visible?'Hide':'Show'
  $('showPassword').setAttribute('aria-pressed',visible)
 }
 const hint=$('providerHint')
 const google=$('signInGoogle')
 if(!data.synthetic)accountRequest('/oauth/providers').then(providers=>{
  if(!hint.isConnected)return
  if(!providers.google){
   hint.textContent='Google sign-in requires server setup. Use your username instead.'
   return
  }
  hint.textContent=''
  google.disabled=false
  google.onclick=async()=>{
   const error=$('authError')
   google.disabled=true
   error.textContent=''
   try{
    const {url}=await accountRequest('/oauth/google/start',{})
    location.assign(url)
   }catch(err){
    error.textContent=err.message
    google.disabled=false
   }
  }
  $('auth').before($('providerChoices'))
  $('authOptions').hidden=true
  $('providerDivider').hidden=false
 }).catch(()=>{hint.textContent='Google sign-in is unavailable. Try your username.'})
 $('auth').onsubmit=async e=>{
  e.preventDefault()
  const form=e.currentTarget
  const button=form.querySelector('.primary')
  const error=$('authError')
  button.disabled=true
  error.textContent=''
  try{
   await accountRequest('/session/'+(create?'register':'login'),{name:form.username.value,password:form.password.value})
   authChannel.postMessage('changed')
   await loadAccount()
   syncWorkspace()
   const after=afterSignIn
   afterSignIn=undefined
   navigateTo(authReturn==='overview'?'dashboard':authReturn)
   if(after)after()
  }catch(err){error.textContent=err.message}
  finally{button.disabled=false}
 }
}
function navigateTo(target){
 modal.close()
 if(view===target)render()
 else location.hash=target
}
accountButton.onclick=()=>{
 if(!profile)return signIn()
 show(profile.name,'<div class="choices"><button onclick="navigateTo(\'library\')">My library →</button><button onclick="navigateTo(\'alerts\')">'+(data?.preview?'Alert availability':'Alert settings')+' →</button><button id="logout">Sign out</button></div><p id="logoutError" role="alert"></p>')
 $('logout').onclick=async()=>{
  const control=$('logout'),error=$('logoutError')
  control.disabled=true
  error.textContent=''
  try{
   await accountRequest('/logout',{})
   authChannel.postMessage('changed')
   location.replace(location.pathname+'#overview')
   location.reload()
  }catch(err){error.textContent=err.message;control.disabled=false}
 }
}
$('inbox').onclick=()=>navigateTo('alerts')
function saveSnapshot(kind){
 if(!profile)return signIn(false,()=>saveSnapshot(kind))
 const chat=kind==='chat'
 const content=chat?{turns,context}:{portfolio,mode}
 const name=chat?turns[0].q.slice(0,65):mode+' · '+day(portfolio.month)
 show(chat?'Save conversation':'Save portfolio',`
 <p class="muted">${chat?'The transcript includes questions, answers and quoted passages. Original files stay out of your library.':'Save the funds, amounts, allocation basis and selected disclosure month.'}</p>
 <form id="saveForm"><label>Name<input required maxlength="70" name="label" value="${esc(name)}"></label>
 <p role="alert"></p><button class="primary">Save to library</button></form>`)
 $('saveForm').onsubmit=async e=>{
  e.preventDefault()
  const form=e.currentTarget
  const item={kind,title:form.label.value.trim(),content}
  try{
   try{await accountRequest('/library',item)}
   catch(err){
    if(err.status!==409)throw err
    if(!confirm('Replace the saved item with this name?'))return
    await accountRequest('/library',{...item,replace:true})
   }
   await loadAccount()
   show('Saved to your library','<p>'+esc(item.title)+'</p><button class="primary" onclick="navigateTo(\'library\')">Open library →</button>')
  }catch(err){form.querySelector('p').textContent=err.message}
 }
}
async function restore(id){
 const origin=version
 try{
  const item=await accountRequest('/library/'+id)
  if(origin!==version)return
  if(item.portfolio){
   const restored=await api('xray',item.portfolio)
   if(origin!==version)return
   month=item.portfolio.month
   positions=item.portfolio.positions
   mode=item.mode
   invalidate()
   portfolio=item.portfolio
   report=restored
   navigateTo('xray')
  }else{
   chatEpoch++;pending=false;turns=(item.turns||[]).filter(turn=>typeof turn?.q==='string')
   context=['document','portfolio'].includes(item.context?.topic)?{}:item.context||{}
   navigateTo('chat')
  }
 }catch(err){alert(err.message)}
}
async function forget(id){
 if(!confirm('Delete this saved item from your library?'))return
 const origin=version
 try{
  await accountRequest('/library/'+id,null,'DELETE')
  if(origin===version)await render()
 }catch(err){if(origin===version)alert(err.message)}
}
async function personalPage(){
 const screen=view
 const origin=version
 if(screen==='alerts'&&data.preview){
  page.innerHTML='<section class="card full">'+emptyPanel('calendar','Fund alerts run in the local edition','The hosted site uses a dated fund snapshot. You can still save funds to your watchlist and use calendar reminders.',link('saved','Open watchlist')+link('calendar','Open calendar'))+'</section>'
  return
 }
 if(!profile){
  const action='<button class="primary" onclick="signIn()">Sign in</button>'
  const prompt=screen==='alerts'
   ?emptyPanel('trade','Follow fund changes','Sign in to set alert rules and review changes to your funds.',action)
   :emptyPanel('layers','Save your research','Sign in to keep conversations and portfolio reports together.',action)
  page.innerHTML='<section class="card full">'+prompt+'</section>'
  return
 }
 try{await loadAccount()}
 catch(err){
  if(origin===version)page.innerHTML='<section class="card full">'+emptyPanel('layers','Could not load your account',err.message,'<button class="outline" onclick="render()">Retry</button>')+'</section>'
  return
 }
 if(origin!==version||!profile)return
 if(screen==='library'){
  page.innerHTML='<section class="card full"><div class="row sectiontitle"><h2>Saved work</h2>'+(data.preview?'':'<a href="#alerts">Manage alerts →</a>')+'</div><p class="muted">Reopen saved X-Rays or conversations. To resume private document or portfolio questions, attach the context again.</p>'+
   (profile.library.map(r=>`<div class="row entry"><button class="record" onclick="restore(${r.id})">${esc(r.title)}<small>${r.kind==='chat'?'Conversation':'Portfolio'} · ${new Date(r.saved*1000).toLocaleString()}</small></button><button class="quiet" onclick="forget(${r.id})">Delete</button></div>`).join('')||
   '<div class="choices"><a href="#chat">Start a chat →</a><a href="#xray">Build an X-Ray →</a></div>')+'</section>'
  return
 }
 const updates=profile.alerts.map(a=>{
  const nav=a.kind==='NAV'
  const change=nav?(a.after/a.before-1)*100:a.after-a.before
  const format=v=>nav?rupees(v,4):v+'%'
  return `<article class="entry"><small>${day(a.day)} · ${a.kind}${a.seen?'':' · New'}</small><h3>${esc(a.fund)}</h3>
  <p>${format(a.before)} → ${format(a.after)} (${change>0?'+':''}${change.toFixed(2)}${nav?'%':' percentage points'})</p>
  ${a.url?'<a target="_blank" rel="noopener" href="'+esc(a.url)+'">Source ↗</a>':''}</article>`
 }).join('')
 page.innerHTML=`<section class="card"><div class="row sectiontitle"><h2>Fund updates</h2>${profile.alerts.some(a=>!a.seen)?'<button id="seen">Mark all read</button>':''}</div>
 ${updates||'<div class="empty"><p>No changes to report yet. Set a rule to get updates after the next matching disclosure.</p></div>'}
 <p class="muted">Checked after the daily 10:30 PM local refresh. In-app alerts use published observations.</p></section>
 <section class="card"><div class="row sectiontitle"><h2>Alert rules</h2><a href="#funds">Add funds →</a></div>
 ${profile.watches.map(w=>`<div class="entry"><h3>${esc(w.fund)}</h3><p class="sub">${[w.threshold?'NAV ±'+w.threshold+'%':'',w.fees?'TER changes':''].filter(Boolean).join(' · ')||'Alerts off'}</p><button class="outline" onclick="configure('${w.code}')">Edit rule</button></div>`).join('')||'<p class="muted">Star a fund in Funds to configure its alerts here.</p>'}</section>`
 if($('seen'))$('seen').onclick=async()=>{await accountRequest('/seen',{});await render()}
}
function configure(c){
 const w=profile.watches.find(x=>x.code===c)
 show('Alert settings',`<h3>${esc(w.fund)}</h3><form id="rule"><label>Minimum NAV change (%)<input name="threshold" type="number" min=".01" max="100" step=".01" placeholder="Off" value="${w.threshold||''}"></label>
 <p class="muted">Compare consecutive published NAVs in either direction. Leave blank to disable price alerts.</p>
 ${w.last_fee?'<label><input name="fees" type="checkbox" '+(w.fees?'checked':'')+'> Alert on direct plan TER changes</label>':'<p class="muted">No matching direct plan expense history.</p>'}
 <button class="primary">Save rule</button><p role="alert"></p></form>`)
 $('rule').onsubmit=async e=>{
  e.preventDefault()
  const form=e.currentTarget
  try{
   await accountRequest('/watch',{code:c,threshold:Number(form.threshold.value)||null,fees:!!form.fees?.checked})
   modal.close()
   await render()
  }catch(err){form.querySelector('[role=alert]').textContent=err.message}
 }
}
setInterval(async()=>{
 if(!profile||document.hidden||data?.preview)return
 try{
  const before=profile.alerts[0]?.id
  await loadAccount()
  if(view==='alerts'&&!modal.open&&before!==profile.alerts[0]?.id)await render()
 }catch{ /* Retry at the next refresh. */ }
},60000)
