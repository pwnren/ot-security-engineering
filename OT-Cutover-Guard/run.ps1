param(
    [switch]$NoBrowser,
    [switch]$BuildOnly,
    [ValidateRange(1024,65535)][int]$Port = 8769
)
$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
$go = Get-Command go -ErrorAction SilentlyContinue
if (-not $go) {
    $candidate = Join-Path $env:ProgramFiles "Go\bin\go.exe"
    if (Test-Path -LiteralPath $candidate) { $go = Get-Item -LiteralPath $candidate }
}
if (-not $go) { throw "Go compiler not found. Run install-windows.ps1 or install Go 1.20+." }
$goPath = if ($go.Source) { $go.Source } else { $go.FullName }
& $goPath version
if ($LASTEXITCODE -ne 0) { throw "Invalid Go compiler." }
New-Item -Path bin -ItemType Directory -Force | Out-Null
& $goPath build -trimpath -o bin\ot-cutover-guard.exe .
if ($LASTEXITCODE -ne 0) { throw "Go build failed." }
if ($BuildOnly) { Write-Host "Build complete: bin\ot-cutover-guard.exe"; exit 0 }
$serverArgs = @("-port", "$Port")
if ($NoBrowser) { $serverArgs += "-no-browser" }
& .\bin\ot-cutover-guard.exe @serverArgs
exit $LASTEXITCODE
