function addEvent(title=''){
 show('Add a reminder','<form id="newDate">'+input('Title','title',title,'text','required maxlength="100"')+input('Due date','date',today(),'date','required')+select('Type','type',['SIP','Support','Goal review','Renewal','Maturity','Other'])+'<label><input name="remind" type="checkbox" checked> Show on Home when due</label><button class="primary">Save date</button></form>'+guest())
 $('newDate').onsubmit=async e=>{
  e.preventDefault()
  const event=fields(e.target)
  if(await persist(s=>(s.events??=[]).push(event)))navigateTo('calendar')
 }
}
async function updateEntry(key,i,remove=false){
 if(await persist(s=>{
  if(remove)s[key].splice(i,1)
  else s[key][i].done=!s[key][i].done
 }))render()
}
function calendarScreen(){
 const items=(notebook.events||[]).map((x,i)=>({x,i})).sort((a,b)=>a.x.date.localeCompare(b.x.date))
 page.innerHTML='<section class="card full">'+heading('Your dates','In-app reminders appear on Home from the due date until marked done.')+guest()+(items.length?'<div class="choices"><button onclick="addEvent()">＋ New date</button></div>':emptyPanel('calendar','No dates scheduled','Add a SIP date, renewal or goal review.','<button class="primary" onclick="addEvent()">Add a date</button>'))+items.map(({x,i})=>'<article class="entry"><small>'+day(x.date)+' · '+esc(x.type)+(x.done?' · Complete':x.remind?' · Reminder on':'')+'</small><h3>'+esc(x.title)+'</h3><div class="choices"><button onclick="updateEntry(\'events\','+i+')">'+(x.done?'Reopen':'Mark done')+'</button><button onclick="updateEntry(\'events\','+i+',true)">Delete</button></div></article>').join('')+'</section>'
}
function activityScreen(){
 page.innerHTML='<section class="card">'+heading('Your briefing','Drawn from your local records and monitored funds.')+select('Period','duration',[['7','Past week'],['30','Past 30 days']])+'<div id="brief"></div><div class="choices">'+link('alerts','Manage alerts')+link('calendar','Set a reminder')+'</div></section><section class="card">'+heading('Still open')+attention()+guest()+'<div class="choices">'+link('resolve','Track a SIP')+link('journal','Review a decision')+link('library','Saved work')+'</div><button class="quiet" id="erase">Clear my data</button></section>'
 const period=page.querySelector('select')
 period.onchange=()=>{
  const start=new Date(Date.parse(today())-(Number(period.value)-1)*86400000).toISOString().slice(0,10)
  const within=d=>d>=start&&d<=today()
  const alerts=(profile?.alerts||[]).filter(a=>within(a.day))
  $('brief').innerHTML=line('SIP cases by debit date',issues().filter(x=>within(x.date)).length)+line('Journal entries',(notebook.notes||[]).filter(x=>within(x.date)).length)+line('Topics passed',Object.values(notebook.scores||{}).filter(x=>within(x.date)).length)+line('Fund alerts',alerts.length)+alerts.map(a=>line(a.fund+' · '+a.kind,a.before+' → '+a.after)).join('')+line('Scheduled items',(notebook.events||[]).filter(x=>within(x.date)).length)+link('learn','Review a concept')
 }
 period.onchange()
 $('erase').onclick=async()=>{
  if(!confirm(profile?'Clear account activity, alerts, watchlist and saved work? Your login and separate guest stars remain.':'Clear this tab’s work and guest stars in this browser?'))return
  try{
   if(profile){await accountRequest('/all',null,'DELETE');authChannel.postMessage('changed')}
   else localStorage.removeItem('iq-watch')
   clearHomeChat()
   location.reload()
  }catch(err){alert(err.message)}
 }
}
function journalScreen(){
 page.innerHTML='<section class="card">'+heading('Before you decide','Leave out account numbers and personal identifiers.')+guest()+'<form id="note">'+input('Decision','title','','text','required maxlength="100"')+input('Time horizon','horizon')+'<label>Why and what do you expect?<textarea name="why" rows="4" required maxlength="1800"></textarea></label>'+input('What could change your mind?','trigger')+'<button class="primary">Save reflection</button></form></section><section class="card">'+(notebook.notes?.length?heading('Revisit your thinking','Add an outcome after reviewing the decision.'):emptyPanel('file','No reflections yet','Save your first decision to review the outcome here.'))+(notebook.notes||[]).map((x,i)=>'<article class="entry"><small>'+day(x.date)+' · '+esc(x.horizon)+'</small><h3>'+esc(x.title)+'</h3><p>'+esc(x.why)+'</p><p>Review trigger · '+esc(x.trigger)+'</p><p>'+esc(x.outcome||'')+'</p><div class="choices"><button onclick="outcome('+i+')">Review outcome</button><button onclick="addEvent(notebook.notes['+i+'].title)">Set review date</button><button onclick="updateEntry(\'notes\','+i+',true)">Delete</button></div></article>').join('')+'</section>'
 $('note').onsubmit=async e=>{
  e.preventDefault()
  const item={date:today(),...fields(e.target)}
  if(await persist(s=>(s.notes??=[]).unshift(item)))journalScreen()
 }
}
function outcome(i){
 show('What happened?','<form id="reviewNote"><textarea rows="5" required maxlength="1500">'+esc(notebook.notes[i].outcome||'')+'</textarea><button class="primary">Save review</button></form>')
 $('reviewNote').onsubmit=async e=>{
  e.preventDefault()
  const v=e.target.elements[0].value
  if(await persist(s=>s.notes[i].outcome=v)){modal.close();journalScreen()}
 }
}
const concepts=[
 ['Diversification','Two funds can own the same company.','दो फंड एक ही कंपनी में निवेश कर सकते हैं।','Do funds mein same company ho sakti hai.','Check the holdings, then add your exposure across funds.','Multiply each fund weight by its weight in the portfolio and sum across funds.','Does owning two funds rule out overlap?','No'],
 ['TER','The total expense ratio measures recurring fund expenses.','TER फंड के सालाना खर्च का अनुपात है।','TER fund ka annual expense ratio hai.','At a constant ₹10,000, 1% represents roughly ₹100 a year.','Compare like-for-like plans and dates. Historical NAVs already reflect fund expenses.','Is 1% of ₹10,000 equal to ₹100?','Yes'],
 ['XIRR','XIRR accounts for when money entered and left.','XIRR में लेनदेन की तारीखें मायने रखती हैं।','XIRR mein payment ki dates matter karti hain.','Absolute return alone misses the timing of instalments.','XIRR solves for an annual discount rate giving zero net present value. Multiple solutions can exist.','Can changing payment dates change XIRR?','Yes'],
 ['Volatility','A price can fluctuate even if it finishes unchanged.','कीमत घटकर वापस आ सकती है।','Price gir ke wapas aa sakta hai.','A fall from ₹100 to ₹80 is a 20% drawdown.','Returning from ₹80 to ₹100 requires 25% growth because the base is smaller.','Does a 20% gain fully reverse a 20% fall?','No'],
 ['NAV','Net asset value is the value per fund unit.','NAV एक यूनिट का मूल्य है।','NAV ek unit ki value hai.','At ₹50 per unit, ₹1,000 buys 20 units before charges.','Net assets divided by outstanding units gives NAV. A lower NAV alone does not indicate better value.','Does ₹1,000 buy 20 units at ₹50 before charges?','Yes'],
 ['SIP','A systematic investment plan schedules repeat investments.','SIP नियमित निवेश का तरीका है।','SIP regular investment ka tareeka hai.','An instalment and the resulting unit allocation are separate records.','For each instalment, reconcile the amount applied, applicable NAV and units allotted.','Does a bank debit alone confirm allotment?','No']
]
// A second preference or quiz answer can arrive while the first POST is in flight.
// Capture each selection immediately and serialize edits against the latest revision.
let lessonWrites=Promise.resolve(), pendingPrefs
function saveLesson(change){
 const owner=profile?.id
 const write=()=>owner===profile?.id&&persist(change)
 lessonWrites=lessonWrites.then(write,write)
 return lessonWrites
}
function learnScreen(i=0){
 const prefs=pendingPrefs&&pendingPrefs.owner===profile?.id?pendingPrefs.values:notebook
 const scores=notebook.scores||{}
 page.innerHTML='<section class="card">'+heading('Knowledge map',Object.keys(scores).length+' of '+concepts.length+' topics passed · select a term on any page to explain it.')+guest()+'<div class="choices">'+concepts.map(([name],j)=>'<button onclick="learnScreen('+j+')">'+(scores[j]?'✓ ':'')+name+'</button>').join('')+'</div>'+(report?.assets?.length?line('Exposure to '+report.assets[0].name,(100*report.assets[0].amount/report.total).toFixed(2)+'%')+link('xray','Review the holdings behind this figure'):link('xray','Use your portfolio'))+'</section><section class="card"><form id="prefs">'+select('Explanation','level',['Beginner','Intermediate','Advanced'],prefs.level)+select('Opening definition','language',['English','Hindi','Hinglish'],prefs.language)+'</form><div id="topic"></div></section>'
 const form=$('prefs')
 function refresh(){
  const {level,language}=fields(form),c=concepts[i]
  $('topic').innerHTML='<h2>'+c[0]+'</h2><p>'+c[1+['English','Hindi','Hinglish'].indexOf(language)]+'</p>'+(level==='Beginner'?'':'<p>'+c[4]+'</p>')+(level==='Advanced'?'<p>'+c[5]+'</p>':'')+'<h3>'+c[6]+'</h3><div class="choices"><button>Yes</button><button>No</button></div><p id="feedback"></p>'
  $('topic').querySelectorAll('button').forEach(b=>b.onclick=async()=>{
   const ok=b.textContent===c[7],feedback=$('feedback')
   if(ok&&!await saveLesson(s=>(s.scores??={})[i]={date:today()}))return
   if(!feedback.isConnected)return
   if(ok)learnScreen(i)
   if(ok&&view==='learn')$('feedback').textContent='Correct. '+c[4]
   else feedback.textContent='Try again. '+c[5]
  })
 }
 form.onchange=async()=>{
  refresh()
  const edit={owner:profile?.id,values:fields(form)}
  pendingPrefs=edit
  const saved=await saveLesson(s=>Object.assign(s,edit.values))
  if(pendingPrefs===edit){
   pendingPrefs=undefined
   if(!saved&&form.isConnected)learnScreen(i)
  }
 }
 refresh()
}
const explainButton=document.createElement('button')
explainButton.id='explainTerm'
explainButton.className='primary'
explainButton.hidden=true
document.body.append(explainButton)
document.addEventListener('selectionchange',()=>{
 const term=String(getSelection()).trim()
 explainButton.hidden=modal.open||term.length<2||term.length>60
 if(explainButton.hidden)return
 explainButton.textContent='Explain “'+term+'”'
 explainButton.onmousedown=e=>e.preventDefault()
 explainButton.onclick=()=>{
  const entry=concepts.find(c=>c[0].toLowerCase()===term.toLowerCase())
  if(entry)show(entry[0],'<p>'+entry[1]+'</p><p>'+entry[4]+'</p><p>'+entry[5]+'</p>')
  else ask('What does '+term+' mean?')
  explainButton.hidden=true
 }
})
