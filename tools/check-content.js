// Checks the words and puzzles before you push.   Usage: node tools/check-content.js
const fs = require("fs"), path = require("path"), vm = require("vm");
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js/i18n.js"), "utf8") + "\nthis.__ = { UI, HEROES, GUARDS, RINGS, TALK, HISTORY, RIDDLES, WORD_PROBLEMS, ODD_ONES };", ctx);
const { UI, HEROES, GUARDS, RINGS, TALK, HISTORY, RIDDLES, WORD_PROBLEMS, ODD_ONES } = ctx.__;
let bad = 0; const no = (m) => { bad++; console.log("  ✗ " + m); };
const three = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === "string" && x.trim());
HEROES.forEach((h) => { if (!three(h.name) || !three(h.title) || !three(h.power.name) || !three(h.power.desc)) no(`hero ${h.key} needs 3 languages`); });
GUARDS.forEach((g) => { if (!three(g.name) || !three(g.hello)) no(`guardian ${g.key} needs 3 languages`); });
if (GUARDS.length !== 7 || RINGS.length !== 7) no("there must be 7 rings and 7 guardians");
RINGS.forEach((r, i) => { if (!three(r.name)) no(`ring ${i + 1} needs 3 languages`); });
Object.entries(TALK).forEach(([k, list]) => list.forEach((l, i) => { if (!three(l)) no(`TALK.${k}[${i}]`); }));
for (const [name, bank] of [["HISTORY", HISTORY], ["RIDDLES", RIDDLES]]) bank.forEach((q, i) => {
  if (!three(q.q)) no(`${name}[${i}] question needs 3 languages`);
  if (!Array.isArray(q.a) || q.a.length !== 4 || !q.a.every(three)) no(`${name}[${i}] needs 4 answers in 3 languages`);
  if (![1, 2, 3].includes(q.t)) no(`${name}[${i}] t must be 1, 2 or 3`);
  if (new Set(q.a.map((a) => a[0])).size !== 4) no(`${name}[${i}] has the same answer twice`);
});
WORD_PROBLEMS.forEach((w, i) => { if (!three(w.q) || !w.q.every((s) => s.includes("{a}") && s.includes("{b}"))) no(`WORD_PROBLEMS[${i}] needs {a} and {b} in all 3 languages`); });
ODD_ONES.forEach((o, i) => { if (o.same.length < 3 || o.same.includes(o.odd)) no(`ODD_ONES[${i}]`); });
for (const l of ["hi", "or"]) for (const k of Object.keys(UI.en)) {
  if (UI[l][k] === undefined) no(`word "${k}" missing in ${l}`);
  else if (Array.isArray(UI.en[k]) && UI[l][k].length !== UI.en[k].length) no(`list "${k}" in ${l} has a different length`);
}
const per = [1, 2, 3].map((t) => HISTORY.filter((q) => q.t === t).length).join(" / ");
console.log(bad ? `\n${bad} problem(s) found.` : `All good ✓  ${HISTORY.length} history questions (easy / medium / hard: ${per}), ${RIDDLES.length} riddles, ${ODD_ONES.length} odd-one-out sets, ${WORD_PROBLEMS.length} word problems`);
process.exit(bad ? 1 : 0);
