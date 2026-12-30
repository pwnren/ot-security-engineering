const DEMO_WORKSPACE = {
 metadata:{project:'Training mill – distribution refresh',ticket:'CHG-DEMO-001',engineer:'Lab engineer',window:'Lab only – no production equipment',expected:'Allow VLAN 3210 on the approved distribution trunk. Preserve VRF membership, existing OSPF adjacencies, uplinks and existing VLANs. This synthetic example intentionally contains unexpected changes.'},
 devices:[
 {id:'demo-dist-a',name:'OT-DIST-A',
 beforeConfig:`hostname OT-DIST-A
!
vrf definition vrf-proc
!
vlan 3207
 name ENV-SYSTEMS
!
vlan 3210
 name TRAINING
!
interface GigabitEthernet1/0/1
 description Process access uplink
 switchport mode trunk
 switchport trunk native vlan 999
 switchport trunk allowed vlan 3207,3210
 channel-group 10 mode active
!
interface Port-channel10
 description Access distribution trunk
 switchport mode trunk
 switchport trunk native vlan 999
 switchport trunk allowed vlan 3207
!
interface Vlan3207
 vrf forwarding vrf-proc
 ip address 192.0.2.1 255.255.255.0
 ip ospf 100 area 0
 ip ospf hello-interval 3
 ip ospf dead-interval 9
!
interface TenGigabitEthernet1/1/1
 no switchport
 vrf forwarding vrf-proc
 ip address 198.51.100.0 255.255.255.254
 ip ospf 100 area 0
 ip ospf hello-interval 3
 ip ospf dead-interval 9
!
router ospf 100 vrf vrf-proc
 router-id 203.0.113.11
 passive-interface default
 no passive-interface TenGigabitEthernet1/1/1
!
ip route vrf vrf-proc 203.0.113.0 255.255.255.0 198.51.100.1
end`,
 afterConfig:`hostname OT-DIST-A
!
vrf definition vrf-proc
!
vlan 3207
 name ENV-SYSTEMS
!
vlan 3210
 name TRAINING
!
interface GigabitEthernet1/0/1
 description Process access uplink
 switchport mode trunk
 switchport trunk native vlan 999
 switchport trunk allowed vlan 3207,3210
 channel-group 10 mode active
!
interface Port-channel10
 description Access distribution trunk
 switchport mode trunk
 switchport trunk native vlan 999
 switchport trunk allowed vlan 3207,3210
!
interface Vlan3207
 vrf forwarding vrf-proc
 ip address 192.0.2.1 255.255.255.0
 ip ospf 100 area 0
 ip ospf hello-interval 3
 ip ospf dead-interval 9
!
interface TenGigabitEthernet1/1/1
 no switchport
 vrf forwarding vrf-proc
 ip address 198.51.100.0 255.255.255.254
 ip ospf 100 area 0
 ip ospf hello-interval 10
 ip ospf dead-interval 40
!
router ospf 100 vrf vrf-proc
 router-id 203.0.113.12
 passive-interface default
 no passive-interface TenGigabitEthernet1/1/1
!
ip route vrf vrf-proc 203.0.113.0 255.255.255.0 198.51.100.1
end`,
 beforeState:`OT-DIST-A#show ip interface brief
Interface              IP-Address     OK? Method Status                Protocol
GigabitEthernet1/0/1   unassigned     YES unset  up                    up
Port-channel10         unassigned     YES unset  up                    up
Vlan3207               192.0.2.1      YES manual up                    up
TenGigabitEthernet1/1/1 198.51.100.0   YES manual up                    up
OT-DIST-A#show interfaces trunk
Port        Mode        Encapsulation Status        Native vlan
Po10        on          802.1q        trunking      999
Port        Vlans allowed on trunk
Po10        3207
OT-DIST-A#show ip ospf neighbor
Neighbor ID     Pri   State           Dead Time   Address         Interface
203.0.113.12    1     FULL/DR         00:00:08    198.51.100.1    TenGigabitEthernet1/1/1`,
 afterState:`OT-DIST-A#show ip interface brief
Interface              IP-Address     OK? Method Status                Protocol
GigabitEthernet1/0/1   unassigned     YES unset  up                    up
Port-channel10         unassigned     YES unset  up                    up
Vlan3207               192.0.2.1      YES manual up                    up
TenGigabitEthernet1/1/1 198.51.100.0   YES manual up                    up
OT-DIST-A#show interfaces trunk
Port        Mode        Encapsulation Status        Native vlan
Po10        on          802.1q        trunking      999
Port        Vlans allowed on trunk
Po10        3207,3210
OT-DIST-A#show ip ospf neighbor
Neighbor ID     Pri   State           Dead Time   Address         Interface
203.0.113.12    1     INIT/DROTHER    00:00:39    198.51.100.1    TenGigabitEthernet1/1/1`},
 {id:'demo-dist-b',name:'OT-DIST-B',
 beforeConfig:`hostname OT-DIST-B
!
vrf definition vrf-proc
!
interface TenGigabitEthernet1/1/1
 no switchport
 vrf forwarding vrf-proc
 ip address 198.51.100.1 255.255.255.254
 ip ospf 100 area 0
 ip ospf hello-interval 3
 ip ospf dead-interval 9
!
router ospf 100 vrf vrf-proc
 router-id 203.0.113.12
end`,
 afterConfig:`hostname OT-DIST-B
!
vrf definition vrf-proc
!
interface TenGigabitEthernet1/1/1
 no switchport
 vrf forwarding vrf-proc
 ip address 198.51.100.1 255.255.255.254
 ip ospf 100 area 0
 ip ospf hello-interval 3
 ip ospf dead-interval 9
!
router ospf 100 vrf vrf-proc
 router-id 203.0.113.12
end`,
 beforeState:`OT-DIST-B#show ip interface brief
Interface              IP-Address     OK? Method Status                Protocol
Te1/1/1                198.51.100.1   YES manual up                    up
OT-DIST-B#show ip ospf neighbor
Neighbor ID     Pri   State           Dead Time   Address         Interface
203.0.113.11    1     FULL/DR         00:00:08    198.51.100.0    Te1/1/1`,
 afterState:`OT-DIST-B#show ip interface brief
Interface              IP-Address     OK? Method Status                Protocol
Te1/1/1                198.51.100.1   YES manual up                    up
OT-DIST-B#show ip ospf neighbor
Neighbor ID     Pri   State           Dead Time   Address         Interface`}
 ]
};
