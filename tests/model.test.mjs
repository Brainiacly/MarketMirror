// /tests/model.test.mjs
import test from './select-test.mjs';
import assert from 'node:assert/strict';
import {initializePage} from '../public-pages.mjs';
import {publicFixture,overview} from './public-dom-fixture.mjs';
test('model page renders approved evidence and missing months using text nodes',async()=>{const f=publicFixture('model');const model={id:'<script>unsafe</script>',first_month:'2020-01',train_through:'2021-01',methods:[{series:'home',method:'lstm',lstm_error:0.2,baseline_error:0.3}]};await initializePage(f.doc,{hash:''},async path=>{assert.equal(path,'/api/public/overview');return {...overview,model};});assert.match(f.target.textContent,/Approved version: <script>unsafe<\/script>/);assert.match(f.target.textContent,/February 2020/);assert.match(f.target.textContent,/0\.20/);assert.equal(f.state.textContent,'Model and data loaded.');});
