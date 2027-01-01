// The browser model must give the same numbers as the Python pipeline on every exported situation.
const fs = require("fs"), path = require("path"), web = path.join(__dirname, "..", "web"), { PassModel } = require(path.join(web, "model.js"));
const M = JSON.parse(fs.readFileSync(path.join(web, "model.json"))), D = JSON.parse(fs.readFileSync(path.join(web, "data.json")));
let n = 0, far = 0, wrong = 0, sit = 0, mx = 0;
for (const m of D.matches) for (const o of m.moments) {
  const r = PassModel.options(M, o.from_, o.opt, o.opp, o.pr); sit++; if (PassModel.best(r) !== o.b) wrong++;
  r.forEach((q, i) => { n++; const d = Math.abs(q.ev - o.opt[i][4]); mx = Math.max(mx, d); if (d > .001 || q.off !== !!o.opt[i][5]) far++; });
}
console.log(`${sit} situations, ${n} options: ${far} differ by more than 0.1 per 100, ${wrong} best passes differ, largest gap ${(mx * 100).toFixed(2)} per 100`);
process.exit(far / n > .01 ? 1 : 0);
