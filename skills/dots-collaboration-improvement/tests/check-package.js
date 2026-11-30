'use strict';
// Resource consistency only: this does not evaluate writing, reasoning, or host loading.
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const failures = [], checks = [];
function check(name, condition) { checks.push({name, pass: !!condition}); if (!condition) failures.push(name); }
const entry = fs.readFileSync(path.join(root, 'SKILL.md'), 'utf8');
check('skill-name', /^name: dots-collaboration-improvement$/m.test(entry));
check('candidate-release-version-3', /^  version: "3"$/m.test(entry));
const scopeStart = entry.indexOf('## 适用范围');
const usageStart = entry.indexOf('## 读取方式');
const scope = entry.slice(scopeStart, usageStart);
check('dots-scope-before-use', scopeStart >= 0 && usageStart > scopeStart);
check('dots-scope-requires-host-context', scope.includes('宿主提供的可信运行上下文') && scope.includes('不能作为产品身份证明'));
check('dots-scope-excludes-chat-work-codex', ['普通 ChatGPT Chat', '独立 ChatGPT Work', 'Codex', '不继承本技能'].every(x => scope.includes(x)));
check('dots-scope-does-not-run-outside-dots', ['不读取附属资料','不运行本包脚本','不套用专属回复格式','不是文件访问权限'].every(x => scope.includes(x)));
check('entry-reply-shape', entry.includes('【具体主题｜HH:mm】') && entry.includes('UTC+08') && entry.includes('24小时制') && entry.includes('正文另起一行'));
const rule = JSON.parse(fs.readFileSync(path.join(root, 'assets/reply-format.json'), 'utf8'));
check('machine-rule-version', rule.rule_version === '1');
function walk(dir) { return fs.readdirSync(dir, {withFileTypes:true}).flatMap(e => e.isDirectory() ? walk(path.join(dir,e.name)) : [path.join(dir,e.name)]); }
const files = walk(root);
const entryTargets = new Set([...entry.matchAll(/\]\(([^)]+)\)/g)].map(m => m[1].split('#')[0]));
for (const file of files) {
 const relative = path.relative(root, file).split(path.sep).join('/');
 if (relative !== 'SKILL.md') check('direct-entry-resource:'+relative, entryTargets.has(relative));
 try { new TextDecoder('utf-8', {fatal:true}).decode(fs.readFileSync(file)); check('utf8:'+relative,true); }
 catch { check('utf8:'+relative,false); }
 if (file.endsWith('.json')) { try { JSON.parse(fs.readFileSync(file,'utf8')); check('json:'+relative,true); } catch { check('json:'+relative,false); } }
 if (relative.startsWith('references/') && file.endsWith('.md')) {
  const targets=[...fs.readFileSync(file,'utf8').matchAll(/\]\(([^)]+)\)/g)].map(m=>m[1]);
  // Only inspect Markdown link targets; semantic reading dependencies need actual path review.
  check('reference-markdown-targets-listed-in-entry:'+relative, targets.every(t=>{
   if(t.startsWith('#')) return true;
   const resolved=path.relative(root,path.resolve(path.dirname(file),t.split('#')[0])).split(path.sep).join('/');
   return entryTargets.has(resolved);
  }));
 }
}
for (const file of files.filter(f => f.endsWith('.md'))) {
 const body = fs.readFileSync(file,'utf8');
 for (const match of body.matchAll(/\]\(([^)]+)\)/g)) {
  const target = match[1].split('#')[0];
  if (!target || /^[a-z]+:/i.test(target)) continue;
  const resolved = path.resolve(path.dirname(file), target);
  check('local-link:'+path.relative(root,file)+'->'+target, resolved.startsWith(root+path.sep) && fs.existsSync(resolved));
 }
}
for (const f of ['scripts/check-reply.js','tests/run-tests.js','tests/behavior-cases.json','tests/fixtures/reply-input.json']) check('resource:'+f, fs.existsSync(path.join(root,f)));
const fixture = JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/reply-input.json'),'utf8'));
check('fixture-real-newline', fixture.text.includes('\n') && !fixture.text.includes('\\n'));
console.log(JSON.stringify({scope:'static resource consistency only; no method or runtime coverage claim',files:files.length,passed:checks.length-failures.length,total:checks.length,failures,checks},null,2));
process.exitCode = failures.length ? 1 : 0;
