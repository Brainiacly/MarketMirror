// /tests/money.test.mjs
import test from './select-test.mjs';
import assert from 'node:assert/strict';
import {attachMoney,formatMoney,moneyNumber,moneyNames,refreshMoney} from '../money.mjs';
import {scenario} from '../core.mjs';
test('money fields display separators on blur and raw numeric values on focus',()=>{for(const name of moneyNames){const events={},classes=new Set(),input={name,value:'80000',dataset:{},classList:{add:v=>classes.add(v),contains:v=>classes.has(v)},setCustomValidity(v){this.error=v;},addEventListener(k,fn){events[k]=fn;}};attachMoney(input);assert.equal(input.value,'80,000');events.focus();assert.equal(input.value,'80000');input.value='12345.67';events.input();events.blur();assert.equal(input.value,'12,345.67');assert.equal(input.error,'');assert.equal(scenario([[name,input.value]])[name],12345.67);input.value='abc';events.input();assert.ok(input.error);input.value='';refreshMoney(input);assert.equal(input.error,'');}assert.equal(formatMoney('1234567.00'),'1,234,567.00');assert.equal(moneyNumber('1,000.25'),1000.25);assert.ok(Number.isNaN(moneyNumber('100.999')));});
