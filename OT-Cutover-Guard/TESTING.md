# v0.1.0 validation

## Completed during creation

- 16 deterministic engine tests passed using Node.js 24.
- 1 simulated-DOM interface smoke test passed: demo load and analysis, severity filtering, disposition and notes, manual checklist, JSON/CSV generation, workspace export/import, matching review restoration, and analysis invalidation after edits.
- All browser JavaScript files passed Node syntax checks.
- Debian shell scripts passed Bash syntax checks.
- Demo output: 2 devices, 4 high, 4 review, 0 info, 2 coverage.
- Source and examples packaged in ZIP.

## Not verified in the creation environment

The Go compiler was unavailable (the installed command named `go` was not the Go language compiler). Native Go compilation, Go HTTP handler tests, execution of the Windows scripts and real rendered browser/print interaction were therefore not run. The interface test uses a simulated DOM, not a graphical browser. Install scripts run the Go tests before launching; if Node.js 20+ is installed they also run the 17 JavaScript tests.

## Local acceptance test

1. Extract ZIP and run `./install-debian.sh` (or the Windows installer).
2. Confirm the local browser opens at http://127.0.0.1:8769/.
3. Select Load example, then Analyze snapshots. Verify the two-device counts above and observed OSPF adjacency nodes.
4. Filter high observations and record a disposition and note. Mark a checklist item and enter operations notes.
5. Export evidence JSON and findings CSV. Review values, SHA-256 fingerprints and notes. Print to PDF, if desired.
6. Save a workspace, reopen it and re-analyze. Confirm matching dispositions return.
7. Change an input field and confirm previous comparison results are invalidated.
8. Try a sanitized, complete configuration capture from the lab. Compare outputs obtained with identical device/VRF scope. Review coverage and unsupported commands manually.
9. Press Ctrl+C to stop the server.

Never use initial evaluation results as authority to change a production industrial network.
