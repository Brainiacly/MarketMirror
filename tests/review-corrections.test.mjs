import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MoneyField} from '../js/core/MoneyField.mjs';
import {InputRules} from '../js/core/InputRules.mjs';
test('currency syntax does not turn malformed grouping into a dollar amount',()=>{
  assert.equal(MoneyField.number('$239,000.25'),239000.25);
  for(const text of ['2,30,9','2.309,00','1e5','5%','2$309','1,23','NaN']) assert.ok(Number.isNaN(MoneyField.number(text)),text);
});
test('rounded minimum explanation does not change threshold',()=>{
 const m={total:50183.4,down:25091.7,closing:25091.7,tier:'middle',kind:'Historical'};
 assert.match(InputRules.minimumText(2020,m,false),/\$50,183.*\$25,092.*\$25,092.*rounded separately/);
 assert.equal(m.total,50183.4);
});
test('public pages carry the visible footer disclaimer in source and a wrapping stylesheet',()=>{
 const css=readFileSync(new URL('../css/layout/footer.css',import.meta.url),'utf8');
 assert.match(css,/\.site-footer \.footer-note\s*\{[^}]*display: flex/);
 assert.match(css,/\.footer-links\s*\{[^}]*flex-wrap: wrap/);
 for(const page of ['index','compare','results','status','basic','report','runs','credits','learn','survey','problem','data-used']){
 const html=readFileSync(new URL(`../${page}.html`,import.meta.url),'utf8');
 assert.match(html,/<footer class="site-footer">[\s\S]*?Market Mirror is an educational simulator, not financial advice\./,page);
 if(page!=='problem')assert.match(html,/<header[\s\S]*?<a href="problem\.html"[^>]*>Report a problem<\/a>[\s\S]*?<\/header>/,page);
 }
});
