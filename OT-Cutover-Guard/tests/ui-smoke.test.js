// A lightweight DOM/event harness for interface logic, not a rendered-browser test.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {webcrypto}=require('node:crypto');
const root=path.join(__dirname,'../web');
class Element {
 constructor(tag='div'){this.tagName=tag;this.children=[];this.listeners={};this.dataset={};this.style={};this.attributes={};this.value='';this.hidden=false;this.disabled=false;this.checked=false;this._text='';this.className='';this.classList={toggle:(name,on)=>{const s=new Set(this.className.split(' ').filter(Boolean));if(on===undefined)on=!s.has(name);if(on)s.add(name);else s.delete(name);this.className=[...s].join(' ');},add:(name)=>{this.classList.toggle(name,true);}};}
 append(...nodes){for(const n of nodes)this.children.push(typeof n==='string'?{textContent:n}:n);}
 replaceChildren(...nodes){this.children=[];this._text='';this.append(...nodes);}
 get textContent(){return this._text+this.children.map(n=>n.textContent||'').join('');}
 set textContent(v){this._text=String(v);this.children=[];}
 get options(){return this.children;}
 get firstChild(){return this.children[0];}
 setAttribute(k,v){this.attributes[k]=String(v);}
 addEventListener(k,fn){(this.listeners[k]??=[]).push(fn);}
 async emit(k,details={}){for(const fn of this.listeners[k]||[])await fn({target:this,preventDefault(){},...details});}
 click(){return this.emit('click');}
 remove(){}
}
function makeHarness(){
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const elements=new Map(),all=[];
 for(const m of html.matchAll(/<(\w+)(\s[^<>]*?)?>/g)){
   const attrs=m[2]||'',node=new Element(m[1]);
   const id=/\bid="([^"]+)"/.exec(attrs);if(id)elements.set(id[1],node);
   for(const k of ['tab','panel','goto','file']){const attr=new RegExp('data-'+k+'="([^"]+)"').exec(attrs);if(attr)node.dataset[k]=attr[1];}
   if(/\bhidden\b/.test(attrs))node.hidden=true;all.push(node);
 }
 const document={getElementById:id=>elements.get(id),createElement:t=>new Element(t),createTextNode:t=>({textContent:t}),querySelectorAll(sel){const k=/\[data-(\w+)\]/.exec(sel)?.[1];return all.filter(n=>k&&n.dataset[k]!==undefined);},body:new Element('body')};
 for(const id of ['sevFilter','deviceFilter','dispositionFilter'])elements.get(id).value='all';
 const blobs=[];const window={scrollTo(){},addEventListener(){},print(){}};
 const context=vm.createContext({document,window,console,crypto:webcrypto,TextEncoder,Blob,URL:{createObjectURL:b=>{blobs.push(b);return 'blob:test';},revokeObjectURL(){}},confirm:()=>true,setTimeout:()=>0});
 for(const name of ['engine.js','demo.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),context,{filename:name});
 const get=id=>elements.get(id);
 const click=async id=>get(id).emit('click');
 const tab=async id=>document.querySelectorAll('[data-tab]').find(n=>n.dataset.tab===id).emit('click');
 return {get,click,tab,blobs};
}
test('UI logic: demo, filtering, review, checklist, exports, restore and invalidation',async()=>{
 const {get,click,tab,blobs}=makeHarness();
 await click('demoBtn');
 assert.equal(get('deviceList').children.length,2);
 await click('analyzeBtn');
 assert.equal(get('findingList').children.length,10);
 assert.equal(get('topologyRows').children.length,2);
 assert.equal(get('summaryMetrics').children[1].children[0].textContent,'4');
 get('sevFilter').value='high';await get('sevFilter').emit('change');
 assert.equal(get('findingList').children.length,4);
 const inputs=get('findingList').children[0].children.at(-1);
 inputs.children[0].value='mitigate';await inputs.children[0].emit('change');
 inputs.children[1].value='Review before cutover';await inputs.children[1].emit('input');
 await tab('checklist');
 const check=get('checkItems').children[0].children[1].children[0];check.checked=true;await check.emit('change');
 get('operatorNotes').value='Hold for review';await get('operatorNotes').emit('input');
 await tab('report');
 assert.match(get('reportDoc').textContent,/Review before cutover/);
 assert.match(get('reportDoc').textContent,/Hold for review/);
 await click('exportJson');
 const evidence=JSON.parse(await blobs.at(-1).text());
 assert.equal(evidence.counts.high,4);assert.equal(evidence.findings.filter(f=>f.disposition==='mitigate').length,1);
 assert.equal(evidence.checklist.filter(c=>c.recorded).length,1);
 await click('exportCsv');assert.match(await blobs.at(-1).text(),/Review before cutover/);
 await click('saveBtn');
 const raw=await blobs.at(-1).text();
 assert.equal(JSON.parse(raw).reviewRecords.length,1);
 get('importFile').files=[{size:raw.length,text:async()=>raw}];
 await get('importFile').emit('change');
 await click('analyzeBtn');await tab('report');
 assert.match(get('reportDoc').textContent,/Review before cutover/);
 get('afterConfig').value='invalid';await get('afterConfig').emit('input');
 assert.equal(get('resultsEmpty').hidden,false);
});
