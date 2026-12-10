// /tests/public-dom-fixture.mjs
export function publicFixture(page){
  class Element{constructor(tag){this.tagName=tag.toUpperCase();this.nodeType=1;this.children=[];this.dataset={};this.events={};this.value='';this._text='';}set textContent(v){this._text=String(v);this.children=[];}get textContent(){return this._text+this.children.map(n=>n.textContent).join(' ');}append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this._text='';this.children=nodes;}addEventListener(name,fn){this.events[name]=fn;}scrollIntoView(){this.scrolled=true;}}
  const elements=Object.fromEntries(['publicContent','pageStatus','dataYear','dataSource','dataFilters'].map(id=>[id,new Element('div')]));elements.publicContent.dataset.page=page;
  const doc={getElementById:id=>elements[id],createElement:tag=>new Element(tag)};
  return {doc,target:elements.publicContent,state:elements.pageStatus,elements};
}
export const series={key:'home',name:'Home values',short:'Home',unit:'USD',region:'San Diego, CA',provider:'Zillow',description:'Typical value',counts:{Verified:1},first_actual:'2020-01',last_actual:'2020-01',forecast_through:null,years:[{year:2020,verified:1,estimated:[],missing:['2020-02']}]};
export const overview={model:null,publication:{created_at:null},sources:[series],gap_limits:'2 consecutive months'};
