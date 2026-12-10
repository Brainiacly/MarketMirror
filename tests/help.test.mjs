// /tests/help.test.mjs
import test from './select-test.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('help page includes the shared navigation and accurate period instructions',()=>{const html=readFileSync(new URL('../help.html',import.meta.url),'utf8');assert.match(html,/<header[^>]*site-header/);assert.match(html,/href="help\.html" aria-current="page"/);assert.match(html,/years and months/);assert.match(html,/Why we built Market Mirror/);assert.doesNotMatch(html,/verified fifty-year predictions/);});
