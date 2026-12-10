// /tests/ui-fixture.mjs
// Dependency-injected DOM contract tests. Actual browser tests remain independently mandatory.

export function fixture(withDetails=false) {
  let form;
  const downloads = [], revoked = [], blobs = [];
  let prints = 0;
  class Element {
    constructor(tag) {this.tag=tag;this.children=[];this.events={};this.value='';this.disabled=true;this.textContent='';this.style={};}
    setAttribute(name,value) {this[name]=value;}
    append(node) {this.children.push(node);if(['assumptions','buyingDetails','rentingDetails'].includes(this.id)) for(const child of node.children) form.elements[child.name]=child;}
    replaceChildren(...nodes) {this.children=nodes;}
    addEventListener(name, callback) {this.events[name]=callback;}
    click() {downloads.push({href:this.href,name:this.download});}
    async trigger(name) {let prevented=false;await this.events[name]({target:this,preventDefault(){prevented=true;}});return prevented;}
  }
  const elements=Object.fromEntries(['clearComparison','scenario','assumptions','summary','notice','metrics','chart','costs','annual','csv','print','status','defaults','reset','feedback','feedbackStatus','coverage','sources','results','resultsLink','reportContext','monthly','monthlyCsv','monthlySummary','expenseChart',...['Overview','Graphs','Monthly','Annual','Costs','Download'].flatMap(v=>['view'+v,'report'+v])].map(id=>[id,Object.assign(new Element('div'),{id})]));
  for(const id of ['periodYears','periodMonths','periodControls']) elements[id]=Object.assign(new Element(id==='periodControls'?'div':'select'),{id});
  if(withDetails) for(const id of ['buyingDetails','rentingDetails']) elements[id]=Object.assign(new Element('div'),{id});
  elements.results.hidden=true;elements.resultsLink.hidden=true;
  form=elements.scenario;
  form.reset=()=>{for(const [name,value] of Object.entries({city:'San Diego, CA',year:'2020',cash:'80000',years:'1',loan:'conventional',term:'30'})) form.elements[name].value=value;};
  form.elements=Object.fromEntries(Object.entries({city:'San Diego, CA',year:'2020',cash:'80000',years:'1',loan:'conventional',term:'30'}).map(([name,value])=>[name,Object.assign(new Element('input'),{name,value})]));
  elements.feedback.elements={answer:{value:'yes'}};
  class FormData {constructor(target){return Object.entries(target.elements).map(([k,v])=>[k,String(v.value)]);}}
  const env={document:{getElementById:id=>elements[id],createElement:tag=>new Element(tag)},window:{print(){prints++;}},FormData,Blob,URL:{createObjectURL(blob){blobs.push(blob);return 'blob:test';},revokeObjectURL(url){revoked.push(url);}}};
  return {env,elements,downloads,revoked,blobs,prints:()=>prints};
}
export const sample={scenario:{city:'San Diego, CA',year:2020,years:1,cash:80000,loan:'conventional',term:30},upfront_fee:0,summary:'Buy ahead',notice:'Educational only',final:{buy:105000,rent:100000,equity:90000,loan:200000},mortgage_payment:1500,closing_cost:9000,down_payment:71000,interest:10000,yearly:[{year:1,month:'2020-12',buy:105000,rent:100000,equity:90000,home:290000,loan:200000,buyer_investment:15000,owner_cost:2100,rent_cost:2000,owner_contribution:0,renter_contribution:100,budget:2100,expense_difference:100,wealth_difference:5000,label:'Historical'}]};
sample.monthly=[{...sample.yearly[0],renter_opening:80000,stock_return:.005,renter_gain:400,buyer_opening:0,buyer_gain:0,month_data_type:"Estimated",market_provenance:{rent:{classification:"Estimated",method:"LSTM historical reconstruction"},stock:{classification:"Historical"}}},{...sample.yearly[0],month:'2021-01',expense_difference:-100,wealth_difference:-5000},{...sample.yearly[0],month:'2021-02',expense_difference:0,wealth_difference:0}];

