// /tests/status.test.mjs
import test from './select-test.mjs';
import assert from 'node:assert/strict';
import {initializePage} from '../public-pages.mjs';
import {publicFixture,overview} from './public-dom-fixture.mjs';
test('status page checks the backend and reports failures without inventing availability',async()=>{const f=publicFixture('status');const paths=[];await initializePage(f.doc,{},async path=>{paths.push(path);return path.endsWith('health')?{status:'ok'}:overview;});assert.deepEqual(paths,['/api/health','/api/public/overview']);assert.match(f.state.textContent,/Backend reachable/);assert.match(f.target.textContent,/No approved/);await initializePage(f.doc,{},async()=>{throw Error('offline');});assert.match(f.state.textContent,/Unable to load.*offline/);});
