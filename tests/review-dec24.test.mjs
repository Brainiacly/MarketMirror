import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MoneyField} from '../js/core/MoneyField.mjs';
import {InputRules} from '../js/core/InputRules.mjs';
import {readFileSync, readdirSync} from 'node:fs';
test('currency permits conventional grouping only',()=>{
  for(const [raw,value] of [['$1,234.56',1234.56],['1234.56',1234.56],['0.01',.01]]) assert.equal(MoneyField.number(raw),value);
  for(const raw of ['1,23','1,,234','1,234,56','12$34','5%','1e3','1.234','-1']) {assert.ok(Number.isNaN(MoneyField.number(raw)),raw);assert.equal(MoneyField.format(raw),raw);}
});
test('minimum cash explains separate dollar rounding without changing the amount',()=>{
  const minimum={total:50183.0,down:25091.5,closing:25091.5,tier:'middle'};
  assert.match(InputRules.minimumText(2016,minimum,false),/\$50,183.*\$25,092.*\$25,092.*rounded separately/);
  assert.equal(minimum.total,50183);
});
test('all static public pages have a single disclaimer and a report-problem destination',()=>{
  for(const name of readdirSync(new URL('../',import.meta.url)).filter(n=>n.endsWith('.html'))){
    const html=readFileSync(new URL(`../${name}`,import.meta.url),'utf8');
    if (name==='assumptions.html') {assert.match(html,/http-equiv="refresh"/); continue;}
    if (name==='admin.html') continue;  // the admin pages come from the server, with their own footer
    assert.equal((html.match(/<footer\b/g)||[]).length,1,name);
    assert.match(html,/educational simulator, not financial advice/i,name);
    if(name!=='problem.html')assert.match(html,/<nav id="siteNav"[^>]*>[\s\S]*?href="problem.html"[\s\S]*?<\/nav>/,name);
  }
});
