param(
    [string]$Python,
    [ValidateRange(1,65535)][int]$Port = 8000,
    [switch]$Rebuild,
    [switch]$SetupOnly
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$venvPython = Join-Path $PSScriptRoot '.venv313\Scripts\python.exe'
$ready = Join-Path $PSScriptRoot '.venv313\hisaab-installed'
if (-not (Test-Path -LiteralPath $venvPython)) {
    if ($Python) {
        & $Python -m venv .venv313
    } elseif ((Get-Command py.exe -ErrorAction SilentlyContinue) -and
              (py.exe -0p 2>&1 | Select-String '3\.13')) {
        py.exe -3.13 -m venv .venv313
    } elseif (Test-Path "$env:USERPROFILE\anaconda3\python.exe") {
        & "$env:USERPROFILE\anaconda3\python.exe" -m venv .venv313
    } else {
        python.exe -m venv .venv313
    }
    if ($LASTEXITCODE) { throw 'Install Python 3.13 or supply -Python with its executable path.' }
}
if ($Rebuild -or -not (Test-Path -LiteralPath $ready)) {
    & $venvPython -m pip install -r backend/requirements-lock.txt
    if ($LASTEXITCODE) { throw 'Python installation failed.' }
    Set-Content -LiteralPath $ready -Value 'installed'
}
if ($Rebuild -or -not (Test-Path 'frontend\dist\index.html')) {
    npm.cmd --prefix frontend ci --include=dev --no-audit --no-fund
    if ($LASTEXITCODE) { throw 'npm ci failed. Check Node.js and your connection.' }
    npm.cmd --prefix frontend run build
    if ($LASTEXITCODE) { throw 'Frontend build failed.' }
}
if ($SetupOnly) { exit 0 }
$env:APP_ENV = 'development'
Write-Host "Once startup completes, open http://127.0.0.1:$Port"
& $venvPython -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port $Port
exit $LASTEXITCODE
