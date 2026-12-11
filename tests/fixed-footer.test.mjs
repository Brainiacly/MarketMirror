// /tests/fixed-footer.test.mjs
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
test('all eight pages load persistent fixed footer with clearance and admin link',()=>{
 const css=readFileSync(new URL('../footer-brand.css',import.meta.url),'utf8');
 assert.match(css,/position:fixed/);assert.match(css,/bottom:0/);assert.match(css,/padding-bottom:/);assert.match(css,/flex-wrap:nowrap/);
 for(const p of ['index','learn','help','model','status','data','calculations','problem']){
  const h=readFileSync(new URL('../'+p+'.html',import.meta.url),'utf8');
  assert.match(h,/footer-brand\.css\?v=2/);assert.match(h,/<footer class="persistent-footer">[\s\S]*?data-admin-link[\s\S]*?<\/footer>/);
 }
});
