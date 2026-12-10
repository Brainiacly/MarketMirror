// /tests/report.test.mjs
import test from "./select-test.mjs";
import assert from "node:assert/strict";
import {initialize} from "../ui.mjs";
import {fixture,sample} from "./ui-fixture.mjs";

test('comparison inputs and report survive navigation in the same tab',async()=>{
  const values=new Map();const store={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const f=fixture();f.env.window.sessionStorage=store;
  let comparisons=0;
  const api=async(path)=>{if(path==='/api/compare'){comparisons++;return sample;}return {coverage:{'San Diego':['2020-01']},sources:[]};};
  await initialize(f.env,api);
  f.elements.scenario.elements.cash.value='123456';
  await f.elements.scenario.trigger('input');
  await f.elements.scenario.trigger('submit');
  await f.elements.viewGraphs.trigger('click');
  const second=fixture();second.env.window.sessionStorage=store;
  await initialize(second.env,api);
  assert.equal(second.elements.scenario.elements.cash.value,'123456');
  assert.equal(second.elements.results.hidden,false);
  assert.equal(second.elements.reportGraphs.hidden,false);
  assert.equal(second.elements.summary.textContent,sample.summary);
  assert.equal(comparisons,1);
  await second.elements.clearComparison.trigger('click');
  assert.equal(second.elements.results.hidden,true);assert.equal(values.size,0);
  assert.equal(second.elements.scenario.elements.cash.value,'80000');
});
test('side-by-side comparison handles pin, changes, default values and removal',async()=>{
  const f=fixture(),e=f.elements;
  for(const id of ['pinComparison','unpinComparison','sideComparison'])e[id]={children:[],events:{},hidden:false,addEventListener(name,fn){this.events[name]=fn;},append(x){this.children.push(x);},replaceChildren(){this.children=[];},async trigger(name){await this.events[name]({});}};
  let current=sample;
  await initialize(f.env,async path=>path==='/api/compare'?current:{coverage:{},sources:[]});
  await e.pinComparison.trigger('click');
  await e.unpinComparison.trigger('click');assert.equal(e.sideComparison.hidden,true);
  await e.scenario.trigger('submit');await e.pinComparison.trigger('click');assert.equal(e.sideComparison.hidden,false);
  current={...sample,scenario:{...sample.scenario,price_override:500000},final:{...sample.final,buy:120000}};delete current.scenario.term;
  await e.scenario.trigger('submit');assert.equal(e.sideComparison.hidden,false);
  const rows=e.sideComparison.children[1].children;
  assert.ok(rows.some(row=>row.children.some(cell=>cell.textContent==='Default')));
  assert.ok(rows.some(row=>row.className==='scenario-changed'));
  assert.ok(rows.some(row=>row.children[0]?.textContent==='Starting cash'&&row.children[1]?.textContent==='$80,000'));
  assert.ok(rows.some(row=>row.children[0]?.textContent==='Comparison period'&&row.children[1]?.textContent==='1 year'));
  assert.ok(!rows.some(row=>['cash','year','duration_months','start_month'].includes(row.children[0]?.textContent))); 
  await e.unpinComparison.trigger('click');assert.equal(e.sideComparison.hidden,true);
});
test('PDF generation is guarded before results and reports delivery failure',async()=>{
  const f=fixture(),e=f.elements,original=globalThis.fetch;let calls=0;
  globalThis.fetch=async()=>{calls++;return {ok:false};};
  try{
    await initialize(f.env,async path=>path==='/api/compare'?sample:{coverage:{},sources:[]});
    await e.print.trigger('click');assert.equal(calls,0);
    await e.scenario.trigger('submit');await e.print.trigger('click');assert.equal(calls,1);assert.equal(e.status.textContent,'PDF generation failed');
    globalThis.fetch=async()=>{throw Error('Network unavailable');};
    await e.print.trigger('click');assert.equal(e.status.textContent,'Network unavailable');
  }finally{globalThis.fetch=original;}
});
test('dedicated report view preserves inputs and section on return and reopen',async()=>{
  const f=fixture(),e=f.elements;
  for(const id of ['compare','learn','data','feedbackPanel','openReport','backToComparison','reportHeading','reportStatus','runComparison']){
    e[id]=Object.assign(new e.scenario.constructor('div'),{id,hidden:false});
  }
  const intro=new e.scenario.constructor('section');
  f.env.document.querySelector=()=>intro;
  f.env.window.location={hash:'#compare'};
  const listeners={}; f.env.window.addEventListener=(name,fn)=>{listeners[name]=fn;};
  await initialize(f.env,async path=>path==='/api/compare'?sample:{coverage:{},sources:[]});
  assert.equal(e.results.hidden,true);
  await e.scenario.trigger('submit');
  assert.equal(f.env.window.location.hash,'results');
  assert.equal(e.compare.hidden,true);assert.equal(e.learn.hidden,true);assert.equal(e.results.hidden,false);assert.equal(intro.hidden,true);
  await e.viewGraphs.trigger('click');
  await e.backToComparison.trigger('click');
  assert.equal(e.compare.hidden,false);assert.equal(e.results.hidden,true);assert.equal(e.openReport.hidden,false);assert.equal(e.scenario.elements.cash.value,'80000');
  await e.openReport.trigger('click');assert.equal(e.results.hidden,false);assert.equal(e.reportGraphs.hidden,false);
  f.env.window.location.hash='#compare';listeners.hashchange();assert.equal(e.results.hidden,true);assert.equal(e.compare.hidden,false);
  await e.clearComparison.trigger('click');assert.equal(e.openReport.hidden,true);
});
test('report displays each price level with unavailable values explicitly labeled',async()=>{
  const f=fixture(),e=f.elements,E=e.scenario.constructor;e.tierPrices=new E('div');
  const prices=[{label:'Lower',start:{value:240000,classification:'Historical'},end:null},{label:'Middle',start:{value:300000,classification:'Historical'},end:{value:350000,classification:'Forecast'}},{label:'Upper',start:{value:420000,classification:'Estimated'},end:null}];
  await initialize(f.env,async path=>path==='/api/compare'?{...sample,market_price_levels:prices}:{coverage:{},sources:[]});
  await e.scenario.trigger('submit');const rows=e.tierPrices.children[0].children;
  assert.equal(rows.length,4);assert.equal(rows[1].children[1].textContent,'$240,000 (Historical)');assert.equal(rows[1].children[2].textContent,'Unavailable');assert.equal(rows[2].children[2].textContent,'$350,000 (Forecast)');
});
