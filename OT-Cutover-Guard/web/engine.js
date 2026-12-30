/* Deterministic, read-only parsing and comparison of supported IOS/IOS XE
   configuration blocks and selected operational CLI table formats. */
(function(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CutoverEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';
  const VERSION = '0.1.0';
  const MAX_TEXT = 2 * 1024 * 1024;
  const MAX_DEVICES = 25;
  const SEVS = { high: 0, review: 1, info: 2, coverage: 3 };
  const sorted = (xs) => [...xs].sort((a,b)=> String(a).localeCompare(String(b),'en',{numeric:true}));
  const str = (v) => String(v ?? '');
  const norm = (x) => str(x).trim().replace(/\s+/g,' ');
  const lines = (x) => str(x).replace(/\r\n?/g,'\n').split('\n');
  const clean = (x) => norm(x).replace(/[\x00-\x1f\x7f]/g,'');
  const knownNames = [
    [/^(?:TwentyFiveGigE|TwentyFiveGigabitEthernet|Twe)(?=\d)/i,'Twe'],
    [/^(?:HundredGigE|HundredGigabitEthernet|Hu)(?=\d)/i,'Hu'],
    [/^(?:FortyGigabitEthernet|FortyGigE|Fo)(?=\d)/i,'Fo'],
    [/^(?:TenGigabitEthernet|TenGigE|Te)(?=\d)/i,'Te'],
    [/^(?:GigabitEthernet|Gi)(?=\d)/i,'Gi'],
    [/^(?:FastEthernet|Fa)(?=\d)/i,'Fa'],
    [/^(?:Ethernet|Eth|Et)(?=\d)/i,'Eth'],
    [/^(?:Port-channel|PortChannel|Po)(?=\d)/i,'Po'],
    [/^(?:Vlan|Vl)(?=\d)/i,'Vl'],
    [/^(?:Loopback|Lo)(?=\d)/i,'Lo'],
    [/^(?:Tunnel|Tu)(?=\d)/i,'Tu'],
    [/^(?:Serial|Se)(?=\d)/i,'Se'],
    [/^(?:Management|Mgmt)(?=\d)/i,'Mgmt']
  ];
  function ifaceName(x) {
    let s=norm(x).replace(/\s+/g,'');
    for(const [re,p] of knownNames) if(re.test(s)) return s.replace(re,p);
    return s;
  }
  function ifaceLike(x) { return /^(?:Twe|Hu|Fo|Te|Gi|Fa|Eth|Po|Vl|Lo|Tu|Se|Mgmt)\d[\d./:]*$/i.test(ifaceName(x)); }
  function validIPv4(s) { const a=str(s).split('.');return a.length===4 && a.every(p=>/^\d{1,3}$/.test(p)&&Number(p)<=255); }
  function vlanSet(expr) {
    const s=norm(expr).toLowerCase().replace(/\s/g,'');
    if(s==='all') return new Set(Array.from({length:4094},(_,i)=>i+1));
    if(s==='none') return new Set();
    if(!s) return null;
    const set=new Set();
    for(const item of s.split(',')){
      const m=/^(\d+)(?:-(\d+))?$/.exec(item);
      if(!m) return null;
      const a=Number(m[1]),b=Number(m[2]??m[1]);
      if(a<1 || b>4094 || b<a) return null;
      for(let i=a;i<=b;i++) set.add(i);
    }
    return set;
  }
  function compact(ids) {
    if(ids==='all')return 'all';
    const a=[...ids].sort((x,y)=>x-y);
    if(a.length===4094) return 'all';
    if(!a.length) return 'none';
    const out=[];
    let start=a[0],last=a[0];
    for(let i=1;i<=a.length;i++){
      if(i<a.length && a[i]===last+1){last=a[i];continue;}
      out.push(start===last?String(start):start+'-'+last);
      start=last=a[i];
    }
    return out.join(',');
  }
  function setVlan(old,cmd) {
    const m=/^(?:(add|remove|except)\s+)?(.+)$/i.exec(norm(cmd));
    if(!m) return null;
    const delta=vlanSet(m[2]);if(!delta) return null;
    if(!m[1]) return delta.size===4094?'all':delta;
    const mode=m[1].toLowerCase();
    const original=old===null?null:new Set(old==='all'?vlanSet('all'):old);
    if(mode==='except') return new Set([...vlanSet('all')].filter(x=>!delta.has(x)));
    if(original===null) return null;
    if(mode==='add') for(const x of delta) original.add(x);
    if(mode==='remove') for(const x of delta) original.delete(x);
    return original;
  }
  function blankIface(name){
    return {name,description:'',admin:'shutdown not seen',vrf:'default',mode:'unspecified',accessVlan:'',nativeVlan:'',allowed:'all',allowedExplicit:false,addresses:new Set(),ospf:'',hello:'',dead:'',channel:'',aclIn:'',aclOut:'',helpers:new Set(),portfast:'',bpduguard:''};
  }
  function parseConfig(input) {
    const text=str(input);
    const result={hostname:'',interfaces:new Map(),vrfs:new Set(),vlans:new Map(),ospf:new Map(),routes:new Set(),warnings:[],valid:false,recognized:0};
    let context=null, banner=null, vlanIds=[];
    const warn=(s)=>{if(!result.warnings.includes(s) && result.warnings.length<30)result.warnings.push(s);};
    if(/--More--|\boutput truncated\b|%\s*(?:invalid input|incomplete command|ambiguous command)/i.test(text)) warn('CLI pagination, error or truncation marker detected; capture may be incomplete.');
    for(let raw of lines(text)){
      const l=raw.trim();if(!l)continue;
      if(banner!==null){if(l.includes(banner))banner=null;continue;}
      let m;
      if((m=/^banner\s+\S+\s+(\^\S|[\s\S])/i.exec(l))){
        const delim=m[1], rest=l.slice(m[0].length);
        if(!rest.includes(delim))banner=delim;
        context=null;continue;
      }
      if(/^!|^end$|^exit(?:-address-family)?$|^\S+[>#]\s*(?:show\s|$)/i.test(l)){context=null;continue;}
      if((m=/^hostname\s+(\S+)$/i.exec(l))){result.hostname=clean(m[1]);result.recognized++;context=null;continue;}
      if((m=/^interface\s+(.+)$/i.exec(l))){
        if(/^range\b/i.test(m[1])){warn('Interface ranges are not expanded; supply a full running configuration.');context=null;continue;}
        const name=ifaceName(m[1]);
        if(!ifaceLike(name)){warn('Unrecognized interface naming encountered; those blocks are not compared.');context=null;continue;}
        if(result.interfaces.has(name)){warn('Repeated interface block '+name+'; recognized fields are applied in capture order.');}
        else result.interfaces.set(name,blankIface(name));
        context={kind:'interface',obj:result.interfaces.get(name)}; result.recognized++;continue;
      }
      if((m=/^(?:vrf definition|ip vrf)\s+(\S+)$/i.exec(l))){result.vrfs.add(m[1]);result.recognized++;context=null;continue;}
      if((m=/^vlan\s+([\d,\-]+)$/i.exec(l))){
        const set=vlanSet(m[1]);if(!set){warn('Invalid VLAN definition ignored.');context=null;continue;}
        vlanIds=[...set]; for(const v of vlanIds)if(!result.vlans.has(v))result.vlans.set(v,'');
        result.recognized++;context={kind:'vlan'};continue;
      }
      if((m=/^router ospf\s+(\d+)(?:\s+vrf\s+(\S+))?$/i.exec(l))){
        const pid=m[1],vrf=m[2]||'default',key=vrf+' / '+pid;
        if(!result.ospf.has(key))result.ospf.set(key,{pid,vrf,routerId:'',networks:new Set(),passive:new Set(),timers:new Set()});
        context={kind:'ospf',obj:result.ospf.get(key)};result.recognized++;continue;
      }
      if(/^ip route\s+/i.test(l)){result.routes.add(clean(l));result.recognized++;context=null;continue;}
      if(/^(?:router\s|ip access-list\s|ipv6 access-list\s|line\s|policy-map\s|class-map\s|route-map\s|address-family\s|control-plane\s|crypto\s)/i.test(l)){context=null;continue;}
      if(!context)continue;
      const c=context.obj;
      if(context.kind==='vlan'){
        if((m=/^name\s+(.+)$/i.exec(l))) for(const v of vlanIds)result.vlans.set(v,clean(m[1]));
        continue;
      }
      if(context.kind==='ospf'){
        if((m=/^router-id\s+(\S+)$/i.exec(l))){if(validIPv4(m[1]))c.routerId=m[1];else warn('Unrecognized OSPF router-id ignored.');}
        else if(/^network\s+\S+\s+\S+\s+area\s+\S+$/i.test(l))c.networks.add(clean(l));
        else if(/^(?:no\s+)?passive-interface\s+/i.test(l))c.passive.add(clean(l));
        else if(/^timers\s+/i.test(l))c.timers.add(clean(l));
        else if(!/^\s/.test(raw)) context=null;
        continue;
      }
      if(context.kind!=='interface')continue;
      if((m=/^description\s+(.+)$/i.exec(l)))c.description=clean(m[1]);
      else if(/^no description$/i.test(l))c.description='';
      else if(/^shutdown$/i.test(l))c.admin='shutdown';
      else if(/^no shutdown$/i.test(l))c.admin='shutdown not seen';
      else if((m=/^(?:ip )?vrf forwarding\s+(\S+)$/i.exec(l))){c.vrf=m[1];}
      else if(/^no (?:ip )?vrf forwarding\b/i.test(l))c.vrf='default';
      else if(/^no switchport$/i.test(l))c.mode='routed';
      else if(/^switchport$/i.test(l))c.mode='switchport';
      else if((m=/^switchport mode\s+(.+)$/i.exec(l)))c.mode=clean(m[1]).toLowerCase();
      else if((m=/^switchport access vlan\s+(\d+)$/i.exec(l)))c.accessVlan=m[1];
      else if(/^no switchport access vlan$/i.test(l))c.accessVlan='';
      else if((m=/^switchport trunk native vlan\s+(\d+)$/i.exec(l)))c.nativeVlan=m[1];
      else if(/^no switchport trunk native vlan$/i.test(l))c.nativeVlan='';
      else if((m=/^switchport trunk allowed vlan\s+(.+)$/i.exec(l))){
        c.allowedExplicit=true;c.allowed=setVlan(c.allowed,m[1]);
        if(c.allowed===null)warn('Unparsed allowed VLAN expression on '+c.name+'.');
      }
      else if(/^no switchport trunk allowed vlan$/i.test(l)){c.allowed='all';c.allowedExplicit=false;}
      else if((m=/^ip address\s+(\S+)\s+(\S+)(?:\s+(secondary))?$/i.exec(l))&&validIPv4(m[1])&&validIPv4(m[2]))c.addresses.add(m[1]+' '+m[2]+(m[3]?' secondary':''));
      else if(/^ip address (?:dhcp|negotiated)\b/i.test(l))c.addresses.add(clean(l).slice(11));
      else if(/^no ip address$/i.test(l))c.addresses.clear();
      else if((m=/^ip ospf\s+(\d+)\s+area\s+(\S+)$/i.exec(l)))c.ospf=m[1]+' area '+m[2];
      else if((m=/^ip ospf hello-interval\s+(\d+)$/i.exec(l)))c.hello=m[1];
      else if((m=/^ip ospf dead-interval\s+(.+)$/i.exec(l)))c.dead=clean(m[1]);
      else if((m=/^channel-group\s+(\d+)(?:\s+mode\s+(\S+))?$/i.exec(l)))c.channel=m[1]+(m[2]?' '+m[2]:'');
      else if(/^no channel-group\b/i.test(l))c.channel='';
      else if((m=/^ip access-group\s+(\S+)\s+(in|out)$/i.exec(l)))c[m[2].toLowerCase()==='in'?'aclIn':'aclOut']=m[1];
      else if((m=/^ip helper-address\s+(.+)$/i.exec(l)))c.helpers.add(clean(m[1]));
      else if(/^spanning-tree portfast\b/i.test(l)||/^no spanning-tree portfast\b/i.test(l))c.portfast=clean(l);
      else if(/^spanning-tree bpduguard\b/i.test(l)||/^no spanning-tree bpduguard\b/i.test(l))c.bpduguard=clean(l);
      else if(!/^\s/.test(raw))context=null;
    }
    result.valid=!!(result.interfaces.size||result.vrfs.size||result.vlans.size||result.ospf.size||result.routes.size);
    if(!result.valid)warn('No supported configuration blocks recognized.');
    return result;
  }
  function parseState(input){
    const result={ipBrief:new Map(),trunks:new Map(),neighbors:new Map(),coverage:{ipBrief:false,trunks:false,neighbors:false},warnings:[]};
    const text=str(input);
    if(/--More--|\boutput truncated\b|%\s*(?:invalid input|incomplete command|ambiguous command)/i.test(text))result.warnings.push('Operational output contains a CLI error, pagination or truncation marker.');
    let section='', currentScope='';
    for(const raw of lines(text)){
      const l=raw.trim();if(!l)continue;let m;
      if((m=/^\S+[>#]\s*(.*)$/.exec(l))){
        section='';const command=m[1];
        const vrf=/\bvrf\s+(\S+)/i.exec(command);currentScope=vrf?vrf[1]:'';
        continue;
      }
      if(/^show\s+/i.test(l)){section='';const vrf=/\bvrf\s+(\S+)/i.exec(l);currentScope=vrf?vrf[1]:'';continue;}
      if(/^Interface\s+IP-Address\s+OK\?\s+Method\s+Status\s+Protocol/i.test(l)){section='ipBrief';result.coverage.ipBrief=true;continue;}
      if(/^Port\s+Mode\s+Encapsulation\s+Status\s+Native vlan/i.test(l)){section='trunks';result.coverage.trunks=true;continue;}
      if(/^Port\s+Vlans allowed on trunk/i.test(l)){section='allowed';continue;}
      if(/^Port\s+Vlans/i.test(l)){section='';continue;}
      if(/^Neighbor ID\s+Pri\s+State\s+Dead Time\s+Address\s+Interface/i.test(l)){section='neighbors';result.coverage.neighbors=true;continue;}
      if(section==='ipBrief'&&(m=/^(\S+)\s+(\S+)\s+(?:YES|NO)\s+\S+\s+(.+?)\s+(up|down)$/i.exec(l))&&ifaceLike(m[1])){
        result.ipBrief.set(ifaceName(m[1]),{address:m[2],status:norm(m[3]).toLowerCase(),protocol:m[4].toLowerCase()});continue;
      }
      if(section==='trunks'&&(m=/^(\S+)\s+\S+\s+\S+\s+(\S+)\s+(\d+)$/i.exec(l))&&ifaceLike(m[1])){
        result.trunks.set(ifaceName(m[1]),{status:m[2].toLowerCase(),native:m[3],allowed:null});continue;
      }
      if(section==='allowed'&&(m=/^(\S+)\s+([\d,\-\s]+|all|none)$/i.exec(l))&&ifaceLike(m[1])){
        const obj=result.trunks.get(ifaceName(m[1]));const set=vlanSet(m[2]);if(obj&&set!==null)obj.allowed=set;continue;
      }
      if(section==='neighbors'&&(m=/^(\S+)\s+\d+\s+(\S+)\s+\S+\s+(\S+)\s+(\S+)$/i.exec(l))&&validIPv4(m[1])&&ifaceLike(m[4])){
        const name=ifaceName(m[4]), key=(currentScope?currentScope+' / ':'')+m[1]+' @ '+name;
        if(result.neighbors.has(key)&&!result.warnings.includes('Repeated neighbor/interface key; scope may be ambiguous.')) result.warnings.push('Repeated neighbor/interface key; scope may be ambiguous.');
        result.neighbors.set(key,{id:m[1],state:m[2].toUpperCase(),address:m[3],interface:name,scope:currentScope});continue;
      }
      if(/^\S+\s*#|^%|^show\s/i.test(l))section='';
    }
    return result;
  }
  const toText=(a)=>a instanceof Set?sorted(a).join('; ')||'(none)':a===null||a===undefined?'(not available)':str(a)||'(not explicitly configured)';
  function compareDevice(device,configBefore,configAfter,stateBefore,stateAfter,add){
    const dev=device.name||'Unnamed device'; const f=(severity,category,subject,field,before,after,summary)=>add({device:dev,deviceId:device.id,severity,category,subject,field,before:toText(before),after:toText(after),summary});
    for(const [when,c] of [['Before',configBefore],['After',configAfter]]) for(const w of c.warnings)f('coverage','Evidence',when,'Configuration capture','','',w);
    for(const [when,s] of [['Before',stateBefore],['After',stateAfter]]) for(const w of s.warnings)f('coverage','Evidence',when,'Operational capture','','',w);
    if(configBefore.hostname&&configAfter.hostname&&configBefore.hostname!==configAfter.hostname)f('high','Identity',dev,'Hostname',configBefore.hostname,configAfter.hostname,'Verify these captures belong to the same intended device.');
    if(configBefore.valid&&configAfter.valid){
      const a=configBefore,b=configAfter;
      if(a.interfaces.size>3&&b.interfaces.size<a.interfaces.size*0.6)f('high','Evidence',dev,'Interface coverage',a.interfaces.size,b.interfaces.size,'Many fewer interface blocks in after capture; verify that both are full running configurations.');
      const diff=(sev,cat,subject,field,x,y,summary)=>{if(toText(x)!==toText(y))f(sev,cat,subject,field,x,y,summary);};
      for(const name of sorted(new Set([...a.interfaces.keys(),...b.interfaces.keys()]))){
        const x=a.interfaces.get(name),y=b.interfaces.get(name);
        if(!x||!y){f(x?'high':'info','Interface',name,'Config block',x?'present':'not seen',y?'present':'not seen',x?'Previous interface block not seen in after capture; verify completeness and intended removal.':'New interface block observed.');continue;}
        diff(y.admin==='shutdown'?'high':'review','Interface',name,'Configured shutdown',x.admin,y.admin,'Administrative configuration changed; correlate with operational evidence.');
        diff('high','Segmentation',name,'VRF',x.vrf,y.vrf,'Interface VRF changed; validate routing isolation and reachability.');
        diff('high','Interface',name,'IPv4 addresses',x.addresses,y.addresses,'Configured IPv4 addresses changed; check endpoints and gateway dependencies.');
        diff('review','Switching',name,'Switchport mode',x.mode,y.mode,'Layer 2/3 mode changed.');
        diff('high','Segmentation',name,'Access VLAN',x.accessVlan,y.accessVlan,'Access VLAN assignment changed.');
        diff('high','Switching',name,'Native VLAN',x.nativeVlan,y.nativeVlan,'Native VLAN changed; verify peer configuration.');
        if(x.allowedExplicit||y.allowedExplicit){
          if(x.allowed===null||y.allowed===null)f('coverage','Switching',name,'Allowed VLANs','','','Allowed VLAN expression could not be evaluated.');
          else if(compact(x.allowed)!==compact(y.allowed)){
            const xset=x.allowed==='all'?vlanSet('all'):x.allowed,yset=y.allowed==='all'?vlanSet('all'):y.allowed;
            const removed=new Set([...xset].filter(v=>!yset.has(v))),added=new Set([...yset].filter(v=>!xset.has(v)));
            f(removed.size?'high':'review','Switching',name,'Allowed VLANs',compact(x.allowed),compact(y.allowed),'Removed: '+compact(removed)+'; added: '+compact(added)+'. Validate approved VLANs and peer trunk.');
          }
        }
        diff('review','Redundancy',name,'EtherChannel membership',x.channel,y.channel,'Channel group or mode changed; verify bundle and peer.');
        diff('review','Routing',name,'OSPF process/area',x.ospf,y.ospf,'Interface OSPF binding changed.');
        diff('review','Routing',name,'OSPF hello interval',x.hello,y.hello,'Hello timer changed; validate peer compatibility.');
        diff('review','Routing',name,'OSPF dead interval',x.dead,y.dead,'Dead timer changed; validate peer compatibility.');
        diff('high','Segmentation',name,'Inbound ACL reference',x.aclIn,y.aclIn,'ACL reference changed; policy contents are not evaluated.');
        diff('high','Segmentation',name,'Outbound ACL reference',x.aclOut,y.aclOut,'ACL reference changed; policy contents are not evaluated.');
        diff('review','Services',name,'IP helper addresses',x.helpers,y.helpers,'Relay configuration changed; validate dependent services.');
        diff('review','Switching',name,'PortFast',x.portfast,y.portfast,'Spanning-tree edge setting changed.');
        diff('review','Switching',name,'BPDU Guard',x.bpduguard,y.bpduguard,'Spanning-tree guard setting changed.');
        // Descriptions may include internal identifiers; only note whether changed.
        if(x.description!==y.description)f('info','Interface',name,'Description','(omitted)','(omitted)','Interface description changed.');
      }
      for(const v of sorted(new Set([...a.vrfs,...b.vrfs])))if(a.vrfs.has(v)!==b.vrfs.has(v))f(a.vrfs.has(v)?'high':'review','Segmentation',v,'VRF definition',a.vrfs.has(v)?'present':'not seen',b.vrfs.has(v)?'present':'not seen','VRF definition presence changed.');
      for(const v of sorted(new Set([...a.vlans.keys(),...b.vlans.keys()]))){
        if(a.vlans.has(v)!==b.vlans.has(v))f(a.vlans.has(v)?'high':'info','Switching','VLAN '+v,'VLAN definition',a.vlans.has(v)?'present':'not seen',b.vlans.has(v)?'present':'not seen','VLAN definition presence changed.');
        else if(a.vlans.get(v)!==b.vlans.get(v))f('info','Switching','VLAN '+v,'VLAN name','(omitted)','(omitted)','VLAN name changed.');
      }
      for(const key of sorted(new Set([...a.ospf.keys(),...b.ospf.keys()]))){
        const x=a.ospf.get(key),y=b.ospf.get(key);
        if(!x||!y){f(x?'high':'review','Routing',key,'OSPF process',x?'present':'not seen',y?'present':'not seen','OSPF process presence changed.');continue;}
        diff('high','Routing',key,'Router ID',x.routerId,y.routerId,'OSPF router ID changed; confirm domain uniqueness and adjacency impact.');
        diff('review','Routing',key,'Network statements',x.networks,y.networks,'OSPF network statements changed.');
        diff('review','Routing',key,'Passive-interface statements',x.passive,y.passive,'OSPF passive-interface statements changed.');
        diff('review','Routing',key,'Process timers',x.timers,y.timers,'OSPF process timer settings changed.');
      }
      // Compare static routes by exact normalized statements; stripping optional
      // route names keeps arbitrary text out of reports.
      const sanitizeRoute=(x)=>x.replace(/\s+name\s+\S+/gi,' name (omitted)');
      for(const r of sorted(a.routes))if(!b.routes.has(r))f('high','Routing','Static route','Route statement',sanitizeRoute(r),'not seen','Previous static route statement not seen.');
      for(const r of sorted(b.routes))if(!a.routes.has(r))f('review','Routing','Static route','Route statement','not seen',sanitizeRoute(r),'New static route statement observed.');
    }else{
      f('coverage','Evidence',dev,'Configuration comparison',configBefore.valid?'supported blocks recognized':'unavailable',configAfter.valid?'supported blocks recognized':'unavailable','Configuration comparison skipped; provide both full running configurations.');
    }
    const a=stateBefore,b=stateAfter;
    const labels={ipBrief:'show ip interface brief',trunks:'show interfaces trunk',neighbors:'show ip ospf neighbor'};
    for(const k of Object.keys(labels)){
      if(!a.coverage[k]||!b.coverage[k]){
        f('coverage','Operational state',dev,labels[k],a.coverage[k]?'recognized':'not recognized',b.coverage[k]?'recognized':'not recognized','Both supported table headers are needed to compare this evidence. Missing output is not a pass.');
      }else if(!a[k].size||!b[k].size){
        f('coverage','Operational state',dev,labels[k]+' rows',a[k].size,b[k].size,'At least one recognized table has zero parsed rows; verify empty output versus unsupported or incomplete capture.');
      }
    }
    if(a.coverage.ipBrief&&b.coverage.ipBrief){
      for(const key of sorted(new Set([...a.ipBrief.keys(),...b.ipBrief.keys()]))){
        const x=a.ipBrief.get(key),y=b.ipBrief.get(key);
        if(!x||!y){f(x?'review':'info','Operational state',key,'Interface table row',x?'seen':'not seen',y?'seen':'not seen','Interface row presence changed in captured output.');continue;}
        const p=x.status+'/'+x.protocol,q=y.status+'/'+y.protocol;
        if(p!==q)f(p==='up/up'&&q!=='up/up'?'high':'review','Operational state',key,'Interface status',p,q,'Captured interface or protocol state changed.');
        if(x.address!==y.address)f('review','Operational state',key,'Observed IPv4 address',x.address,y.address,'IPv4 address in operational output changed.');
      }
    }
    if(a.coverage.trunks&&b.coverage.trunks){
      for(const key of sorted(new Set([...a.trunks.keys(),...b.trunks.keys()]))){
        const x=a.trunks.get(key),y=b.trunks.get(key);
        if(!x||!y){f(x?'high':'info','Operational state',key,'Trunk table row',x?'seen':'not seen',y?'seen':'not seen',x?'Previously listed trunk not seen in after capture.':'New trunk row observed.');continue;}
        if(x.status!==y.status)f(x.status==='trunking'?'high':'review','Operational state',key,'Trunk status',x.status,y.status,'Captured trunk status changed.');
        if(x.native!==y.native)f('high','Operational state',key,'Trunk native VLAN',x.native,y.native,'Operational native VLAN changed.');
        if(x.allowed!==null&&y.allowed!==null&&compact(x.allowed)!==compact(y.allowed))f('review','Operational state',key,'Observed allowed VLANs',compact(x.allowed),compact(y.allowed),'Allowed VLAN list in trunk show output changed.');
      }
    }
    if(a.coverage.neighbors&&b.coverage.neighbors){
      for(const key of sorted(new Set([...a.neighbors.keys(),...b.neighbors.keys()]))){
        const x=a.neighbors.get(key),y=b.neighbors.get(key);
        if(!x||!y){f(x&&x.state.startsWith('FULL')?'high':x?'review':'info','Operational state',key,'OSPF neighbor',x?.state??'not seen',y?.state??'not seen',x?'Previously listed neighbor not seen in after capture. Verify VRF/process scope and capture completeness.':'New neighbor observed.');continue;}
        if(x.state!==y.state)f(x.state.startsWith('FULL')&&!y.state.startsWith('FULL')?'high':'review','Operational state',key,'OSPF adjacency state',x.state,y.state,'Captured OSPF neighbor state changed. 2-WAY can be normal on multiaccess networks.');
      }
    }
  }
  async function sha256(text){
    if(!globalThis.crypto?.subtle)return null;
    const data=new TextEncoder().encode(str(text));const h=await globalThis.crypto.subtle.digest('SHA-256',data);
    return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');
  }
  function evidenceSummary(c,s){
    return {hostname:c.hostname,configurationRecognized:c.valid,interfaces:c.interfaces.size,vlans:c.vlans.size,vrfs:c.vrfs.size,ospfProcesses:c.ospf.size,staticRoutes:c.routes.size,
      operational:{ipBrief:{recognized:s.coverage.ipBrief,rows:s.ipBrief.size},trunks:{recognized:s.coverage.trunks,rows:s.trunks.size},neighbors:{recognized:s.coverage.neighbors,rows:s.neighbors.size}}};
  }
  function validateWorkspace(w){
    if(!w||typeof w!=='object'||!Array.isArray(w.devices)||w.devices.length<1||w.devices.length>MAX_DEVICES)throw Error('Provide between 1 and '+MAX_DEVICES+' devices.');
    const ids=new Set();
    for(const d of w.devices){
      if(!d||typeof d!=='object'||typeof d.id!=='string'||!d.id||ids.has(d.id)||d.id.length>100)throw Error('Each device needs a unique identifier.');
      ids.add(d.id);
      if(typeof d.name!=='string'||!d.name.trim()||d.name.length>150)throw Error('Each device needs a name (maximum 150 characters).');
      for(const k of ['beforeConfig','afterConfig','beforeState','afterState']){
        if(typeof d[k]!=='string'||new TextEncoder().encode(d[k]).length>MAX_TEXT)throw Error(d.name+': captures must be text and at most 2 MiB each.');
      }
    }
    // Keep browser memory bounded when handling multiple captures.
    if(w.devices.reduce((sum,d)=>sum+d.beforeConfig.length+d.afterConfig.length+d.beforeState.length+d.afterState.length,0)>20*1024*1024)throw Error('Combined workspace captures exceed 20 million characters.');
    return true;
  }
  async function analyze(workspace){
    validateWorkspace(workspace);
    const findings=[],devices=[],parsed=[];
    let seq=0,suppressed=0;const add=(f)=>{if(findings.length>=10000){suppressed++;return;}findings.push({...f,id:'F-'+String(++seq).padStart(4,'0')});};
    for(const d of workspace.devices){
      const bc=parseConfig(d.beforeConfig),ac=parseConfig(d.afterConfig),bs=parseState(d.beforeState),as=parseState(d.afterState);
      const start=findings.length;
      compareDevice(d,bc,ac,bs,as,add);
      if(bc.valid&&ac.valid&&d.beforeConfig!==d.afterConfig&&!findings.slice(start).some(f=>f.severity!=='coverage'&&f.category!=='Operational state'))add({device:d.name,deviceId:d.id,severity:'coverage',category:'Evidence',subject:d.name,field:'Unexplained raw configuration difference',before:'raw text differs',after:'raw text differs',summary:'Raw configuration changed but no supported configuration field differences were found. Review full configurations separately.'});
      const hashes={};
      for(const k of ['beforeConfig','afterConfig','beforeState','afterState'])hashes[k]=d[k].trim()?await sha256(d[k]):null;
      devices.push({id:d.id,name:d.name,before:evidenceSummary(bc,bs),after:evidenceSummary(ac,as),hashes,observedNeighbors:{before:[...bs.neighbors].map(([key,v])=>({key,...v})),after:[...as.neighbors].map(([key,v])=>({key,...v}))}});
      parsed.push({d,bc,ac});
    }
    const dup=(side)=>{
      const ids=new Map();
      for(const {d,bc,ac} of parsed){
        const c=side==='after'?ac:bc;
        for(const p of c.ospf.values()){
          if(!p.routerId)continue;
          const key=p.vrf+' / '+p.routerId;
          if(!ids.has(key))ids.set(key,new Map());
          ids.get(key).set(d.id,d.name);
        }
      }
      return ids;
    };
    const before=dup('before'),after=dup('after');
    for(const [key,names] of after)if(names.size>1){
      const previous=before.get(key)||new Map();
      const changed=[...names.keys()].some(id=>!previous.has(id));
      add({device:'Cross-device',deviceId:'',severity:changed?'high':'review',category:'Routing',subject:key,field:'Duplicate OSPF router ID candidate',before:sorted(previous.values()).join(', ')||'(not observed)',after:sorted(names.values()).join(', '),summary:'Same explicit router ID and VRF label appears on multiple device captures. Confirm the OSPF routing domain; labels alone do not establish adjacency.'});
    }
    if(suppressed)findings.push({id:'F-LIMIT',device:'Cross-device',deviceId:'',severity:'coverage',category:'Evidence',subject:'Finding limit',field:'Observations omitted',before:'',after:String(suppressed),summary:'Report capped at 10,000 observations. Narrow capture scope and re-run to review omitted observations.'});
    findings.sort((a,b)=>SEVS[a.severity]-SEVS[b.severity]||a.device.localeCompare(b.device)||a.category.localeCompare(b.category)||a.subject.localeCompare(b.subject)||a.id.localeCompare(b.id));
    const counts={high:0,review:0,info:0,coverage:0};for(const f of findings)counts[f.severity]++;
    return {schema:'ot-cutover-guard/report/v1',version:VERSION,generatedAt:new Date().toISOString(),metadata:{project:str(workspace.metadata?.project),ticket:str(workspace.metadata?.ticket),engineer:str(workspace.metadata?.engineer),window:str(workspace.metadata?.window),expected:str(workspace.metadata?.expected)},devices,findings,counts,limitations:['Recognized Cisco IOS/IOS XE text only; no platform validation or full configuration equivalence.','Interface and routing fields are comparisons, not a simulated forwarding plane. ACL contents, protocol convergence, hidden defaults and running state beyond the supplied tables are not verified.','Missing or incomplete capture may conceal changes. Findings and severity are review prompts, not a release decision.','An omitted shutdown or VLAN command is not operational proof; trunk defaults are inferred for list comparisons only. Compare like-for-like captures from the same device, VRF/process scope and command set; verify production/application health independently.']};
  }
  return {VERSION,MAX_TEXT,MAX_DEVICES,ifaceName,vlanSet,compact,parseConfig,parseState,validateWorkspace,analyze};
});
