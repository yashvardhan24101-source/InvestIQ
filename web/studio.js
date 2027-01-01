let disclosures, month, report, portfolio, reviewed=[], drafts=[], scanStatus='', scanning=false
let positions=[{scheme:'PPFCF',amount:''}],mode='Current value'
let turns=[], context={}, pending=false, chatEpoch=0
let queuedAnalyzerFiles

function openAnalyzerFiles(files){
 if(!files.length)return
 queuedAnalyzerFiles=files
 navigateTo('analyze')
}

function studio(screen){
 if(screen==='chat')return chatScreen()
 if(screen==='analyze'){
  const files=queuedAnalyzerFiles
  queuedAnalyzerFiles=undefined
  analyzer()
  if(files)readFiles(files)
  return
 }
 return portfolioScreen()
}
function switchChat(state={},question=''){
 chatEpoch++
 pending=false
 turns=[]
 context=state
 if(view!=='chat')location.hash='chat'
 else chatScreen()
 if(question)sendQuestion(question)
}
function ask(question){
 switchChat({},question)
}
function answerMarkup(answer){
 return '<small>'+esc(answer.label||(answer.used?'Local AI · selected excerpt':'Document search'))+'</small><p>'+esc(answer.text)+'</p>'+
 (answer.hits||[]).map(hit=>'<details><summary>'+esc(hit.title)+' · '+esc(hit.locator)+'</summary><p>'+esc(hit.text)+'</p>'+
 (/^https:\/\//.test(hit.url)?'<a target="_blank" rel="noopener" href="'+esc(hit.url)+'">Open source ↗</a>':'')+'</details>').join('')
}
function chatScreen(){
 const scope=context.topic==='document'?'Reviewed pages':context.topic==='portfolio'?'X-Ray results':'Financial research'
 page.innerHTML=chartCard()+'<section class="card talk"><div class="row sectiontitle"><h2>'+scope+'</h2><button class="outline" onclick="switchChat()">New chat</button></div>'+
 '<div id="messages"></div>'+askbox().replace('ask(this.question.value)','sendQuestion(this.question.value)')+'</section>'+
 '<aside class="card"><h2>Ask with context</h2><div class="choices">'+
 (reviewed.length?'<button onclick="switchChat({topic:\'document\'})">Use reviewed pages →</button>':'<a href="#analyze">Analyze a document →</a>')+
 (portfolio?'<button onclick="switchChat({topic:\'portfolio\'})">Use my X-Ray →</button>':'<a href="#xray">Build a portfolio →</a>')+
 '</div><p class="muted">Conversation stays in this tab. Start a new chat to change topics. Document and portfolio answers use your last reviewed inputs.</p></aside>'
 page.querySelector('aside .muted').textContent='Chats stay in this tab until you save them. Start a new chat to change topics.'
 page.querySelector('aside').insertAdjacentHTML('beforeend','<div class="choices"><button id="saveChat" onclick="saveSnapshot(\'chat\')">Save conversation</button><a href="#library">My library →</a></div>')
 mountChart()
 $('saveChat').disabled=pending||!turns.length
 const box=$('messages')
 if(!turns.length){
  box.innerHTML='<div class="welcome">'+icon('spark')+'<h2>What would you like to understand?</h2><div id="chips"></div></div>'
  suggestions(context.topic==='document'?['Show fee details','Find the exit deadline']:context.topic==='portfolio'?['Largest holding','Show overlap','Top industries']:['Project a ₹5,000 monthly SIP for 10 years at 8%',...prompts])
 }
 for(const turn of turns){
  const question=document.createElement('div')
  question.className='bubble'
  question.textContent=turn.q
  box.append(question)
  if(!turn.answer)continue
  const a=turn.answer
  const message=document.createElement('article')
  message.innerHTML=answerMarkup(a)
  const actions=document.createElement('div')
  actions.className='choices'
  ;(a.hits||[]).forEach((h,i)=>{
   const b=document.createElement('button')
   b.textContent='Evidence '+(i+1)+(h.fetched?' / retrieved '+String(h.fetched).slice(0,10):' / date unverified')
   b.onclick=()=>evidence(h)
   actions.append(b)
  })
  actions.insertAdjacentHTML('beforeend',/debit|missing/i.test(turn.q)?link('resolve','Track SIP'):/scam|fraud/i.test(turn.q)?link('claim','Review offer'):link('learn','Explore concepts'))
  message.append(actions)
  box.append(message)
 }
 if(pending)box.insertAdjacentHTML('beforeend','<p class="muted">Checking the evidence…</p>')
 else if(turns.length){
  box.insertAdjacentHTML('beforeend','<div id="chips"></div>')
  suggestions(Array.isArray(turns.at(-1).answer?.follow)?turns.at(-1).answer.follow:[])
 }
 box.scrollTop=box.scrollHeight
 if(turns.length&&page.querySelector('.talk').getBoundingClientRect().bottom>innerHeight)page.querySelector('.talk').scrollIntoView({block:'nearest'})
 page.querySelector('textarea').disabled=pending
 page.querySelector('.askbox button').disabled=pending
}
function suggestions(list){
 for(const q of list){
  const b=document.createElement('button')
  b.className='outline'
  b.textContent=q
  b.onclick=()=>sendQuestion(q)
  $('chips').append(b)
 }
}
async function sendQuestion(q){
 if(pending||q.trim().length<2)return
 const epoch=chatEpoch
 pending=true
 const turn={q}
 turns.push(turn)
 if(view==='chat')chatScreen()
 try{
  const input={question:q,state:context}
  if(context.topic==='document')input.pages=reviewed
  if(context.topic==='portfolio')input.portfolio=portfolio
  const a=await api('chat',input)
  if(epoch!==chatEpoch)return
  turn.answer=a
  context=a.state
 }catch(err){turn.answer={text:err.message,hits:[],label:'Could not answer'}}
 if(epoch!==chatEpoch)return
 pending=false
 if(view==='chat')chatScreen()
 else if($('plot')&&chart.length)draw()
}
function analyzer(){
 page.innerHTML='<section class="card"><h2>Check a screenshot or notice</h2><p class="sub">Two files maximum (JPG, PNG or PDF), 30 pages combined. 10 MB per file.</p>'+
 '<label class="drop" id="drop">Choose files or drop them here<input type="file" id="files" accept="image/jpeg,image/png,application/pdf" multiple></label>'+
 '<div class="row"><button class="outline" id="sample">Try sample text</button><button id="clear">Clear pages</button></div><p class="muted" id="progress" role="status"></p><div id="drafts"></div>'+
 '<p class="muted">Files stay in your browser. '+(data.preview?'InvestIQ receives the reviewed text when you select Analyze. Remove personal details first.':'Review the text and remove personal details before local analysis.')+'</p><button class="primary" id="review">Analyze reviewed text →</button></section>'+
 '<section class="card"><h2>Findings</h2><div id="findings" aria-live="polite"><p class="sub">Dates, amounts, fee checks and important clauses appear here.</p></div></section>'
 $('progress').textContent=scanStatus
 $('files').onchange=e=>readFiles([...e.target.files])
 $('drop').ondragover=e=>e.preventDefault()
 $('drop').ondrop=e=>{e.preventDefault();readFiles([...e.dataTransfer.files])}
 $('clear').onclick=()=>{drafts=[];resetReview();scanStatus='';analyzer()}
 $('sample').onclick=()=>{
  resetReview()
  drafts=['Parag Parikh Flexi Cap Fund\nDirect Plan · 17 Dec 2026\nTER: 0.68%\nBER: 0.52%\nINR 1,00,000']
  scanStatus='Example for testing · edit any value below'
  analyzer()
 }
 $('review').onclick=review
 for(const id of ['files','sample','clear','review'])$(id).disabled=scanning
 if(!scanning){
  if(!drafts.length)drafts=['']
  drafts.forEach((text,i)=>{
   const label=document.createElement('label')
   label.textContent='Page '+(i+1)
   const area=document.createElement('textarea')
   area.value=text;area.placeholder='Or paste text from a statement…'
   area.oninput=()=>{progress('');drafts[i]=area.value;resetReview();$('findings').textContent='Analyze again to update the findings.'}
   label.append(area);$('drafts').append(label)
  })
  if(reviewed.length)review()
 }
}
function resetReview(){
 reviewed=[]
 if(context.topic==='document'){chatEpoch++;turns=[];context={};pending=false}
}
function progress(msg){
 scanStatus=msg
 if($('progress'))$('progress').textContent=msg
}
async function readFiles(files){
 if(scanning||!files.length)return
 if(files.length>2||files.some(f=>f.size>10485760||!['application/pdf','image/png','image/jpeg'].includes(f.type)))return progress('Choose up to two images or PDFs, each within 10 MB.')
 resetReview()
 scanning=true
 drafts=[]
 analyzer()
 let worker,doc
 async function ocr(image){
  progress('Reading page '+(drafts.length+1)+' with English OCR…')
  const path=location.origin+'/vendor/'
  worker??=await Tesseract.createWorker('eng',1,{workerPath:path+'worker.min.js',corePath:path+'tesseract-core-lstm.wasm.js',langPath:path,workerBlobURL:false})
  const result=await worker.recognize(image)
  return result.data.text
 }
 try{
  progress('Reading files locally…')
  for(const file of files){
  if(drafts.length>=30)throw Error('Page limit')
  if(file.type==='application/pdf'){
   const lib=await import('/vendor/pdf.min.mjs')
   lib.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.min.mjs'
   doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true}).promise
   if(drafts.length+doc.numPages>30)throw Error('Select at most 30 pages.')
   for(let n=1;n<=doc.numPages;n++){
    const p=await doc.getPage(n)
    const content=await p.getTextContent()
    let text=content.items.map(i=>i.str+(i.hasEOL?'\n':' ')).join('')
    if(text.trim().length<12){
     const size=p.getViewport({scale:1})
     const viewport=p.getViewport({scale:Math.min(2,2200/Math.max(size.width,size.height))})
     const c=document.createElement('canvas')
     c.width=viewport.width;c.height=viewport.height
     await p.render({canvasContext:c.getContext('2d'),viewport}).promise
     text=await ocr(c)
    }
    drafts.push(extractedDraft(text));p.cleanup()
   }
   await doc.destroy();doc=null
  }else{
    const image=await createImageBitmap(file)
    const c=document.createElement('canvas')
    const scale=Math.min(2,2400/Math.max(image.width,image.height))
    c.width=image.width*scale;c.height=image.height*scale
    c.getContext('2d').drawImage(image,0,0,c.width,c.height)
    image.close()
    drafts.push(extractedDraft(await ocr(c)))
   }
  }
  progress('Check names, dates and decimals before continuing.')
 }catch(err){
  drafts=[]
  progress(err.name==='PasswordException'?'Use an unlocked PDF.':'Could not read this file. Try a clear image, a PDF with up to 30 pages, or paste text.')
 }finally{
  scanning=false
  if(worker)worker.terminate()
  if(doc)doc.destroy()
  if(view==='analyze')analyzer()
 }
}
function extractedDraft(text){
 // PDF text layers often separate superscript ordinals from their dates.
 return mask(text).replace(/\b(\d{1,2})\s*(?:st|nd|rd|th)\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?),?\s+(\d{4})\b/gi,'$1 $2 $3')
}
function mask(s){
 return s.replace(/\b[A-Z]{5}\d{4}[A-Z]\b|[\w.+-]+@[\w.-]+|\b\d{9,18}\b|(?:folio|account|mobile|phone|pan)\s*(?:no\.?|number)?\s*[:#-]?\s*[\w/-]+/gi,'[hidden]')
}
async function review(){
 if(!drafts.some(t=>t.trim()))return progress('Add or paste text first.')
 if(drafts.join('').length>180000)return progress('Please shorten to 180,000 characters.')
 const copy=drafts.map(mask)
 try{
  const pages=await api('analyze',{pages:copy})
  if(view!=='analyze'||JSON.stringify(drafts.map(mask))!==JSON.stringify(copy))return
  progress('Analysis complete. See Findings for the results.')
  reviewed=copy
  const funds=Object.values(disclosures)[0]
  const findings=pages.map(p=>{
   const fields=[...p.funds.map(k=>funds[k]),...p.plans,...p.dates.map(day),...p.amounts]
   const fees=p.rates.map(r=>{
    let label='Need one supported fund, plan, date and fee type to compare.'
    if(r.reference!==undefined)label=(Number(r.value)===r.reference?'Matches':'Differs from')+' <a target="_blank" rel="noopener" href="'+esc(r.url)+'">PPFAS '+r.reference+'% ↗</a>'
    return '<div class="entry"><strong>'+esc(r.basis)+' '+esc(r.value)+'%</strong><p>'+label+'</p></div>'
   }).join('')
   return '<article><h3>Page '+p.page+'</h3><p>'+esc(fields.join(' · ')||'No supported fields identified.')+'</p>'+fees+p.passages.map(t=>'<blockquote>'+esc(t)+'</blockquote>').join('')+'</article>'
  })
  const detected=[...new Set(pages.flatMap(p=>p.funds))]
  const transfer=detected.length?'<button class="outline" id="transfer">Review funds in X-Ray →</button>':''
  $('findings').innerHTML='<div class="choices"><button class="primary" onclick="switchChat({topic:\'document\'})">Ask about these pages →</button>'+transfer+link('compare','Compare records')+link('claim','Check a claim')+'</div>'+findings.join('')+'<small>Fee checks use exact dates for the seven PPFAS funds. Base and total expense ratios measure different costs. Confirm deadlines in the original notice.</small>'
  if(transfer)$('transfer').onclick=()=>{
   const additions=detected.filter(k=>!positions.some(p=>p.scheme===k&&p.amount))
   positions=positions.filter(p=>p.amount).concat(additions.map(scheme=>({scheme,amount:''})))
   if(!positions.length)positions=detected.map(scheme=>({scheme,amount:''}))
   if(!month||!detected.every(k=>disclosures[month][k]))month=Object.keys(disclosures)[0]
   invalidate()
   location.hash='xray'
  }
 }catch(e){progress(e.message)}
}

function portfolioScreen(){
 page.innerHTML='<section class="card"><div class="row"><h2>Fund allocation</h2><button class="outline" id="demo">Try sample</button></div>'+
 '<label>Monthly disclosure<select id="month">'+Object.keys(disclosures).map(d=>'<option value="'+d+'" '+(month===d?'selected':'')+'>'+day(d)+'</option>').join('')+'</select></label>'+
 '<div class="seg" id="basis">'+['Current value','Monthly SIP'].map(s=>'<button class="'+(s===mode?'on':'')+'">'+s+'</button>').join('')+'</div>'+
 '<div id="positions"></div><button class="outline" id="add">+ Add fund</button> <button class="primary" id="run">Calculate X-Ray</button>'+
 '<p class="sub" id="warning" role="status">Coverage includes seven PPFAS schemes. Use the same valuation date for all amounts.</p></section>'+
 '<section class="card" id="summary"><h2>Portfolio breakdown</h2><p class="sub">Enter your amounts or try the sample portfolio to see your combined holdings.</p></section><section class="full" id="result"></section>'
 month=$('month').value
 $('month').onchange=e=>{month=e.target.value;invalidate();portfolioScreen()}
 $('basis').onclick=e=>{
  if(e.target.tagName==='BUTTON'&&mode!==e.target.textContent){
   mode=e.target.textContent;positions.forEach(p=>p.amount='');invalidate();portfolioScreen()
  }
 }
 $('demo').onclick=()=>{
  positions=[{scheme:'PPFCF',amount:60000},{scheme:'PPLCF',amount:40000}]
  mode='Current value';month=Object.keys(disclosures)[0];invalidate();portfolioScreen();calculate()
 }
 $('add').onclick=()=>{
  const scheme=Object.keys(disclosures[month]).find(k=>!positions.some(x=>x.scheme===k))
  if(scheme){positions.push({scheme,amount:''});invalidate();portfolioScreen()}
 }
 $('run').onclick=calculate
 $('add').disabled=positions.length>=Object.keys(disclosures[month]).length
 $('positions').innerHTML=positions.map((p,i)=>'<div class="allocation"><select aria-label="Fund '+(i+1)+'">'+Object.entries(disclosures[month]).map(([k,v])=>'<option value="'+k+'" '+(k===p.scheme?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select><input type="number" placeholder="₹ Amount" aria-label="Amount '+(i+1)+'" value="'+esc(p.amount)+'"><button aria-label="Remove fund" '+(positions.length===1?'disabled':'')+'>'+icon('close')+'</button></div>').join('')
 document.querySelectorAll('.allocation').forEach((row,i)=>{
  const [select,input,remove]=row.children
  positions[i].scheme=select.value
  input.oninput=()=>{positions[i].amount=input.value;invalidate()}
  select.onchange=()=>{positions[i].scheme=select.value;invalidate()}
  remove.onclick=()=>{positions.splice(i,1);invalidate();portfolioScreen()}
 })
 if(report)showReport()
}
function invalidate(){
 report=null;portfolio=null
 if(context.topic==='portfolio'){chatEpoch++;pending=false;turns=[];context={}}
 if(view==='xray'&&$('result')){$('warning').textContent='Use the same valuation date for all amounts.';$('result').innerHTML='';$('summary').textContent='Calculate again to see updated results.'}
}
async function calculate(){
 if(positions.some(p=>!(Number(p.amount)>0)))return $('warning').textContent='Enter a positive amount for each fund.'
 if(new Set(positions.map(p=>p.scheme)).size!==positions.length)return $('warning').textContent='Combine duplicate funds into one row.'
 const request=structuredClone({month,positions})
 try{
  const response=await api('xray',request)
  if(JSON.stringify(request)!==JSON.stringify({month,positions})||view!=='xray')return
  report=response;portfolio=request;showReport()
 }catch(e){if($('warning'))$('warning').textContent=e.message}
}
function showReport(){
 const r=report
 $('warning').textContent='Weights from '+day(r.day)+'. Only securities with usable ISINs and weights are included.'
 $('summary').innerHTML='<h2>'+mode+'</h2><div class="value">'+rupees(r.total)+'</div><p>'+r.assets.length+' identified securities · '+(100*r.coverage).toFixed(2)+'% covered</p><progress max="1" value="'+r.coverage+'"></progress>'+
 '<p class="muted">The remainder includes cash or unclassified positions. The amounts are estimates based on reported weights.</p><button class="primary" onclick="switchChat({topic:\'portfolio\'})">Ask about this X-Ray →</button><p><a target="_blank" rel="noopener" href="'+esc(r.url)+'">Original holdings workbook ↗</a></p>'
 const pairs=r.pairs.map(p=>'<div class="entry"><b>'+p.a+' + '+p.b+'</b><div class="row"><span>'+p.shared+' shared securities</span><strong>'+p.pct.toFixed(2)+'%</strong></div><progress max="100" value="'+p.pct+'"></progress></div>').join('')
 $('result').innerHTML='<div class="two"><article class="card"><h2>Weighted overlap</h2><p class="sub">Sum of the smaller holding weight for each shared security. Independent of the amounts invested.</p>'+ (pairs||'<p>Add another fund to compare.</p>')+'</article><article class="card"><h2>Industries and ratings</h2>'+r.groups.slice(0,6).map(([name,value])=>'<div class="row entry"><span>'+esc(name)+'</span><b>'+(value/r.total*100).toFixed(2)+'%</b></div>').join('')+'</article></div>'+
 '<section class="card"><h2>Underlying holdings</h2><p class="sub">Expand a row for the contribution from each fund.</p><input type="search" id="findStock" placeholder="Filter by security name or ISIN"><div id="stockRows"></div></section>'
 $('summary').insertAdjacentHTML('beforeend','<div class="choices"><button onclick="saveSnapshot(\'portfolio\')">Save portfolio</button><a href="#library">My library →</a></div>')
 $('findStock').oninput=stocks
 stocks()
}
function stocks(){
 const matches=report.assets.filter(x=>(x.name+' '+x.isin).toLowerCase().includes($('findStock').value.toLowerCase()))
 $('stockRows').innerHTML=matches.map(x=>'<details><summary>'+esc(x.name)+' · '+(100*x.amount/report.total).toFixed(2)+'% · '+rupees(x.amount)+'</summary><small>'+esc(x.isin)+'</small>'+Object.entries(x.parts).map(([k,v])=>'<p>'+esc(disclosures[month][k])+' ('+k+') · '+rupees(v)+'</p>').join('')+'</details>').join('')||'No matching security in the covered holdings.'
}
