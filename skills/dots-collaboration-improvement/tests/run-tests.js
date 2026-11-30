"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const cp = require("node:child_process");
const root = path.resolve(__dirname, "..");
const { checkReply, sendCheckedReply } = require("../scripts/check-reply.js");
const rule = JSON.parse(fs.readFileSync(path.join(root, "assets/reply-format.json"), "utf8"));
const results = [];
function test(name, fn) { results.push({ name, fn }); }
const good = "【技能包进度｜13:30】\n规则与脚本正在核验。";
const now = "2026-11-17T05:30:10Z";
const input = (text, extra = {}) => ({ text, rule, nowIso: now, ...extra });
const codes = result => result.errors.map(e => e.code);
const expectBad = (name, text, code, extra) => test(name, () => {
  const r = checkReply(input(text, extra)); assert.equal(r.ok, false);
  assert.ok(codes(r).includes(code), JSON.stringify(r)); assert.equal(r.text, text);
});
test("reply/canonical-pass-and-preserve-exact-string", () => {
  const r = checkReply(input(good)); assert.equal(r.ok, true); assert.equal(r.text, good);
});
test("reply/CRLF-preserved", () => {
  const s = good.replace("\n", "\r\n"); const r = checkReply(input(s));
  assert.equal(r.ok, true); assert.equal(r.text, s);
});
test("reply/body-may-contain-date", () => assert.equal(checkReply(input(good + "\n记录日期2026-11-17。")).ok, true));
test("reply/Beijing-next-day-midnight", () => {
  const r=checkReply(input("【接续｜00:02】\n结果。", {nowIso:"2026-11-17T16:02:59Z"}));
  assert.equal(r.ok,true);assert.equal(r.expected_beijing,"00:02");
});
test("reply/midnight-UTC-converts-to-eight", () =>
  assert.equal(checkReply(input("【结果｜08:00】\n正文。",{nowIso:"2026-11-17T00:00:00.000Z"})).ok,true));
