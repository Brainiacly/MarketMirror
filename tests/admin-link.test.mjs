// /tests/admin-link.test.mjs
import test from './select-test.mjs';
import assert from 'node:assert/strict';
import {adminURL} from '../admin-link.mjs';
import {readFileSync} from 'node:fs';
test('admin navigation uses the private production tunnel and local development API',()=>{
  assert.equal(adminURL('brainiacly.github.io'),'http://127.0.0.1:18000/admin');
  assert.equal(adminURL('127.0.0.1'),'http://127.0.0.1:8000/admin');
  assert.equal(adminURL('localhost'),'http://127.0.0.1:8000/admin');
  for(const page of ['index','learn','help','model','status','problem','data','calculations']){
    const html=readFileSync(new URL('../'+page+'.html',import.meta.url),'utf8');
    assert.match(html,/data-admin-link>Admin sign in/);
    assert.match(html,/src="admin-link.mjs"/);
  }
});
