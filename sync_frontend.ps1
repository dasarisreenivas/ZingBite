# sync_frontend.ps1
# Script to compile and sync the React frontend to the Gateway service

$commonScript = Join-Path $PSScriptRoot "startup_common.ps1"
if (Test-Path $commonScript) {
    . $commonScript
    $mvn = Get-ZingBiteMaven
} else {
    $mvnCmd = Get-Command mvn.cmd -ErrorAction SilentlyContinue
    if (-not $mvnCmd) {
        $mvnCmd = Get-Command mvn -ErrorAction SilentlyContinue
    }
    if ($mvnCmd) {
        $mvn = $mvnCmd.Source
    } elseif (Test-Path (Join-Path $PSScriptRoot "zingbite-microservices\mvnw.cmd")) {
        $mvn = Join-Path $PSScriptRoot "zingbite-microservices\mvnw.cmd"
    } else {
        Write-Error "Maven (mvn) was not found on PATH."
        exit 1
    }
}

$frontendDir = Join-Path $PSScriptRoot "zingbite-react"
$microservicesDir = Join-Path $PSScriptRoot "zingbite-microservices"

Write-Host "1. Building React Frontend..." -ForegroundColor Cyan
Push-Location $frontendDir
try {
    cmd.exe /c "npm run build"
    if ($LASTEXITCODE -ne 0) {
        Write-Error "React build failed!"
        exit $LASTEXITCODE
    }
} finally {
    Pop-Location
}

Write-Host "2. Syncing assets into Gateway Service..." -ForegroundColor Cyan
Push-Location $microservicesDir
try {
    & $mvn -pl gateway-service compile
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Gateway sync failed!"
        exit $LASTEXITCODE
    }
} finally {
    Pop-Location
}

Write-Host "Frontend sync complete! Please restart the gateway-service." -ForegroundColor Green
