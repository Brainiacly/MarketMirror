// /tests/comparison.test.mjs
import test from "./select-test.mjs";
import assert from "node:assert/strict";
import {initialize} from "../ui.mjs";
import {apiURL, API_ORIGIN} from "../config.mjs";
import {fixture,sample} from "./ui-fixture.mjs";

test('entry module loads and complete DOM workflow with successful requests',async()=>{
  const f=fixture(), e=f.elements, calls=[];
  const replies={
    '/api/data':{coverage:{'San Diego':['2020-01','2021-01'],'Los Angeles':[]},sources:[{key:'home',retrieved_at:'2026-12-02',url:'https://example.com'},{key:'other',retrieved_at:'2026-12-02',url:'https://example.com'}]},
    '/api/defaults':{home:300000,rent:1900,rate:5,closing:.03,selling:.06,tax:.012,maintenance:.01,insurance:1800,renter_insurance:240},
    '/api/compare':{...sample,yearly:sample.yearly.map(row=>({...row,home_equity:90000,selling_cost:17400}))},'/api/feedback':{saved:true}
  };
  const originals=Object.fromEntries(Object.keys(f.env).map(k=>[k,globalThis[k]]));
  const originalFetch=globalThis.fetch;
  Object.assign(globalThis,f.env);
  globalThis.fetch=async(path,opts)=>{assert.ok(path.startsWith(API_ORIGIN));calls.push([path.slice(API_ORIGIN.length),opts]);return {ok:true,json:async()=>replies[path.slice(API_ORIGIN.length)],blob:async()=>new Blob(['%PDF-test'],{type:'application/pdf'})};};
  try {
    await import('../app.mjs');
    assert.match(e.coverage.textContent,/San Diego: January 2020 to January 2021/);
    assert.doesNotMatch(e.coverage.textContent,/Los Angeles/);
    assert.equal(e.results.hidden,true);assert.equal(e.resultsLink.hidden,true);
    assert.equal(e.sources.children[0].children[0].textContent,'Home values — Zillow');assert.match(e.sources.children[0].children[1].textContent,/December 2, 2026/);assert.equal(e.sources.children[0].children[2].href,'data.html?source=home');assert.equal(e.sources.children[0].children[4].href,'https://example.com');
    assert.equal(e.assumptions.children.length,10);
    assert.equal(e.status.textContent,'Ready to check a scenario.');
    await e.defaults.trigger('click');
    assert.equal(e.scenario.elements.price_override.value,300000);
    assert.equal(e.scenario.elements.rent_override.value,1900);
    assert.equal(e.scenario.elements.rate_override.value,5);
    assert.equal(e.scenario.elements.insurance.value,1800);
    assert.match(e.status.textContent,/Defaults loaded/);
    await e.reset.trigger('click');
    assert.equal(e.scenario.elements.price_override.value,'');
    assert.equal(e.scenario.elements.year.value,'2020');
    assert.equal(await e.scenario.trigger('submit'),true);
    assert.equal(e.summary.textContent,sample.summary);assert.equal(e.notice.textContent,sample.notice);
    assert.equal(e.metrics.children.length,4);assert.equal(e.metrics.children[0].children[0].textContent,'$105,000');
    assert.match(e.chart.innerHTML,/stroke-dasharray/);assert.match(e.chart.children[0].textContent,/Solid line/);
    assert.match(e.costs.textContent,/Mortgage payment: \$1,500/);
    assert.equal(e.annual.children[0].children[0].children[0].scope,'col');
    assert.equal(e.annual.children[0].children[1].children[1].textContent,'$105,000');
    assert.equal(e.annual.children[0].children[1].children[4].textContent,'$90,000');
    assert.equal(e.csv.disabled,false);assert.equal(e.monthlyCsv.disabled,false);assert.match(e.reportContext.textContent,/Starting January 2020/);assert.equal(e.monthly.children[0].children[1].children[3].textContent,'Renting by $100');assert.equal(e.monthly.children[0].children[2].children[3].textContent,'Buying by $100');assert.equal(e.monthly.children[0].children[3].children[9].textContent,'Equal');assert.equal(e.print.disabled,false);
    assert.equal(e.results.hidden,false);assert.equal(e.resultsLink.hidden,false);
    assert.equal(e.status.textContent,'Comparison complete.');
    assert.equal(e.reportOverview.hidden,false);assert.equal(e.reportGraphs.hidden,true);
    assert.match(e.monthlySummary.textContent,/buying was lower in 1 months; renting was lower in 1/);
    for(const view of ['Graphs','Monthly','Annual','Costs','Download','Overview']) {await e['view'+view].trigger('click');assert.equal(e['report'+view].hidden,false);assert.equal(e['view'+view]['aria-pressed'],'true');assert.equal(e.reportGraphs.hidden,view!=='Graphs');}
    assert.match(e.expenseChart.innerHTML,/Monthly housing costs/);
    assert.match(e.chart.children[1].textContent,/December 2020.*February 2021/);
    assert.equal(e.monthly.children[0].children[1].children[0].textContent,'December 2020');
    assert.equal(e.annual.children[0].children[1].children[0].textContent,'1 / December 2020');
    await e.viewDownload.trigger('click');
    await e.csv.trigger('click');assert.deepEqual(f.downloads,[{href:'blob:test',name:'market-mirror.csv'}]);assert.deepEqual(f.revoked,['blob:test']);assert.match(await f.blobs[0].text(),/2020-12,105000,100000/);
    await e.monthlyCsv.trigger('click');assert.equal(f.downloads[1].name,'market-mirror-monthly.csv');assert.match(await f.blobs[1].text(),/2021-02/);
    await e.print.trigger('click');assert.equal(f.downloads[2].name,'MarketMirror.pdf');assert.equal(calls.filter(([path])=>path==='/api/report.pdf').length,1);
    assert.equal(await e.feedback.trigger('submit'),true);assert.equal(e.feedbackStatus.textContent,'Thank you for your feedback.');
    assert.deepEqual(JSON.parse(calls.find(([path])=>path==='/api/compare')[1].body),{city:'San Diego, CA',year:2020,cash:80000,years:1});
    assert.deepEqual(JSON.parse(calls.find(([path])=>path==='/api/feedback')[1].body),{answer:'yes'});
  } finally {Object.assign(globalThis,originals);globalThis.fetch=originalFetch;}
});
test('network failure on startup, defaults, comparison and feedback retains input',async()=>{
  const f=fixture(),e=f.elements;
  await initialize(f.env,async()=>{throw new Error('Connection lost');});
  assert.match(e.status.textContent,/Market data is unavailable. Connection lost/);
  await e.defaults.trigger('click');assert.equal(e.status.textContent,'Connection lost');
  assert.equal(await e.scenario.trigger('submit'),true);assert.match(e.status.textContent,/Connection lost Your inputs are still here/);
  assert.equal(e.scenario.elements.cash.value,'80000');assert.equal(e.csv.disabled,true);
  assert.equal(e.results.hidden,true);assert.equal(e.resultsLink.hidden,true);
  await e.feedback.trigger('submit');assert.equal(e.feedbackStatus.textContent,'Connection lost');
});
test('empty coverage remains visible for the supported metro only',async()=>{
  const f=fixture(),e=f.elements;
  await initialize(f.env,async()=>({coverage:{'San Diego, CA':[],'Los Angeles, CA':['2020-01']},sources:[]}));
  assert.equal(e.coverage.textContent,'San Diego, CA: No complete data yet');
  assert.match(e.status.textContent,/No complete prepared comparison data yet/);
  assert.equal(e.results.hidden,true);
});
test('comparison errors and estimate notices use readable dates',async()=>{
  const f=fixture(), e=f.elements; let attempt=0;
  await initialize(f.env,async(path)=>{
    if(path==='/api/data')return {coverage:{'San Diego':['2020-01']},sources:[]};
    if(attempt++===0)throw new Error('No verified complete market data for 2026-10.');
    return {...sample,notice:'Historical CPI estimates: 2020-02 (between 2020-01 and 2020-03).'};
  });
  await e.scenario.trigger('submit');
  assert.match(e.status.textContent,/October 2026/);
  await e.scenario.trigger('submit');
  assert.match(e.notice.textContent,/February 2020 \(between January 2020 and March 2020\)/);
});
test('unavailable or malformed browser storage never blocks a comparison',async()=>{
  const f=fixture();const api=async(path)=>path==='/api/compare'?sample:{coverage:{},sources:[]};
  const store={getItem:()=>'{',setItem:()=>{throw Error('storage')},removeItem:()=>{throw Error('storage')}};
  f.env.window.sessionStorage=store;await initialize(f.env,api);await f.elements.scenario.trigger('submit');assert.equal(f.elements.results.hidden,false);await f.elements.clearComparison.trigger('click');
  const g=fixture();g.env.window.sessionStorage={...store,getItem:()=>JSON.stringify({inputs:{unknown:'discard'},result:{broken:true},view:'unknown'})};
  await initialize(g.env,api);assert.equal(g.elements.results.hidden,true);
  const h=fixture();h.env.window.sessionStorage={...store,getItem:()=>JSON.stringify({inputs:{cash:'90000'},result:sample,view:'unknown'})};
  await initialize(h.env,async()=>{throw Error('offline')});assert.equal(h.elements.reportOverview.hidden,false);assert.equal(h.elements.results.hidden,false);
  const j=fixture();j.env.window.sessionStorage={...store,getItem:()=> 'null'};await initialize(j.env,api);assert.equal(j.elements.results.hidden,true);
});
test('detailed buying and renting inputs and equal monthly spending',async()=>{
  const f=fixture(true),e=f.elements,calls=[];
  const report={...sample,monthly:sample.monthly.map(row=>({...row,shared_spending:Math.max(row.owner_cost,row.rent_cost)}))};
  await initialize(f.env,async(path,body)=>{
    calls.push([path,body]);
    if(path==='/api/compare')return report;
    return {coverage:{'San Diego':['2020-01']},sources:[]};
  });
  assert.equal(e.assumptions.children.length,0);
  assert.deepEqual(e.buyingDetails.children.map(n=>n.children[0].name),['price_override','down_payment_override','rate_override','closing','selling','tax','maintenance','insurance']);
  assert.deepEqual(e.rentingDetails.children.map(n=>n.children[0].name),['rent_override','renter_insurance']);
  const inputs={price_override:'400000',down_payment_override:'60000',rate_override:'4.5',closing:'3',selling:'6',tax:'1.2',maintenance:'1',insurance:'1800',rent_override:'2100',renter_insurance:'240'};
  for(const [name,value] of Object.entries(inputs))e.scenario.elements[name].value=value;
  await e.scenario.trigger('submit');
  assert.deepEqual(calls.find(([path])=>path==='/api/compare')[1],{city:'San Diego, CA',year:2020,cash:80000,years:1,loan:'conventional',term:30,price_override:400000,down_payment_override:60000,rate_override:4.5,closing:.03,selling:.06,tax:.012,maintenance:.01,insurance:1800,rent_override:2100,renter_insurance:240});
  await e.reset.trigger('click');
  for(const name of Object.keys(inputs))assert.equal(e.scenario.elements[name].value,'');
});
test('comparison date controls use published middle-tier options and optional loan term',async()=>{
  const f=fixture(),e=f.elements,E=e.scenario.constructor;
  for(const id of ['dateAvailability','runComparison'])e[id]=new E('div');
  e.scenario.elements.years.tag='select';
  e.scenario.elements.year.value='2006';e.scenario.elements.years.value='20';
  let calls=0;
  await initialize(f.env,async path=>{if(path==='/api/compare'){calls++;return sample;}return {coverage:{'San Diego, CA':['2015-01','2027-09']},sources:[],comparison_options:{'San Diego, CA':{middle:{'30':{'2015':12,'2020':7},'15':{}},lower:{'30':{'2020':2}}}}};});
  assert.equal(e.scenario.elements.year.value,'2015');
  assert.equal(e.scenario.elements.years.value,'12');
  assert.equal(e.scenario.elements.years.max,'12');assert.equal(e.scenario.elements.years.children.length,12);
  e.scenario.elements.year.value='2006';await e.scenario.trigger('submit');assert.equal(calls,0);
  e.scenario.elements.year.value='2020';await e.scenario.elements.year.trigger('change');
  assert.equal(e.scenario.elements.years.max,'7');
  e.scenario.elements.term.value='15';await e.scenario.elements.term.trigger('change');
  assert.equal(e.runComparison.disabled,true);
  e.scenario.elements.term.value='';await e.scenario.elements.term.trigger('change');assert.equal(e.runComparison.disabled,false);
});
test('month-based selector includes forecast-only partial years and sends exact dates',async()=>{
  const f=fixture(),e=f.elements,E=e.scenario.constructor,calls=[];
  for(const id of ['dateAvailability','runComparison'])e[id]=new E('div');
  e.scenario.elements.years.tag='select';e.scenario.elements.year.tag='select';
  const limits={'2016-01':140,'2027-01':8,'2027-08':1};
  await initialize(f.env,async(path,body)=>{if(path==='/api/compare'){calls.push(body);return {...sample,comparison_start:'2027-08',comparison_months:1};}return {coverage:{'San Diego, CA':['2016-01','2027-09']},sources:[],comparison_month_options:{'San Diego, CA':{middle:{'30':limits,'15':{}}}}};});
  e.scenario.elements.year.value='2027-08';await e.scenario.elements.year.trigger('change');
  assert.equal(e.scenario.elements.years.value,'1');assert.equal(e.scenario.elements.years.children[0].textContent,'1 month');
  assert.match(e.dateAvailability.textContent,/September 2027/);
  await e.scenario.trigger('submit');assert.equal(calls[0].year,2027);assert.equal(calls[0].start_month,8);assert.equal(calls[0].duration_months,1);
  e.scenario.elements.years.value='2';await e.scenario.trigger('submit');assert.equal(calls.length,1);
});
test('separate years and months controls cannot exceed published coverage',async()=>{const f=fixture(true),e=f.elements;const Element=e.status.constructor;for(const id of ['dateAvailability','runComparison'])e[id]=Object.assign(new Element('div'),{id});e.scenario.elements.year.tag='select';e.scenario.elements.years.tag='select';const opts={'San Diego, CA':{middle:{'30':{'2020-01':14,'2021-01':2}}}};const api=async path=>{if(path==='/api/data')return {coverage:{'San Diego, CA':['2020-01','2021-03']},sources:[],comparison_month_options:opts};return sample;};await initialize(f.env,api);assert.equal(e.periodControls.hidden,false);assert.deepEqual(e.periodYears.children.map(o=>o.value),['0','1']);e.periodYears.value='1';e.periodMonths.value='11';await e.periodYears.trigger('change');assert.equal(e.periodMonths.value,'2');assert.equal(e.scenario.elements.years.value,'14');e.scenario.elements.year.value='2021-01';await e.scenario.elements.year.trigger('change');assert.equal(e.periodYears.value,'0');assert.equal(e.periodMonths.value,'2');assert.deepEqual(e.periodMonths.children.map(o=>o.value),['1','2']);});
