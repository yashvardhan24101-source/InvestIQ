const {chromium}=require('playwright')
;(async()=>{const b=await chromium.launch({channel:'chrome'})
try{for(const width of [375,1366]){
const p=await b.newPage({viewport:{width,height:820}})
p.on('pageerror',e=>console.log(e.message));p.on('response',r=>{if(r.status()>=400)console.log(r.status(),r.url())})
for(const route of ['overview','dashboard','money','xray','trading','signin','explore','chat']){
await p.goto((process.argv[2]||'http://127.0.0.1:8771')+'/#'+route)
await p.waitForTimeout(330)
console.log(width,route,(await p.locator('#page').innerText()).slice(0,40))}
}}finally{await b.close()}})()
