// /tests/data.test.mjs
import test from './select-test.mjs';
import assert from 'node:assert/strict';
import {initializePage,monthlyPath,number,selectedSource} from '../public-pages.mjs';
import {publicFixture,series} from './public-dom-fixture.mjs';
test('monthly data page filters sources and displays actual estimates and absent values',async()=>{const f=publicFixture('data');assert.equal(selectedSource('?source=home'),'home');assert.equal(monthlyPath(2020,'home'),'/api/public/monthly?year=2020&source=home');assert.equal(number(null),'—');const calls=[];await initializePage(f.doc,{search:'?year=2020&source=home'},async path=>{calls.push(path);return {series:[series],source:'home',years:[2020],year:2020,months:[{month:'2020-01',values:{home:{value:123456.5,kind:'Verified'}}},{month:'2020-02',values:{home:null}}]};});assert.equal(calls[0],'/api/public/monthly?year=2020&source=home');assert.match(f.target.textContent,/123,456\.50 · Verified/);assert.match(f.target.textContent,/February 2020 —/);assert.match(f.target.textContent,/Column guide/);assert.equal(f.elements.dataSource.value,'home');});