expectBad("reply/missing-header", "结果已经整理。", "HEADER_FORMAT");
expectBad("reply/missing-time", "【结果】\n正文。", "HEADER_FORMAT");
expectBad("reply/inline-body-rejected-under-v1-rule", "【结果｜13:30】正文。", "HEADER_FORMAT");
expectBad("reply/empty-theme", "【｜13:30】\n正文。", "HEADER_FORMAT");
expectBad("reply/spaces-theme", "【  ｜13:30】\n正文。", "THEME_INVALID");
expectBad("reply/invisible-theme", "【\u200b｜13:30】\n正文。", "THEME_INVALID");
expectBad("reply/invalid-hour", "【结果｜24:30】\n正文。", "TIME_INVALID");
expectBad("reply/invalid-minute", "【结果｜13:60】\n正文。", "TIME_INVALID");
expectBad("reply/wrong-UTC-in-header", "【结果｜05:30】\n正文。", "TIME_MISMATCH");
expectBad("reply/stale-minute", "【结果｜13:29】\n正文。", "TIME_MISMATCH");
expectBad("reply/date-in-title", "【2026-11-17 结果｜13:30】\n正文。", "DATE_IN_HEADER");
test("reply/ambiguous-short-date-needs-content-review",()=>{
  const r=checkReply(input("【11/17结果｜13:30】\n正文。"));
  assert.equal(r.ok,true);assert.ok(r.warnings.some(w=>w.code==="DATE_LIKE_REVIEW"));
});
expectBad("reply/chinese-date", "【11月17日结果｜13:30】\n正文。", "DATE_IN_HEADER");
expectBad("reply/no-body", "【结果｜13:30】", "BODY_MISSING");
expectBad("reply/whitespace-body", "【结果｜13:30】\n \t", "BODY_MISSING");
expectBad("reply/zero-width-body", "【结果｜13:30】\n\u200b", "BODY_MISSING");
expectBad("reply/default-ignorables-body", "【结果｜13:30】\n\u2060\ufe0f", "BODY_MISSING");
expectBad("reply/variation-selector-only-theme", "【\ufe0f｜13:30】\n正文。", "THEME_INVALID");
expectBad("reply/combining-mark-only-theme", "【\u0301｜13:30】\n正文。", "THEME_INVALID");
expectBad("reply/line-separator-in-theme", "【主题\u2028续行｜13:30】\n正文。", "HEADER_FORMAT");
expectBad("reply/paragraph-separator-in-theme", "【主题\u2029续行｜13:30】\n正文。", "HEADER_FORMAT");
test("reply/chapter-range-is-not-date",()=>{
  const r=checkReply(input("【第1-3章复核｜13:30】\n正文。"));
  assert.equal(r.ok,true);assert.equal(codes(r).includes("DATE_IN_HEADER"),false);
});
test("reply/option-ratio-is-not-date",()=>{
  const r=checkReply(input("【方案1/2对照｜13:30】\n正文。"));
  assert.equal(r.ok,true);assert.equal(codes(r).includes("DATE_IN_HEADER"),false);
});
test("reply/visible-emoji-sequence-theme",()=>{
  const r=checkReply(input("【👩‍💻结果｜13:30】\n正文。"));assert.equal(r.ok,true);
});
expectBad("reply/no-trusted-clock", good, "CLOCK_INVALID", {nowIso:undefined});
expectBad("reply/clock-without-timezone", good, "CLOCK_INVALID", {nowIso:"2026-11-17T05:30:10"});
expectBad("reply/invalid-calendar-date", good, "CLOCK_INVALID", {nowIso:"2026-02-30T05:30:10Z"});
expectBad("reply/invalid-clock-24-hour", good, "CLOCK_INVALID", {nowIso:"2026-11-17T24:00:00Z"});
expectBad("reply/unsupported-rule", good, "RULE_INVALID", {rule:{...rule,time_zone:"UTC"}});
expectBad("reply/missing-rule", good, "RULE_INVALID", {rule:null});
test("reply/invalid-text-type",()=>assert.ok(codes(checkReply(input(null))).includes("TEXT_INVALID")));
test("reply/nonobject",()=>assert.equal(checkReply(null).ok,false));
test("send/failed-check-never-calls-send",async()=>{
  let n=0;const r=await sendCheckedReply({text:"坏草稿",rule},{clock:async()=>now,send:async()=>{n++;}});
  assert.equal(r.status,"blocked");assert.equal(n,0);assert.equal(r.sendInvoked,false);
});
test("send/same-checked-string-only-once",async()=>{
  const seen=[];const receipt={message_id:"mock-only"};
  const r=await sendCheckedReply({text:good,rule},{clock:async()=>now,send:async s=>{seen.push(s);return receipt;}});
  assert.deepEqual(seen,[good]);assert.equal(r.check.text,seen[0]);assert.equal(r.receipt,receipt);
  assert.equal(r.status,"send-result");assert.equal(r.sendInvoked,true);
});
test("send/minute-changes-before-send-is-blocked",async()=>{
  let n=0,t=0;const r=await sendCheckedReply({text:good,rule},{
    clock:async()=>[now,"2026-11-17T05:31:00Z"][t++],send:async()=>{n++;}
  });
  assert.equal(n,0);assert.equal(r.status,"blocked");assert.ok(codes(r.check).includes("TIME_MISMATCH"));
});
test("send/clock-failure-blocks",async()=>{
  let n=0;const r=await sendCheckedReply({text:good,rule},{clock:async()=>{throw Error("clock offline");},send:async()=>{n++;}});
  assert.equal(n,0);assert.equal(r.status,"blocked");
});
test("send/missing-port-blocks",async()=>{
  const r=await sendCheckedReply({text:good,rule},{clock:async()=>now});
  assert.equal(r.status,"blocked");assert.equal(r.sendInvoked,false);
});
test("send/send-throws-is-uncertain-and-not-retried",async()=>{
  let n=0;const r=await sendCheckedReply({text:good,rule},{clock:async()=>now,send:async()=>{n++;throw Error("timeout");}});
  assert.equal(n,1);assert.equal(r.status,"send-uncertain");assert.equal(r.sendInvoked,true);
});
test("send/error-receipt-is-not-called-delivered",async()=>{
  const r=await sendCheckedReply({text:good,rule},{clock:async()=>now,send:async()=>({isError:true})});
  assert.equal(r.status,"send-result");assert.equal(r.receipt.isError,true);assert.equal(r.delivered,undefined);
});
test("runtime/requireless-load-and-mock-send",async()=>{
  const context = vm.createContext({});
  const source=fs.readFileSync(path.join(root,"scripts/check-reply.js"),"utf8");
  const api=vm.runInContext("(function(module,require,process){"+source+"\nreturn {checkReply,sendCheckedReply};})(undefined,undefined,undefined)",context);
  let sent;const r=await api.sendCheckedReply({text:good,rule},{clock:async()=>now,send:async s=>{sent=s;return {mock:true};}});
  assert.equal(r.status,"send-result");assert.equal(sent,good);
});
test("cli/reply-success-and-failure-exit",()=>{
  const cmd=path.join(root,"scripts/check-reply.js");
  const a=cp.spawnSync(process.execPath,[cmd],{input:JSON.stringify(input(good)),encoding:"utf8"});
  const b=cp.spawnSync(process.execPath,[cmd],{input:JSON.stringify(input("bad")),encoding:"utf8"});
  const c=cp.spawnSync(process.execPath,[cmd],{input:"{",encoding:"utf8"});
  assert.equal(a.status,0);assert.equal(b.status,1);assert.equal(c.status,2);
});
(async()=>{
  const out=[];for(const {name,fn} of results){try{await fn();out.push({name,pass:true});}catch(e){out.push({name,pass:false,error:String(e.stack||e)});}}
  const report={tested_at_utc:new Date().toISOString(),runtime:process.version,
    scope:"local tests with mock sends; executor attribution recorded separately; no external message; not automatic-discovery or real-delivery proof",
    total:out.length,passed:out.filter(x=>x.pass).length,failed:out.filter(x=>!x.pass).length,results:out};
  process.stdout.write(JSON.stringify(report,null,2)+"\n");process.exitCode=report.failed?1:0;
})();

