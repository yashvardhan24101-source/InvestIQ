let issueSeed='',claimSeed='',issueIndex=0,splitAt=0
const issues=()=>notebook.issues||[]
const nowLabel=()=>new Date().toLocaleString()
const boundary='https://investor.sebi.gov.in/pdf/Fake%20trading%20app%20scam%20Landscape.pdf'
function resolveScreen(){
 page.innerHTML='<section class="card"><div class="row">'+heading('Where is my SIP?')+'<button class="outline" onclick="newIssue()">New check</button></div>'+guest()+'<div id="cases"></div></section><section class="card" id="case"></section>'
 $('cases').innerHTML=issues().map((x,i)=>'<button class="record entry" onclick="caseDetails('+i+')">'+esc(x.platform)+' · '+day(x.date)+'<small>'+esc(x.status)+'</small></button>').join('')
 if(!issues().length||issueSeed)newIssue()
 else caseDetails(Math.max(0,Math.min(issueIndex,issues().length-1)))
}
function newIssue(){
 issueIndex=-1
 const seed=issueSeed
 issueSeed=''
 const values={}
 const steps=[select('Which platform?','platform',['Groww','Zerodha Coin','Other'],/coin|zerodha/i.test(seed)?'Zerodha Coin':'Groww'),
 input('Debit date','date',today(),'date','max="'+today()+'" required'),
 input('Scheduled SIP date','order',today(),'date','required'),
 input('SIP amount (₹)','amount',seed.match(/(?:₹|INR)\s*([\d,]+)/i)?.[1].replaceAll(',','')||'','number','min="0.01" step="0.01" required'),
 select('Payment status','payment',['Unsure','Debit confirmed','Payment failed']),
 select('Last confirmed stage','stage',['Unknown','Order placed','Units allotted','Visible in portfolio'])]
 let n=0
 function step(){
  $('case').innerHTML='<small>Payment check '+(n+1)+' of '+steps.length+'</small><progress aria-label="Payment check" value="'+(n+1)+'" max="'+steps.length+'"></progress><form id="step">'+steps[n]+'<div class="row"><button type="button" id="back" '+(!n?'disabled':'')+'>Back</button><button class="primary">'+(n===steps.length-1?'Investigate':'Continue')+'</button></div></form>'
  const form=$('step')
  const field=form.elements[0]
  if(Object.hasOwn(values,field.name))field.value=values[field.name]
  $('back').onclick=()=>{Object.assign(values,fields(form));n--;step()}
  form.onsubmit=async e=>{
   e.preventDefault();Object.assign(values,fields(form))
   if(n<steps.length-1){n++;return step()}
   const record={...values,status:'Awaiting confirmation',events:[{at:nowLabel(),note:'Check opened · '+values.payment+' · '+values.stage}]}
   if(await persist(s=>(s.issues??=[]).unshift(record))){issueIndex=0;resolveScreen()}
  }
 }
 step()
}
async function caseDetails(i){
 issueIndex=i
 const x=issues()[i],target=$('case')
 const key=x.platform==='Groww'?'grow':x.platform==='Zerodha Coin'?'coin':null
 const evidence=key?await api('reference/'+key).catch(()=>[]):[]
 if(!target.isConnected||i!==issueIndex)return
 const text=x.payment==='Payment failed'?'Check the payment failure status and bank reversal before assuming an order was placed.':
 x.stage==='Visible in portfolio'?'You reported that the units are visible. Confirm resolution when ready.':
 key==='grow'?'Check Orders in progress on your SIP date. Groww says to contact support if the problem persists beyond two working days after debit.':
 key==='coin'?'Check order completion separately from the holdings display. Coin describes a possible delay while Console reconciles units.':
 'Use your provider’s verified support page. No platform-specific timing is available.'
 target.innerHTML=heading(x.platform+' · '+rupees(x.amount),x.status)+'<p>'+esc(text)+'</p>'+
 [['Bank debit',x.payment==='Debit confirmed'],['Order placed',x.stage==='Order placed'],['Units allotted',x.stage==='Units allotted'],['Portfolio display',x.stage==='Visible in portfolio']].map(([label,ok])=>'<div class="row entry">'+label+'<small>'+(ok?'✓ Confirmed':'Unconfirmed')+'</small></div>').join('')+
 (evidence.length?'<details><summary>Broker guidance</summary>'+evidence.map(h=>'<p>'+esc(h.text)+'</p>').join('')+'<a href="'+esc(evidence[0].url)+'" target="_blank" rel="noopener">Open official help ↗</a></details>':'')+
 '<div class="choices"><button id="draft">Draft request</button><button id="caseReminder">Set check date</button><button id="finish">'+(x.closed?'Reopen':'Confirm resolved')+'</button></div>'+
 '<h3>Timeline</h3>'+x.events.map(e=>'<p class="entry"><small>'+esc(e.at)+'</small><br>'+esc(e.note)+'</p>').join('')+
 '<form id="reply"><label>Support reply or update<textarea rows="4" name="note" required maxlength="2500" placeholder="Paste a redacted reply or add an update"></textarea></label><button type="button" class="outline" id="attachReply">Use reviewed pages</button>'+
 select('Status','status',['Awaiting confirmation','Request submitted','Waiting for provider','Reply received'],x.status)+'<button class="primary" '+(x.closed?'disabled':'')+'>Add to timeline</button></form>'
 const record=async (note,status,closed=false)=>{
  if(await persist(s=>{
   const item=s.issues[i];item.events.push({at:nowLabel(),note});item.status=status;item.closed=closed
  }))resolveScreen()
 }
 $('finish').onclick=()=>record(x.closed?'Reopened':'Resolution confirmed by user',x.closed?'Awaiting confirmation':'Resolved',!x.closed)
 $('caseReminder').onclick=()=>addEvent('SIP check · '+x.platform)
 $('attachReply').onclick=()=>{
  if(reviewed.length)$('reply').note.value=reviewed.join('\n').slice(0,2500)
  else location.hash='analyze'
 }
 $('reply').onsubmit=async e=>{
  e.preventDefault()
  const {note,status}=fields(e.currentTarget)
  await record(mask(note),status)
  if(key&&status==='Reply received')switchChat({},(x.platform+' SIP '+x.stage+' '+mask(note)).slice(0,355))
 }
 $('draft').onclick=()=>{
  const content='Subject: SIP status request for '+day(x.order)+'\n\nHello '+x.platform+' support,\nPlease confirm the status of my '+rupees(x.amount)+' SIP scheduled for '+day(x.order)+'.\nPayment status on '+day(x.date)+': '+x.payment+'. Last known order stage: '+x.stage+'.\nReference: [enter in the official support portal]\nPlease confirm the allotment or reversal status and the next step.\nThank you.'
  show('Review support request','<textarea id="letter" rows="12"></textarea><p>Attach a redacted payment receipt and order status screenshot if available. Submit through the official provider channel.</p><button id="logDraft" class="primary">Save draft to timeline</button>')
  $('letter').value=content
  $('logDraft').onclick=()=>{const note=mask($('letter').value);modal.close();record(note,x.status,x.closed)}
 }
}
function claimScreen(){
 page.innerHTML='<section class="card">'+heading('Check a suspicious offer','Paste a message or use reviewed pages from Analyzer.')+'<textarea id="claim" aria-label="Claim to check" rows="8" placeholder="Paste the exact claim…"></textarea><div class="choices"><button id="usePages">Use reviewed text</button><button class="primary" id="runClaim">Check warning signs</button></div></section><section class="card" id="warningList" aria-live="polite">'+heading('Evidence check','No payment or website will be opened.')+'</section>'
 $('claim').value=claimSeed;claimSeed=''
 const resetFlags=()=>$('warningList').innerHTML=heading('Evidence check','Check the updated text to see warning signs.')
 $('claim').oninput=resetFlags
 $('usePages').onclick=()=>{
  if(!reviewed.length){location.hash='analyze';return}
  $('claim').value=reviewed.join('\n')
  resetFlags()
 }
 $('runClaim').onclick=()=>{
  const s=$('claim').value.trim()
  if(!s){
   $('warningList').innerHTML=heading('Add a claim first','Paste an offer or use text from a reviewed page.')
   $('claim').focus()
   return
  }
  const checks=[
   [/guarantee\w*|assured|risk[- ]?free|double your|100% profit|पक्का/i,'Promised returns','Verify the scheme documents and risk disclosures.'],
   [/\b(?:https?:\/\/|www\.)\S+|[\w-]+\.(?:in|com|net|org|xyz|top)\b/i,'Unverified domain','Check spelling and find the provider independently.'],
   [/registered|SEBI|INA\d+|INH\d+/i,'Registration claim','Match the registration number, legal name and contact details in the official register.'],
   [/celebrity|impersonat|CEO|exclusive group|expert|whatsapp|telegram/i,'Possible impersonation','Confirm identity using contact details published by the institution.'],
   [/personal account|UPI|send money|release fee|transfer now|pay directly/i,'Payment request','Check the payee through the official provider.'],
   [/\.apk|install|download|screen shar/i,'Software request','Verify the app publisher and distribution channel.']]
  // Exclude explicit disclaimers only from the promised-returns check.
  // Keep any affirmative promise elsewhere in the same notice visible.
  const promises=s.replace(/\b(?:(?:does|do|can|will)\s+not|cannot|never)\s+(?:assure\s+or\s+)?guarantee\s+(?:any\s+)?returns?\b|\b(?:no\s+(?:guaranteed|assured)\s+returns?|returns?\s+(?:are|is)\s+not\s+(?:guaranteed|assured))\b/gi,' ')
  const flags=checks.flatMap(([pattern,name,action],i)=>{
   const match=(i===0?promises:s).match(pattern)
   return match?[[match[0],name,action]]:[]
  })
  $('warningList').innerHTML=heading(flags.length+(flags.length===1?' warning sign':' warning signs'),'A text check cannot establish safety or authenticate an identity.')+flags.map(([match,name,action])=>'<div class="entry"><b>'+name+'</b> <mark>'+esc(match)+'</mark><p>'+action+'</p></div>').join('')+
   '<p><a href="'+boundary+'" target="_blank" rel="noopener">SEBI scam warning ↗</a></p><a href="https://www.sebi.gov.in/intermediaries.html" target="_blank" rel="noopener">SEBI intermediaries ↗</a><div class="choices">'+link('explore','Test a return assumption')+'</div>'
 }
 if($('claim').value)$('runClaim').click()
}
function comparison(){
 const samples=['Groww\nParag Parikh Flexi Cap Fund\nDirect Plan\nDate 17 Dec 2026\nXIRR 8%\nBER 0.52%', 'Zerodha\nParag Parikh Flexi Cap Fund\nDirect Plan\nDate 17 Dec 2026\nAbsolute return 8%\nTER 0.68%']
 page.innerHTML='<section class="card full">'+heading('Compare two records','Upload through Analyzer, then choose the two pages to check. Edit any extraction errors here.')+
 '<div class="choices">'+link('analyze','Choose files')+'<button id="samplePair">Try sample</button></div><div class="two">'+[0,1].map(i=>'<div>'+select('Record '+(i+1),'pick'+i,[['','Paste below'],...reviewed.map((_,j)=>[String(j),'Page '+(j+1)])],String(i))+'<textarea aria-label="Text for record '+(i+1)+'" rows="7" id="pair'+i+'"></textarea></div>').join('')+'</div><button class="primary" id="match">Compare fields</button><div id="matched" aria-live="polite"></div></section>'
 const areas=[$('pair0'),$('pair1')]
 areas.forEach((el,i)=>{
  el.value=reviewed[i]||''
  const pick=document.querySelector('[name=pick'+i+']')
  pick.onchange=()=>{el.value=reviewed[pick.value]||'';$('matched').innerHTML=''}
  el.oninput=()=>{pick.value='';$('matched').replaceChildren()}
 })
 $('samplePair').onclick=()=>{areas.forEach((el,i)=>{el.value=samples[i];el.oninput()});$('match').click()}
 $('match').onclick=async()=>{
  const texts=areas.map(el=>mask(el.value))
  if(texts.some(t=>!t.trim()))return $('matched').textContent='Enter both records.'
  const target=$('matched')
  target.textContent='Comparing records…'
  target.scrollTop=0
  let rows
  try{rows=await api('analyze',{pages:texts})}catch(err){
   if(texts.every((text,i)=>mask(areas[i].value)===text))target.textContent=err.message
   return
  }
  if(!target.isConnected||texts.some((text,i)=>mask(areas[i].value)!==text))return
  const results=rows.map((r,i)=>{
   const get=pattern=>(texts[i].match(pattern)||[]).join(' · ')
   return {'Fund':r.funds.map(k=>Object.values(disclosures)[0][k]||k).join(', ')||get(/[^\n]*\bFund\b/ig),'Plan':r.plans.join(', '),'Dates':r.dates.join(', '),'NAV date':get(/NAV\s*(?:as on|date|on)[^\n]+/ig),'Transactions':get(/(?:deposit|withdrawal|purchase|redemption|debit|units)[^\n]*/ig),'Amounts':r.amounts.join(', '),'Return method':get(/XIRR|absolute return|CAGR/ig),'Return figure':get(/(?:XIRR|absolute return|CAGR)\s*[:=]?\s*-?[\d.]+%/ig),'Fee measure':r.rates.map(x=>x.basis).join(', '),'Fees':r.rates.map(x=>x.value+'%').join(', ')}
  })
  const diff=[]
  const html=Object.keys(results[0]).map(k=>{
   const [a,b]=results.map(r=>r[k])
   const mismatch=a&&b&&a.toLowerCase()!==b.toLowerCase()
   if(mismatch)diff.push(k)
   return '<tr class="'+(mismatch?'different':'')+'"><td>'+k+'</td><td>'+esc(a||'Unknown')+'</td><td>'+esc(b||'Unknown')+'</td></tr>'
  }).join('')
  $('matched').innerHTML='<p>'+(diff.length?'Different fields: '+diff.join(', ')+'.':'No confirmed difference in identified fields.')+' Unknown fields require confirmation.</p>'+
   (diff.includes('Fee measure')?'<p>Base and total expenses cover different cost components. This comparison alone cannot show a fee increase.</p>':'')+
   (diff.includes('Return method')?'<p>Return methods differ. Absolute return reports a total change. XIRR annualizes dated cash flows.</p>':'')+
   '<table><tr><th>Field</th><th>First</th><th>Second</th></tr>'+html+'</table><div class="choices">'+link('learn','Understand returns')+link('tools','Calculate fee impact')+'</div>'
 }
}
