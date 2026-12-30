# OT Security Engineering

An open-source collection of Operational Technology (OT) security engineering resources, industrial network reference architectures, and infrastructure hardening baselines.

Designed for industrial control systems, manufacturing environments, and critical infrastructure.


### [OT Network Architecture](./OT-Network-Architecture)
Industrial network reference architectures

![OT Network Architecture](./purdue-architecture.png)

- Purdue Model segmentation# ot-security-engineering
- Industrial DMZ design
- VLAN and VRF separation
- ISA/IEC 62443 zones and conduits
- Secure remote access
- Industrial network troubleshooting

### [OT Server Hardening Baseline](./OT-Server-Hardening-Baseline)
Windows Server security baselines designed for OT environments.

![OT Server Hardening](./ot-server-hardening.png)

- Group Policy hardening
- PowerShell security configurations
- Administrative tiering
- Advanced auditing and logging
- Authentication and RDP security

### [Cisco IOS Secure Baseline Hardening](./Cisco-IOS-Secure-Baseline-Hardening)

Cisco network infrastructure hardening for enterprise and industrial environments.

![Cisco IOS Security Hardening](./cisco-ios-hardening.png)

- Management plane security
- AAA and TACACS+
- Layer 2 and Layer 3 security
- SNMPv3 and centralized logging
- VRF segmentation
- Dedicated OT configuration baselines

### [OT Cutover Guard](./OT-Cutover-Guard)

An offline-first, read-only tool for reviewing industrial network cutovers and documenting evidence for change control.

![OT Cutover Guard screenshot 1](./OT-Cutover-Guard/1.png)

![OT Cutover Guard screenshot 2](./OT-Cutover-Guard/2.png)

![OT Cutover Guard screenshot 3](./OT-Cutover-Guard/3.png)

![OT Cutover Guard screenshot 4](./OT-Cutover-Guard/4.png)

![OT Cutover Guard screenshot 5](./OT-Cutover-Guard/5.png)

- Compare pre- and post-cutover Cisco IOS / IOS XE configurations and operational snapshots
- Review VLAN, VRF, OSPF, trunk, interface and routing changes
- Identify potential issues and evidence coverage gaps
- Document cutover checklists, rollback considerations and human go/hold/rollback decisions
- Export JSON and CSV evidence or print reports to PDF
- Runs locally on Windows and Linux without device access or remote services

## Purdue Model Overview

```mermaid
flowchart TD
    L5["Level 5 - External Networks"]
    L4["Level 4 - Enterprise IT"]
    DMZ["Level 3.5 - Industrial DMZ"]
    L3["Level 3 - Site Operations"]
    L2["Level 2 - Supervisory Control"]
    L1["Level 1 - Basic Control"]
    L0["Level 0 - Physical Process"]

    L5 --- L4
    L4 ---|Controlled Boundary| DMZ
    DMZ ---|Controlled Boundary| L3
    L3 --- L2
    L2 --- L1
    L1 --- L0
```

## Reference Frameworks

- ISA/IEC 62443
- NIST SP 800-82
- Purdue Enterprise Reference Architecture
- Cisco Converged Plantwide Ethernet (CPwE)
- CIS Security Benchmarks

## Engineering Principles

- Defense in depth
- Least privilege
- Network segmentation
- Operational reliability
- Availability and safety
- Secure configuration management

## Audience

- OT cybersecurity engineers
- Industrial network engineers
- Systems administrators
- Process control engineers
- Critical infrastructure security professionals

## Deployment Considerations

These resources are reference configurations and engineering
guidance. Validate compatibility, operational requirements,
and rollback procedures before implementing changes in
production industrial environments.

## License

MIT License. See individual project license files.
