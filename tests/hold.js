// Keeping the ball: browser = Python, the rule holds, and pressure makes it worse.
const fs=require("fs"),path=require("path"),web=path.join(__dirname,"..","web"),{PassModel:P}=require(path.join(web,"model.js")),assert=require("assert");
const M=JSON.parse(fs.readFileSync(path.join(web,"model.json"))),D=JSON.parse(fs.readFileSync(path.join(web,"data.json"))),C=JSON.parse(fs.readFileSync(path.join(__dirname,"hold_cases.json")));
let bad=0;for(const c of C)if(Math.abs(P.holdScore(M,c.x).ev-c.ev)>.001)bad++;
let n=0,cl=0,wo=0,press=0,ks=0,ps=0;for(const m of D.matches)for(const o of m.moments){const r=P.options(M,o.from_,o.opt,o.opp,o.pr),h=P.onBall(M,o.from_,o.opp,o.pr,r),d=P.decide(r,h);n++;
 const open=r.some(q=>!q.off&&!q.shut&&q.p>=.5);if(!open)assert(d.keep&&d.why==="closed");if(open)assert.strictEqual(d.keep,h.ev>r[d.pass].ev);
 if(d.why==="closed")cl++;if(d.why==="worth")wo++;ks+=h.ev;ps+=r[d.pass].ev;
 const t=[...o.opp,[o.from_[0]+1,o.from_[1],0],[o.from_[0],o.from_[1]+1.5,0]],r2=P.options(M,o.from_,o.opt,t,true);if(P.hold(M,o.from_,t,true,r2).p<h.p+1e-9)press++}
console.log(`${C.length} cases, ${bad} differ. ${n} situations: keep because closed ${cl}, keep because worth more ${wo}, pass ${n-cl-wo}. Mean value keep ${(100*ks/n).toFixed(1)}, pass ${(100*ps/n).toFixed(1)}. Two pressers lower the chance of keeping it in ${(100*press/n).toFixed(0)}%.`);
process.exit(bad>C.length*.01||press<n*.95?1:0);
