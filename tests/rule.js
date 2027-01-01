// The recommendation rule, on hand-made cases and on every real situation. Review and tactics board must agree.
const fs=require("fs"),path=require("path"),web=path.join(__dirname,"..","web"),{PassModel:P}=require(path.join(web,"model.js")),assert=require("assert");
const M=JSON.parse(fs.readFileSync(path.join(web,"model.json"))),D=JSON.parse(fs.readFileSync(path.join(web,"data.json")));
const ball=[96,64],A=[108,46],back=[84,62],far=[[118.5,41,1],[111,30,0],[106,20,0]],mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2,0];
const run=(b,m,o,pr)=>{const r=P.options(M,b,m,o,pr),h=P.onBall(M,b,o,pr,r);return {...P.decide(r,h),r,h}};
{const d=run(ball,[A,back],far,false);assert(!d.keep&&d.pass===0,"free forward pass is taken")}
assert.strictEqual(P.best(run(ball,[A,back],[...far,mid(ball,A)],false).r),1,"forward lane closed: the ball back is the best pass");
assert.strictEqual(P.best(run(ball,[A,back],[...far,[96.7,62.9,0]],false).r),1,"opponent at the feet, forward side: the ball back is the best pass");
{const d=run(ball,[A,back],[...far,mid(ball,A),mid(ball,back)],false);assert(d.keep&&d.why==="closed","all closed: keep the ball")}
// Pascal's example: central in the box, only the goalkeeper ahead, team-mate free but further out
{const d=run([108.5,41],[[104.5,34],[101,49.5]],[[115.3,40.3,1],[111.5,30,0],[104,44,0],[102,53,0],[98,35.5,0]],false);assert(d.keep&&d.h.shoot,"free in front of goal: shoot");console.log("free in front of goal: shot",(100*d.h.ev).toFixed(1),"best pass",(100*d.r[d.pass].ev).toFixed(1))}
{let bad=0,t=0;for(let x=104;x<=114;x+=1)for(let y=34;y<=46;y+=1){t++;const d=run([x,y],[[x-5,y-7],[x-6,y+8]],[[117.5,40,1],[x-3,y+4,0],[x-6,y-3,0],[x-8,y+9,0]],false);if(!d.keep||!d.h.shoot)bad++}console.log(`${t} positions in front of goal with a free path: ${bad} do not shoot`);assert(bad===0)}
let n=0,diff=0,keep=0;for(const m of D.matches)for(const o of m.moments){const d=run(o.from_,o.opt,o.opp,o.pr);n++;if(o.why)keep++;
 if((d.why||"")!==o.why||(!d.keep&&d.pass!==o.b)||Math.abs(d.h.ev-o.keep[1])>.0015||(d.keep&&d.h.shoot!==!!o.keep[2]))diff++;
 if(!o.why)assert(!o.opt[o.b][6]&&!o.opt[o.b][5]&&o.opt[o.b][2]>=.495,"recommended pass is closed, offside or unlikely")}
console.log(`${n} situations, ${keep} times keep the ball. Review and board disagree in ${diff}.`);process.exit(diff?1:0);
