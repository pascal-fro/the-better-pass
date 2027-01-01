// Football sense checks across all real situations: what happens when a coach moves one defender?
const fs=require("fs"),path=require("path"),web=path.join(__dirname,"..","web"),{PassModel:P}=require(path.join(web,"model.js"));
const M=JSON.parse(fs.readFileSync(path.join(web,"model.json"))),D=JSON.parse(fs.readFileSync(path.join(web,"data.json")));
let n=0,lane=0,mark=0,dl=0,dm=0;
for(const m of D.matches)for(const o of m.moments){if(o.why)continue;const b=o.opt[o.b],s=o.from_,f=q=>P.options(M,s,[b],q,o.pr)[0],mv=(x,y)=>{let k=-1,d=-1;o.opp.forEach((q,i)=>{const e=Math.hypot(q[0]-b[0],q[1]-b[1]);if(!q[2]&&e>d){d=e;k=i}});return o.opp.map((q,i)=>i===k?[x,y,0]:q)};
 const a=f(o.opp),l=f(mv((s[0]+b[0])/2,(s[1]+b[1])/2)),t=f(mv(b[0]+.8,b[1]));n++;if(l.p<a.p)lane++;if(t.ev<a.ev)mark++;dl+=l.p-a.p;dm+=t.ev-a.ev}
console.log(`${n} situations. Defender into the lane: arrival falls in ${(100*lane/n).toFixed(0)}% (average ${(100*dl/n).toFixed(0)} points). Tight marking: value falls in ${(100*mark/n).toFixed(0)}% (average ${(100*dm/n).toFixed(1)} per 100).`);
process.exit(lane/n>.9&&mark/n>.9?0:1);
