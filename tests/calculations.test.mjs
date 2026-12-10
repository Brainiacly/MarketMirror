// /tests/calculations.test.mjs
import test from './select-test.mjs';
import assert from 'node:assert/strict';
import {initializePage} from '../public-pages.mjs';
import {publicFixture} from './public-dom-fixture.mjs';
test('calculation guide displays formula and meaning returned by the API',async()=>{const f=publicFixture('calculations');await initializePage(f.doc,{},async path=>{assert.equal(path,'/api/public/formulas');return {formulas:[{name:'Growth',formula:'x + y',meaning:'Example explanation'}]};});assert.match(f.target.textContent,/Growth x \+ y Example explanation/);assert.equal(f.state.textContent,'Calculation guide loaded.');});
