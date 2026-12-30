param([switch]$NoLaunch)
$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
if (-not (Get-Command go -ErrorAction SilentlyContinue)) {
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
        throw "Install Go 1.20+ from https://go.dev/dl/ and rerun this script."
    }
    winget install --id GoLang.Go --exact --accept-package-agreements --accept-source-agreements
    if ($LASTEXITCODE -ne 0) { throw "Go installation did not complete." }
    $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
}
$go = Get-Command go -ErrorAction SilentlyContinue
if (-not $go) { throw "Open a new PowerShell window and rerun install-windows.ps1." }
go version
go test ./...
if ($LASTEXITCODE -ne 0) { throw "Go tests failed." }
$node = Get-Command node -ErrorAction SilentlyContinue
if ($node) {
    & node -e 'process.exit(+process.versions.node.split(".")[0]>=20?0:1)'
    if ($LASTEXITCODE -eq 0) {
        & node --test tests/engine.test.js tests/ui-smoke.test.js
        if ($LASTEXITCODE -ne 0) { throw "Engine tests failed." }
    }
}
if ($NoLaunch) { & .\run.ps1 -BuildOnly } else { & .\run.ps1 }
exit $LASTEXITCODE
