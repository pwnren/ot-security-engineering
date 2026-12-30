(function(){
'use strict';
const E=CutoverEngine;
const $=(id)=>document.getElementById(id);
const fields=['beforeConfig','afterConfig','beforeState','afterState'];
const metaFields=['project','ticket','engineer','window','expected'];
const dispositionLabels={unreviewed:'Unreviewed',expected:'Expected',mitigate:'Needs mitigation',accepted:'Accepted risk'};
const severityLabels={high:'High',review:'Review',info:'Info',coverage:'Coverage'};
const CHECKS=[
 ['pre','Preparation',[
 ['authorized','Confirm approved change ticket and window','Include operational stakeholders and authorization.'],
 ['capture','Capture complete baseline','Save running configuration and relevant operational outputs for each device.'],
 ['rollback','Confirm rollback plan and recovery access','Verify usable backups, rollback steps and approved out-of-band access.'],
 ['scope','Verify intended configuration scope','Check device identities, VRFs, VLANs, interfaces, peers and dependent services.']]],
 ['change','Implementation',[
 ['review','Review and disposition comparison findings','Resolve or record the approved treatment of each relevant finding.'],
 ['interfaces','Validate affected interfaces and redundancy','Check link, trunk, channel and failover status using appropriate show commands.'],
 ['routing','Validate routing and security boundaries','Check neighbors, routes, VRF membership, firewall policy and required connectivity.'],
 ['operations','Confirm dependent application and process health','Coordinate verification with operations or process control; do not rely on this tool alone.']]],
 ['post','Closeout',[
 ['evidence','Capture final evidence and verify configuration','Compare final observed state and record approved backup if required.'],
 ['decision','Record go/hold/rollback decision','Record the responsible reviewer, decision and rationale in the notes.'],
 ['handoff','Complete operations handoff','Provide evidence, remaining risks and follow-up actions.']]]
];
const allChecks=CHECKS.flatMap(([_,__,items])=>items);
let workspace,selectedId,report=null,dispositions={},checkValues={},operatorNotes='',active='workspace',pendingFile=null,pendingReviews=[],dirty=false,revision=0,analyzing=false;
function el(tag,text,cls){const p=document.createElement(tag);if(text!==undefined)p.textContent=String(text);if(cls)p.className=cls;return p;}
function button(text,callback,cls='secondary'){const p=el('button',text,cls);p.type='button';p.addEventListener('click',callback);return p;}
function showMessage(text,error=false){const n=$('notification');n.textContent=text;n.classList.toggle('error',error);n.hidden=false;}
function hideMessage(){$('notification').hidden=true;}
function newId(){return globalThis.crypto?.randomUUID?.()||'dev-'+Date.now()+'-'+Math.random().toString(16).slice(2);}
function newDevice(name){return {id:newId(),name,beforeConfig:'',afterConfig:'',beforeState:'',afterState:''};}
function blankWorkspace(){const d=newDevice('Device 1');return {metadata:{project:'',ticket:'',engineer:'',window:'',expected:''},devices:[d]};}
function current(){return workspace.devices.find(d=>d.id===selectedId);}
function invalidate(){
  dirty=true;revision++;pendingReviews=[];
  if(report){report=null;dispositions={};$('tabCount').hidden=true;renderResults();renderReport();}
}
function touch(){dirty=true;}
function tab(id){
  active=id;document.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==id);
  document.querySelectorAll('[data-tab]').forEach(p=>{const yes=p.dataset.tab===id;p.classList.toggle('active',yes);p.setAttribute('aria-selected',String(yes));});
  if(id==='results')renderResults();
  if(id==='checklist')renderChecklist();
  if(id==='report')renderReport();
  window.scrollTo({top:0,behavior:'instant'});
}
function formatBytes(s){const n=new TextEncoder().encode(s).length;return n<1024?n+' B':(n/1024).toFixed(1)+' KiB';}
function renderSizes(){const d=current();for(const k of fields)$(k+'Size').textContent=formatBytes(d[k])+' · '+(d[k]?d[k].split(/\r?\n/).length+' lines':'empty');}
function renderDevices(){
  const list=$('deviceList');list.replaceChildren();
  for(const d of workspace.devices){
    const count=fields.filter(k=>d[k].trim()).length;
    const p=button('',()=>{selectedId=d.id;hydrateDevice();renderDevices();},'device-item'+(d.id===selectedId?' active':''));
    p.setAttribute('aria-pressed',String(d.id===selectedId));
    const a=el('span');a.append(el('strong',d.name||'Unnamed device'),el('small',count+' of 4 captures'));
    p.append(a,el('span',undefined,'device-dot'+(d.beforeConfig.trim()&&d.afterConfig.trim()?' complete':'')));list.append(p);
  }
  $('deviceCount').textContent=workspace.devices.length+' / '+E.MAX_DEVICES;
  $('removeDeviceBtn').disabled=workspace.devices.length<=1;
  $('addDeviceBtn').disabled=workspace.devices.length>=E.MAX_DEVICES;
}
function hydrateDevice(){const d=current();$('deviceName').value=d.name;for(const k of fields)$(k).value=d[k];renderSizes();}
function hydrate(){
  for(const k of metaFields)$(k).value=workspace.metadata?.[k]||'';
  hydrateDevice();renderDevices();renderChecklist();renderResults();renderReport();
}
function reset(next){
  workspace=next;selectedId=next.devices[0].id;report=null;dispositions={};checkValues={};operatorNotes='';pendingReviews=[];revision++;dirty=false;hydrate();tab('workspace');$('tabCount').hidden=true;
}
function dis(f){return dispositions[f.id]||{status:'unreviewed',note:''};}
function findingKey(f){return JSON.stringify([f.deviceId||'',f.severity,f.category,f.subject,f.field,f.before,f.after,f.summary]);}
function savedRecords(){return report?report.findings.filter(f=>dis(f).status!=='unreviewed'||dis(f).note).map(f=>({key:findingKey(f),status:dis(f).status,note:dis(f).note})):pendingReviews;}
function setDisposition(f,val,note){dispositions[f.id]={status:val,note};touch();}
function stat(label,value,cls){const p=el('div',undefined,'metric '+cls);p.append(el('div',value,'value'),el('div',label,'label'));return p;}
function renderResults(){
 const empty=$('resultsEmpty'),content=$('resultsContent');
 empty.hidden=!!report;content.hidden=!report;if(!report)return;
 const counts=report.counts;
 $('summaryMetrics').replaceChildren(stat('Devices',report.devices.length,''),stat('High',counts.high,'high'),stat('Review',counts.review,'review'),stat('Info',counts.info,'info'),stat('Coverage gaps',counts.coverage,'coverage'));
 $('reviewCallout').textContent=(counts.high?counts.high+' high-priority observation(s). ':counts.high===0?'No high-priority observations in supported fields. ':'')+(counts.coverage?counts.coverage+' evidence/coverage observation(s). ':'')+'Review all findings and validate operational health. No automated go/no-go conclusion is made.';
 const rows=$('coverageRows');rows.replaceChildren();
 const value=(b,a)=>b+' → '+a;
 const op=(x,k)=>x.operational[k].recognized?String(x.operational[k].rows):'not seen';
 for(const d of report.devices){
   const tr=el('tr');tr.append(el('td',d.name),el('td',value(d.before.configurationRecognized?d.before.interfaces:'not seen',d.after.configurationRecognized?d.after.interfaces:'not seen')),el('td',value(op(d.before,'ipBrief'),op(d.after,'ipBrief'))),el('td',value(op(d.before,'trunks'),op(d.after,'trunks'))),el('td',value(op(d.before,'neighbors'),op(d.after,'neighbors'))));rows.append(tr);
 }
 const filter=$('deviceFilter'),last=filter.value;filter.replaceChildren(el('option','All devices'));
 filter.firstChild.value='all';
 for(const device of report.devices){const o=el('option',device.name);o.value=device.id;filter.append(o);}
 if(report.findings.some(f=>!f.deviceId)){const o=el('option','Cross-device');o.value='cross';filter.append(o);}
 if([...filter.options].some(o=>o.value===last))filter.value=last;
 renderTopology();
 renderFindings();
}
function renderTopology(){
 const holder=$('topologyRows');holder.replaceChildren();let shown=0,total=0;
 for(const device of report.devices){
   const before=new Map(device.observedNeighbors.before.map(n=>[n.key,n])),after=new Map(device.observedNeighbors.after.map(n=>[n.key,n]));
   const keys=[...new Set([...before.keys(),...after.keys()])].sort();total+=keys.length;
   for(const key of keys){
     if(shown>=30)continue;shown++;
     const x=before.get(key),y=after.get(key),row=el('div',undefined,'topology-row'),left=el('div',undefined,'topology-node'),right=el('div',undefined,'topology-node'),center=el('div',undefined,'topology-edge');
     const n=y||x;left.append(el('strong',device.name),el('small',n.interface));
     center.append(el('span',(x?.state||'not seen')+' → '+(y?.state||'not seen'),'topology-state'),el('span','→','topology-arrow'));
     right.append(el('strong',n.id),el('small',n.scope?'VRF '+n.scope+' · neighbor ID':'Neighbor router ID'));
     if(x?.state.startsWith('FULL')&&!y?.state.startsWith('FULL'))center.classList.add('topology-alert');
     row.append(left,center,right);holder.append(row);
   }
 }
 if(!shown)holder.append(el('p','No supported OSPF neighbor rows available.','small'));
 if(total>shown)holder.append(el('p','Showing '+shown+' of '+total+' captured adjacency records. Full observed records are available in evidence JSON.','small'));
}
function renderFindings(){
 if(!report)return;
 const q=$('search').value.trim().toLowerCase(),sev=$('sevFilter').value,dev=$('deviceFilter').value,disp=$('dispositionFilter').value;
 const subset=report.findings.filter(f=>(sev==='all'||sev===f.severity)&&(dev==='all'||dev===(f.deviceId||'cross'))&&(disp==='all'||disp===dis(f).status)&&(!q||[f.device,f.category,f.subject,f.field,f.before,f.after,f.summary,dis(f).note].join(' ').toLowerCase().includes(q)));
 $('visibleCount').textContent='('+subset.length+' of '+report.findings.length+')';
 const list=$('findingList');list.replaceChildren();
 if(!subset.length){list.append(el('p',report.findings.length?'No findings match the current filters.':'No differences in recognized fields. This is not proof of equivalence.','small'));return;}
 // Limit DOM nodes for unusually large comparisons. Export still includes all.
 const pageLimit=300;
 for(const f of subset.slice(0,pageLimit)){
   const p=el('article',undefined,'finding');
   const top=el('div',undefined,'find-top'),title=el('div');
   title.append(el('div',f.subject+' · '+f.field,'find-title'),el('div',f.id+' • '+f.device+' • '+f.category,'find-meta'));
   top.append(title,el('span',severityLabels[f.severity],'pill '+f.severity));p.append(top,el('p',f.summary,'find-summary'));
   if(f.before!=='(not explicitly configured)'||f.after!=='(not explicitly configured)'){
     const pair=el('div',undefined,'find-values');for(const [k,v] of [['Before',f.before],['After',f.after]]){const box=el('div',undefined,'find-val');box.append(el('span',k),document.createTextNode(v));pair.append(box);}p.append(pair);
   }
   const row=el('div',undefined,'review-inputs'),status=el('select'),note=el('input');
   status.setAttribute('aria-label','Disposition for '+f.id);
   for(const [k,v] of Object.entries(dispositionLabels)){const o=el('option',v);o.value=k;status.append(o);}
   status.value=dis(f).status;note.type='text';note.maxLength=1000;note.placeholder='Reviewer note / evidence reference';note.setAttribute('aria-label','Reviewer note for '+f.id);note.value=dis(f).note;
   status.addEventListener('change',()=>{setDisposition(f,status.value,note.value);if($('dispositionFilter').value!=='all')renderFindings();});
   note.addEventListener('input',()=>setDisposition(f,status.value,note.value));
   row.append(status,note);p.append(row);list.append(p);
 }
 if(subset.length>pageLimit)list.append(el('p','Showing first '+pageLimit+' results. Narrow filters to review more; exports include all.','small'));
}
function renderChecklist(){
 const holder=$('checkItems');holder.replaceChildren();
 for(const [id,heading,items] of CHECKS){
   const group=el('div',undefined,'check-group');group.append(el('h3',heading));
   for(const [key,title,detail] of items){
     const label=el('label',undefined,'check-item'),input=el('input'),desc=el('span',title);input.type='checkbox';input.checked=!!checkValues[key];input.addEventListener('change',()=>{checkValues[key]=input.checked;touch();progress();});desc.append(el('small',detail));label.append(input,desc);group.append(label);
   }holder.append(group);
 }
 $('operatorNotes').value=operatorNotes;progress();
}
function progress(){const n=allChecks.filter(([key])=>checkValues[key]).length;$('checkProgress').textContent=n+' of '+allChecks.length+' recorded';$('progressFill').style.width=(100*n/allChecks.length)+'%';}
function evidenceReport(){
 if(!report)return null;
 return {...report,reviewedAt:new Date().toISOString(),findings:report.findings.map(f=>({...f,disposition:dis(f).status,reviewNote:dis(f).note})),checklist:allChecks.map(([id,title,detail])=>({id,title,detail,recorded:!!checkValues[id]})),operatorNotes};
}
function makeTable(head,rows,classes){
 const wrap=el('div',undefined,'table-wrap'),table=el('table',undefined,'report-table'),thead=el('thead'),tr=el('tr');
 for(const h of head)tr.append(el('th',h));thead.append(tr);table.append(thead);
 const body=el('tbody');for(const values of rows){const row=el('tr');values.forEach((v,i)=>row.append(el('td',v,classes?.[i]||'')));body.append(row);}table.append(body);wrap.append(table);return wrap;
}
function renderReport(){
 $('reportDoc').hidden=!report;$('reportEmpty').hidden=!!report;
 for(const id of ['exportJson','exportCsv','printReport'])$(id).disabled=!report;
 if(!report)return;
 const r=evidenceReport(),doc=$('reportDoc');doc.replaceChildren();
 doc.append(el('h2','OT Cutover Guard — evidence report'),el('p','Generated '+r.generatedAt+' · parser '+r.version,'report-subtitle'));
 const dl=el('dl');for(const [label,key] of [['Project','project'],['Ticket','ticket'],['Engineer','engineer'],['Window','window'],['Planned changes','expected']])dl.append(el('dt',label),el('dd',r.metadata[key]||'Not entered'));doc.append(dl);
 doc.append(el('h3','Comparison summary'),el('p',r.devices.length+' device(s) · '+r.counts.high+' high · '+r.counts.review+' review · '+r.counts.info+' info · '+r.counts.coverage+' coverage. A reviewer must verify the actual cutover outcome.'));
 doc.append(makeTable(['Device','Interfaces (B → A)','IP rows (B → A)','Trunk rows (B → A)','OSPF rows (B → A)'],r.devices.map(d=>{
   const op=(x,k)=>x.operational[k].recognized?x.operational[k].rows:'not seen';
   return [d.name,(d.before.configurationRecognized?d.before.interfaces:'not seen')+' → '+(d.after.configurationRecognized?d.after.interfaces:'not seen'),op(d.before,'ipBrief')+' → '+op(d.after,'ipBrief'),op(d.before,'trunks')+' → '+op(d.after,'trunks'),op(d.before,'neighbors')+' → '+op(d.after,'neighbors')];
 })));
 doc.append(el('h3','Evidence fingerprints (SHA-256)'),el('p','Fingerprints identify exact pasted or loaded text; they do not prove authenticity. Raw captures are not included.'));
 doc.append(makeTable(['Device','Capture','SHA-256'],r.devices.flatMap(d=>Object.entries(d.hashes).map(([k,v])=>[d.name,k,v||'No capture / digest unavailable'])),['','','hash']));
 doc.append(el('h3','Findings and review records'));
 if(r.findings.length)doc.append(makeTable(['Finding','Before / After','Disposition / note'],r.findings.map(f=>[f.id+' · '+severityLabels[f.severity]+' · '+f.device+' · '+f.subject+' / '+f.field+' — '+f.summary,'Before: '+f.before+' | After: '+f.after,dispositionLabels[f.disposition]+(f.reviewNote?' — '+f.reviewNote:'')])));
 else doc.append(el('p','No differences detected in recognized fields. This is not a guarantee of equivalence.'));
 doc.append(el('h3','Manual cutover checklist'),makeTable(['Item','Recorded'],r.checklist.map(c=>[c.title,c.recorded?'Yes':'Not recorded'])));
 doc.append(el('h3','Operations notes / decision'),el('pre',r.operatorNotes||'Not recorded'));
 doc.append(el('h3','Limitations'));const ul=el('ul');for(const l of r.limitations)ul.append(el('li',l));doc.append(ul);
}
async function runAnalysis(){
 hideMessage();if(analyzing)return;
 analyzing=true;const thisRev=revision;const btn=$('analyzeBtn');btn.disabled=true;btn.textContent='Analyzing…';
 try{
   const oldRecords=savedRecords();
   const snapshot=JSON.parse(JSON.stringify(workspace));
   const next=await E.analyze(snapshot);
   if(thisRev!==revision){showMessage('Workspace changed while analysis was running. Run analysis again.',true);return;}
   report=next;dispositions={};pendingReviews=[];const oldByKey=new Map(oldRecords.map(r=>[r.key,r]));for(const f of report.findings){const old=oldByKey.get(findingKey(f));if(old)dispositions[f.id]={status:old.status,note:old.note};}touch();$('tabCount').textContent=report.findings.length;$('tabCount').hidden=false;
   $('sevFilter').value='all';$('deviceFilter').value='all';$('dispositionFilter').value='all';$('search').value='';
   tab('results');
 }catch(err){showMessage(err.message||'Analysis failed.',true);}
 finally{analyzing=false;btn.disabled=false;btn.textContent='Analyze snapshots →';}
}
function download(name,text,type){
 const blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function reportName(suffix){const stem=(workspace.metadata.ticket||'cutover').replace(/[^a-z0-9_-]/gi,'-').slice(0,70)||'cutover';return stem+suffix;}
function csvCell(v){let x=String(v??'');if(/^[\s\uFEFF]*[=+\-@]/.test(x)||/^[\t\r\n]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"';}
function saveWorkspace(){
 if(!confirm('Workspace JSON contains complete raw captures and may include passwords, SNMP strings, network addresses or other sensitive material. Save it only to approved storage. Continue?'))return;
 download(reportName('-workspace.json'),JSON.stringify({schema:'ot-cutover-guard/workspace/v1',workspace,checkValues,operatorNotes,reviewRecords:savedRecords()},null,2),'application/json');dirty=false;showMessage('Workspace export prepared. Review the saved file and store it securely.');
}
function guardReplace(){return !dirty||confirm('Replace current unsaved workspace and review data?');}
function validateImport(obj){
 if(obj?.schema!=='ot-cutover-guard/workspace/v1')throw Error('Unsupported workspace format.');
 const w=obj.workspace;E.validateWorkspace(w);
 const safeMeta={};for(const k of metaFields){const v=w.metadata?.[k]??'';if(typeof v!=='string'||v.length>4000)throw Error('Invalid metadata field '+k);safeMeta[k]=v;}
 const vals={};for(const [key] of allChecks)vals[key]=obj.checkValues?.[key]===true;
 const reviews=(Array.isArray(obj.reviewRecords)?obj.reviewRecords:[]).filter(r=>r&&typeof r.key==='string'&&r.key.length<100000&&Object.hasOwn(dispositionLabels,r.status)&&typeof r.note==='string').slice(0,10000).map(r=>({key:r.key,status:r.status,note:r.note.slice(0,1000)}));
 return {reviews,w:{metadata:safeMeta,devices:w.devices.map(d=>({id:d.id,name:d.name,...Object.fromEntries(fields.map(k=>[k,d[k]]))}))},vals,notes:typeof obj.operatorNotes==='string'?obj.operatorNotes.slice(0,8000):''};
}
$('importBtn').addEventListener('click',()=>{if(guardReplace())$('importFile').click();});
$('importFile').addEventListener('change',async e=>{
 const file=e.target.files?.[0];e.target.value='';if(!file)return;
 try{if(file.size>80*1024*1024)throw Error('Workspace file is too large.');const v=validateImport(JSON.parse(await file.text()));reset(v.w);checkValues=v.vals;operatorNotes=v.notes;pendingReviews=v.reviews;renderChecklist();showMessage('Workspace opened. Re-run analysis to regenerate findings and restore matching review records.');}
 catch(err){showMessage('Could not open workspace: '+err.message,true);}
});
$('saveBtn').addEventListener('click',saveWorkspace);
$('demoBtn').addEventListener('click',()=>{if(!guardReplace())return;reset(JSON.parse(JSON.stringify(DEMO_WORKSPACE)));dirty=true;showMessage('Synthetic example loaded. Analyze to inspect an intended VLAN addition, OSPF changes and missing evidence.');});
$('clearBtn').addEventListener('click',()=>{if(!guardReplace())return;reset(blankWorkspace());hideMessage();});
$('addDeviceBtn').addEventListener('click',()=>{if(workspace.devices.length>=E.MAX_DEVICES)return;const d=newDevice('Device '+(workspace.devices.length+1));workspace.devices.push(d);selectedId=d.id;invalidate();hydrateDevice();renderDevices();});
$('removeDeviceBtn').addEventListener('click',()=>{if(workspace.devices.length<=1||!confirm('Remove '+current().name+' and its captures?'))return;workspace.devices=workspace.devices.filter(d=>d.id!==selectedId);selectedId=workspace.devices[0].id;invalidate();hydrateDevice();renderDevices();});
$('deviceName').addEventListener('input',e=>{current().name=e.target.value;invalidate();renderDevices();});
for(const k of metaFields)$(k).addEventListener('input',e=>{workspace.metadata[k]=e.target.value;invalidate();});
for(const k of fields)$(k).addEventListener('input',e=>{current()[k]=e.target.value;invalidate();renderSizes();renderDevices();});
document.querySelectorAll('[data-file]').forEach(btn=>btn.addEventListener('click',()=>{pendingFile={field:btn.dataset.file,id:selectedId};$('captureFile').click();}));
$('captureFile').addEventListener('change',async e=>{
 const file=e.target.files?.[0],target=pendingFile;pendingFile=null;e.target.value='';if(!file||!target)return;
 try{
   if(file.size>E.MAX_TEXT)throw Error('File exceeds the 2 MiB capture limit.');
   const text=await file.text(),d=workspace.devices.find(x=>x.id===target.id);
   if(!d)throw Error('Device no longer exists.');
   if(text.includes('\u0000'))throw Error('File appears binary or UTF-16. Save it as UTF-8 text first.');
   if(d[target.field]&&!confirm('Replace the existing '+target.field+' capture?'))return;
   d[target.field]=text;invalidate();if(target.id===selectedId)hydrateDevice();renderDevices();hideMessage();
 }catch(err){showMessage(err.message,true);}
});
$('analyzeBtn').addEventListener('click',runAnalysis);
$('toWorkspace').addEventListener('click',()=>tab('workspace'));
document.querySelectorAll('[data-tab]').forEach(el=>el.addEventListener('click',()=>tab(el.dataset.tab)));
document.querySelectorAll('[data-goto]').forEach(el=>el.addEventListener('click',()=>tab(el.dataset.goto)));
for(const id of ['search','sevFilter','deviceFilter','dispositionFilter'])$(id).addEventListener(id==='search'?'input':'change',renderFindings);
$('operatorNotes').addEventListener('input',e=>{operatorNotes=e.target.value;touch();});
$('exportJson').addEventListener('click',()=>{const r=evidenceReport();if(!r)return;download(reportName('-evidence.json'),JSON.stringify(r,null,2),'application/json');showMessage('Evidence JSON prepared; no raw captures included.');});
$('exportCsv').addEventListener('click',()=>{const r=evidenceReport();if(!r)return;const cols=['id','device','severity','category','subject','field','before','after','summary','disposition','reviewNote'];const rows=[cols.map(csvCell).join(','),...r.findings.map(f=>cols.map(k=>csvCell(f[k])).join(','))];download(reportName('-findings.csv'),rows.join('\r\n'),'text/csv;charset=utf-8');showMessage('Findings CSV prepared.');});
$('printReport').addEventListener('click',()=>{renderReport();window.print();});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
reset(blankWorkspace());
})();
