const assert=require('node:assert/strict')
const vm=require('node:vm')
const ctx={}
vm.runInNewContext(require('node:fs').readFileSync(__dirname+'/web/trading.js','utf8'),ctx)
const b=ctx.paperStart([{symbol:'A',close:100},{symbol:'B',close:50}])
const tick={price:10000,ts:1000,now:1001,closeAt:2000,received:Date.now(),usable:true}
assert(ctx.paperReady(tick))
for(const bad of [{usable:false},{ts:900},{received:Date.now()-21000},{closeAt:1001}]){
 assert(!ctx.paperReady({...tick,...bad}))
}
b.positions[0]={qty:10,cost:100000}
b.orders=[{side:'Sell',index:0,qty:4,target:11000},{side:'Buy',index:1,qty:5,target:4900}]
assert.equal(ctx.paperFree(b,0,'Buy'),9975500)
assert.equal(ctx.paperFree(b,0,'Sell'),6)
assert.equal(ctx.paperFree(b,1,'Sell'),0)
console.log('PASS: ticket availability and quote age')
