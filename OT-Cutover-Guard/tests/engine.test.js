'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const E=require('../web/engine.js');
function dev(id,name,beforeConfig,afterConfig,beforeState='',afterState=''){return {id,name,beforeConfig,afterConfig,beforeState,afterState};}
function result(...devices){return E.analyze({metadata:{project:'Test'},devices});}
const cfg=(child)=>'hostname LAB\n!\ninterface GigabitEthernet1/0/1\n '+child+'\n!\nend';
const iosbrief=(state)=>'Interface IP-Address OK? Method Status Protocol\nGi1/0/1 unassigned YES unset '+state+'\n';
const ospf=(rows)=>'Neighbor ID Pri State Dead Time Address Interface\n'+rows+'\n';
test('canonical interface aliases',()=>{
 for(const [full,short] of [['GigabitEthernet1/0/1','Gi1/0/1'],['TenGigabitEthernet1/1/1','Te1/1/1'],['Port-channel10','Po10'],['Vlan3207','Vl3207'],['Loopback0','Lo0']])assert.equal(E.ifaceName(full),short);
});
test('VLAN ranges, deduplication, invalid and full sets',()=>{
 assert.equal(E.compact(E.vlanSet('10,12-14,13,15')),'10,12-15');
 assert.equal(E.compact(E.vlanSet('none')),'none');
 assert.equal(E.compact(E.vlanSet('all')),'all');
 assert.equal(E.vlanSet('4095'),null);assert.equal(E.vlanSet('5-3'),null);
});
test('allowed vlan incremental add, remove, except and reset',()=>{
 let c=E.parseConfig(cfg('switchport trunk allowed vlan 10,20\n switchport trunk allowed vlan add 30-31\n switchport trunk allowed vlan remove 20'));
 assert.equal(E.compact(c.interfaces.get('Gi1/0/1').allowed),'10,30-31');
 c=E.parseConfig(cfg('switchport trunk allowed vlan except 1-10'));
 assert.equal(E.compact(c.interfaces.get('Gi1/0/1').allowed),'11-4094');
 c=E.parseConfig(cfg('switchport trunk allowed vlan 10\n no switchport trunk allowed vlan'));
 assert.equal(E.compact(c.interfaces.get('Gi1/0/1').allowed),'all');
});
test('banner content and interface range are not parsed as real devices',()=>{
 const c=E.parseConfig('hostname TEST\nbanner motd ^C\ninterface GigabitEthernet9/9/9\nshutdown\n^C\ninterface range Gi1/0/1 - 4\n shutdown\n!\ninterface Vlan5\n ip address 192.0.2.1 255.255.255.0\n!');
 assert.equal(c.interfaces.size,1);assert(c.interfaces.has('Vl5'));assert(c.warnings.some(x=>x.includes('ranges')));
});
test('trunk VLAN removal classified high and exact removed range',async()=>{
 const r=await result(dev('d','D',cfg('switchport trunk allowed vlan 10-13'),cfg('switchport trunk allowed vlan 10,13')));
 const f=r.findings.find(f=>f.field==='Allowed VLANs');assert.equal(f.severity,'high');assert.match(f.summary,/Removed: 11-12/);
});
test('trunk default list inference and explicit expansion',async()=>{
 const r=await result(dev('d','D',cfg('switchport mode trunk'),cfg('switchport trunk allowed vlan 100')));
 const f=r.findings.find(f=>f.field==='Allowed VLANs');assert.equal(f.before,'all');assert.equal(f.after,'100');
});
test('shutdown and configured IPv4 change',async()=>{
 const r=await result(dev('d','D',cfg('ip address 192.0.2.1 255.255.255.0'),cfg('shutdown\n ip address 192.0.2.2 255.255.255.0')));
 assert(r.findings.some(f=>f.field==='Configured shutdown'&&f.severity==='high'));
 assert(r.findings.some(f=>f.field==='IPv4 addresses'&&f.severity==='high'));
});
test('operational interface up/down classification',async()=>{
 const r=await result(dev('d','D',cfg('no shutdown'),cfg('no shutdown'),iosbrief('up up'),iosbrief('administratively down down')));
 assert(r.findings.some(f=>f.field==='Interface status'&&f.severity==='high'&&f.after==='administratively down/down'));
});
test('missing operational header never produces false neighbor loss',async()=>{
 const r=await result(dev('d','D',cfg('no shutdown'),cfg('no shutdown'),ospf('192.0.2.1 1 FULL/DR 00:00:08 192.0.2.2 Gi1/0/1'),''));
 assert(!r.findings.some(f=>f.field==='OSPF neighbor'));assert(r.findings.some(f=>f.field==='show ip ospf neighbor'&&f.severity==='coverage'));
});
test('recognized empty neighbor table yields coverage and not-seen observation',async()=>{
 const r=await result(dev('d','D',cfg('no shutdown'),cfg('no shutdown'),ospf('192.0.2.1 1 FULL/DR 00:00:08 192.0.2.2 Gi1/0/1'),ospf('')));
 assert(r.findings.some(f=>f.field==='OSPF neighbor'&&f.severity==='high'));assert(r.findings.some(f=>f.field.includes('neighbor rows')&&f.severity==='coverage'));
});
test('VRF, OSPF router ID, ACL references and static routes',async()=>{
 const a=cfg('vrf forwarding proc\n ip access-group ACL-A in')+'\nrouter ospf 1 vrf proc\n router-id 192.0.2.1\n!\nip route vrf proc 203.0.113.0 255.255.255.0 192.0.2.2';
 const b=cfg('vrf forwarding busn\n ip access-group ACL-B in')+'\nrouter ospf 1 vrf proc\n router-id 192.0.2.9\n!';
 const r=await result(dev('d','D',a,b));for(const field of ['VRF','Inbound ACL reference','Router ID','Route statement'])assert(r.findings.some(f=>f.field===field));
});
test('unsupported raw config difference is surfaced, not leaked',async()=>{
 const r=await result(dev('d','D',cfg('no shutdown')+'\nusername user secret abc123secret',cfg('no shutdown')+'\nusername user secret othersecret'));
 assert(r.findings.some(f=>f.field==='Unexplained raw configuration difference'));assert(!JSON.stringify(r).includes('abc123secret'));assert(!JSON.stringify(r).includes('othersecret'));
});
test('invalid config skips comparison rather than inventing removals',async()=>{
 const r=await result(dev('d','D',cfg('no shutdown'),'no capture'));
 assert(r.findings.some(f=>f.field==='Configuration comparison'));assert(!r.findings.some(f=>f.field==='Config block'));
});
test('duplicate router IDs scoped by explicit VRF label and cross-device',async()=>{
 const a='hostname A\nrouter ospf 1 vrf proc\n router-id 192.0.2.1\n!';
 const b='hostname B\nrouter ospf 6 vrf proc\n router-id 192.0.2.1\n!';
 const b0=b.replace('192.0.2.1','192.0.2.2');
 let r=await result(dev('a','A',a,a),dev('b','B',b0,b));assert(r.findings.some(f=>f.field==='Duplicate OSPF router ID candidate'&&f.severity==='high'));
 r=await result(dev('a','A',a,a),dev('b','B',b0,b.replace('vrf proc','vrf busn')));assert(!r.findings.some(f=>f.field==='Duplicate OSPF router ID candidate'));
});
test('workspace validation rejects duplicates and oversized UTF-8 input',()=>{
 const d=dev('a','A','','');assert.throws(()=>E.validateWorkspace({devices:[d,d]}),/unique/);
 assert.throws(()=>E.validateWorkspace({devices:[{...d,beforeConfig:'π'.repeat(1100000)}]}),/2 MiB/);
});
test('demo findings and SHA-256 evidence',async()=>{
 const file=fs.readFileSync(path.join(__dirname,'../web/demo.js'),'utf8');
 const demo=vm.runInNewContext(file+'\nDEMO_WORKSPACE');
 const r=await E.analyze(demo);assert.deepEqual(r.counts,{high:4,review:4,info:0,coverage:2});
 assert.match(r.devices[0].hashes.beforeConfig,/^[a-f0-9]{64}$/);
 assert(!JSON.stringify(r).includes('hostname OT-DIST-A\n!'));
});
