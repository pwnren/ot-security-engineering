# OT Cutover Guard

Local, read-only comparison and evidence management for industrial network cutovers. A Go loopback web server embeds a dependency-free browser interface and deterministic JavaScript analysis engine. Raw captures are processed entirely in browser memory. No SSH, scanning, telemetry, API keys, accounts, or configuration deployment.

## Quick start

### Debian / Ubuntu

Install Go 1.20 or newer (the Debian package is **golang-go**, not "go").

```bash
chmod +x install-debian.sh run.sh
./install-debian.sh
```

The installer tests and builds the application, then opens the browser at **http://127.0.0.1:8769**. For later launches:

```bash
./run.sh
```

Use `./install-debian.sh --no-launch` for installation only, or `./run.sh -port 8770 -no-browser` to use a different local port without launching a browser. Press Ctrl+C in the terminal to stop.

### Windows

In PowerShell, from the extracted application directory:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\install-windows.ps1
```

If the scripts were downloaded and Windows blocks them, inspect their contents first; use `Unblock-File` on the specific trusted scripts. The installer uses winget to install Go if needed. Alternatively, install Go 1.20+ manually from go.dev. For subsequent launches:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\run.ps1
```

Use `-NoLaunch` with the installer or `-BuildOnly` or `-NoBrowser` with the launcher as needed. These scripts do not modify the machine-wide execution policy.

### Manual build

```bash
go test ./...
go build -trimpath -o ot-cutover-guard .
./ot-cutover-guard
```

No third-party Go modules. A modern browser with Web Crypto is recommended. The Go binary contains the web assets. For quick interface evaluation without compiling, open `web/index.html` in a browser; SHA-256 fingerprinting and downloads are most reliable on the loopback HTTP server. Node.js 20+ is optional for engine tests, not required at runtime.

## Workflow

1. Open a workspace and enter the change ticket, equipment/site, maintenance window, engineer and planned changes.
2. Add one device per equipment name. Paste or load **full** before and after running configurations. Add equivalent saved operational command output in the two optional state fields.
3. Select **Analyze snapshots**. Review high, review, info and coverage observations, plus a visual view of observed OSPF neighbor IDs and adjacency-state changes. Filter by device, category text, severity or disposition. Record expected changes, mitigations or approved risk with reviewer notes. Severity is a review priority, not a vulnerability score or assertion of failure.
4. Complete the manual cutover checklist and record operations validation, outstanding risks and the human go/hold/rollback decision.
5. Export the evidence report to JSON, findings to CSV, or print/save the report as PDF through the browser. Reports omit raw captures but can contain internal IPs, interface names, VRFs, metadata and comments.
6. Save workspace JSON to retain raw snapshots, manual checklist and review records. Open the JSON later and re-analyze; matching review records are restored. Edits invalidate comparison results and associated review records. Re-analyzing unchanged results retains matching dispositions.

## Supported evidence

Cisco IOS / IOS XE style running configurations:

| Domain | Compared fields |
|---|---|
| Identity | Hostname mismatch |
| Interface | Presence, explicit shutdown, IPv4 addresses, description change indicator |
| Switching | Switchport mode, access/native VLAN, allowed VLAN ranges (add/remove/except), spanning-tree PortFast and BPDU Guard |
| Segmentation | VRF definitions and interface assignment, ACL reference names (not ACL contents) |
| Routing | OSPF process/VRF, explicit router ID, network/passive-interface statements, interface area and hello/dead timers, process timers, static route statements |
| Redundancy | EtherChannel group and mode membership |
| Services | Configured IP helper-address statements |
| Multi-device | Same explicit OSPF router ID with the same VRF label across devices, flagged as a candidate requiring domain verification |

Supported operational table headers:

- `show ip interface brief`
- `show interfaces trunk` (main status/native VLAN table; single-line allowed VLAN rows where recognised)
- `show ip ospf neighbor` (common IOS/IOS XE table, including a VRF label when a recognizable command echo is present)

For operational comparison, supply full, like-for-like outputs from the **same device, same VRF/process scope and same command set**. Empty or missing table headers/rows are surfaced as evidence coverage gaps. A previously seen row that is missing from a recognized after table is an observation, not proof that the network is down. 2-WAY OSPF neighbors can be normal depending on network type and DR/BDR roles.

## Sample scenario

Use **Load example** from the application toolbar or open `examples/demo-workspace.json`.

The two fictional training devices illustrate an approved VLAN addition and unintended OSPF router ID/timer changes. The after snapshot also shows an adjacency state change and missing neighbor row. One device intentionally has no trunk evidence. Expected initial result: **4 high, 4 review, 0 info, 2 coverage**.

Individual example captures are included in `examples/`. All addresses and hostnames are synthetic.

## Operational limitations

- This is a first-release evidence review tool. It is **not** a network emulator, proof of policy correctness, forwarding simulator, change authorization platform or automated rollback tool.
- Compare complete configurations; partial snapshots, configuration snippets, CLI pagination, interface ranges, syntax variants, multiple context formats and unsupported platforms can produce misleading results. Unrecognized commands are not a complete diff. Config changes in unsupported fields may be missed even when supported differences are identified.
- An omitted shutdown statement does not prove interface readiness. Trunk list comparison infers IOS-style `all` when the list isn't explicitly configured, only for the range comparison. Peer compatibility, operational STP, forwarding, EtherChannel state, routing reachability, ACL contents, NTP/PTP, application health and safety dependencies are outside this release.
- Duplicate router-ID candidates based on the same VRF label are **not necessarily conflicts**; validate actual routing-domain overlap.
- Do not execute configuration changes based solely on findings. Follow approved change control, vendor/application compatibility checks, rollback plans and operations signoff.
- Capture evidence through approved processes; the program issues no device commands. The examples' commands are manual collection suggestions.
- Maximum 25 devices, each capture at most 2 MiB, and combined capture text at most 20 million characters. Large comparisons cap findings at 10,000 with a coverage warning; filter findings for review. Up to 300 matching observations display at a time; the report exports the bounded result set.

## Privacy and evidence

The Go server binds exclusively to 127.0.0.1, rejects nonlocal Host headers, serves only embedded static assets and does not accept raw capture POST requests. Browser-side analysis uses no remote services or external requests. No automatic localStorage persistence; save explicitly before closing. Captures are sensitive: do not share exported raw workspaces or unredacted reports. SHA-256 digests refer to exact loaded/pasted text, not cryptographic attestations of origin.

The export does not automatically classify or redact manually entered notes, and recognized network identifiers can appear in reports. CSV fields susceptible to formula interpretation are prefixed with a single quote.

## Development and tests

```bash
go test ./...
go build -trimpath .
node --test tests/engine.test.js tests/ui-smoke.test.js
```

The engine tests cover VLAN set calculations, interface normalization, supported configuration and state comparisons, evidence gaps, duplicate router IDs, privacy of raw capture text, workspace limits, and deterministic demo counts. The dependency-free UI smoke test exercises events and exports in a lightweight DOM harness, not a rendered browser. Go tests cover local static serving and HTTP restrictions. See TESTING.md for the tested and untested release areas.

## License

MIT. See LICENSE.
