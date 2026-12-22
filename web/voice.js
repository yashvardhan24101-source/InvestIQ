let englishModel
function getEnglishModel(){
 if(!englishModel)englishModel=new Promise((resolve,reject)=>{
  if(window.Vosk)return resolve()
  const script=document.createElement('script')
  script.src='/vendor/vosk.js'
  script.onload=resolve
  script.onerror=reject
  document.head.append(script)
 }).then(()=>new Promise((resolve,reject)=>{
  const model=new Vosk.Model(location.origin+'/vendor/english.tar.gz',-1)
  const timeout=setTimeout(fail,25000)
  function fail(){
   clearTimeout(timeout)
   model.terminate()
   reject(new Error('Speech model unavailable'))
  }
  model.on('load',message=>{
   if(!message.result)return fail()
   clearTimeout(timeout)
   resolve(model)
  })
 })).catch(error=>{
  englishModel=null
  throw error
 })
 return englishModel
}

// Match the events used by the voice dialog. Audio never leaves this browser.
class LocalDictation {
 async start(){
  try{
   this.context=new AudioContext({sampleRate:16000})
   const [,model]=await Promise.all([this.context.resume(),getEnglishModel(),this.context.audioWorklet.addModule('/voice-frames.js')])
   if(this.done)return
   const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1}})
   if(this.done){stream.getTracks().forEach(t=>t.stop());return}
   this.stream=stream
   const ctx=this.context
   const recognizer=this.recognizer=new model.KaldiRecognizer(ctx.sampleRate)
   recognizer.on('result',({result})=>{
    if(this.done)return
    const text=result.text.trim()
    if(!text&&!this.stopping)return
    this.abort()
    if(text)this.onresult({results:[[{transcript:text}]]})
    else this.onend()
   })
   recognizer.on('partialresult',({result})=>{
    if(!this.done&&result.partial)this.onpartial(result.partial)
   })
   const frames=this.frames=new AudioWorkletNode(ctx,'voice-frames')
   frames.port.onmessage=({data})=>{
    if(!this.done&&!this.stopping)recognizer.acceptWaveformFloat(data,ctx.sampleRate)
   }
   ctx.createMediaStreamSource(stream).connect(frames).connect(ctx.destination)
   this.onstart()
  }catch(e){
   if(this.done)return
   this.abort()
   this.onerror({error:e.name==='NotAllowedError'?'not-allowed':e.name==='NotFoundError'?'audio-capture':'local'})
  }
 }
 stop(){
  if(!this.recognizer){this.abort();this.onend();return}
  this.stopping=true
  this.stream.getTracks().forEach(t=>t.stop())
  this.recognizer.retrieveFinalResult()
 }
 abort(){
  if(this.done)return
  this.done=true
  this.stream?.getTracks().forEach(t=>t.stop())
  this.frames?.disconnect()
  this.frames?.port.close()
  this.recognizer?.remove()
  this.context?.close()
 }
}
