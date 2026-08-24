# start_all.ps1
# PowerShell script to start the local ZingBite stack with readiness gating.

param(
    [ValidateSet("1", "2", "3", "4")]
    [string]$Mode,

    [ValidateRange(15, 600)]
    [int]$ReadinessTimeoutSeconds = 300
)

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $repoRoot "startup_common.ps1")

$microservicesRoot = Join-Path $repoRoot "zingbite-microservices"
$frontendRoot = Join-Path $repoRoot "zingbite-react"
$mlServiceRoot = Join-Path $repoRoot "zingbite-ml-service"
$agentServiceRoot = Join-Path $repoRoot "zingbite-agent-service"
$envFile = Join-Path $repoRoot ".env"
$startupLogRoot = Join-Path $repoRoot ("logs\startup-" + (Get-Date -Format "yyyyMMdd-HHmmss"))

Import-ZingBiteEnv -EnvFile $envFile
New-Item -ItemType Directory -Force -Path $startupLogRoot | Out-Null

$mvn = $null
$serviceCatalog = @(New-ZingBiteServiceCatalog)
$gatewayService = New-ZingBiteGatewayDefinition
$routeServices = @($serviceCatalog | Where-Object { $_.RequiredForGateway })
$optionalServices = @($serviceCatalog | Where-Object { -not $_.RequiredForGateway })
$allJarServices = @($serviceCatalog) + @($gatewayService)

function Ensure-ZingBiteMaven {
    if (-not $script:mvn) {
        $script:mvn = Get-ZingBiteMaven
    }
    return $script:mvn
}

function Invoke-ZingBiteFrontendBuild {
    Write-Host "Building the frontend..." -ForegroundColor Yellow
    Push-Location $frontendRoot
    cmd.exe /c "npm run build"
    $exitCode = $LASTEXITCODE
    Pop-Location

    if ($exitCode -ne 0) {
        Write-Error "Frontend build failed!"
        exit $exitCode
    }
}

function Invoke-ZingBiteServiceBuild {
    Write-Host "Building all services (skipping tests)..." -ForegroundColor Yellow
    Push-Location $microservicesRoot
    $mavenPath = Ensure-ZingBiteMaven
    & $mavenPath clean package -DskipTests
    $exitCode = $LASTEXITCODE
    Pop-Location

    if ($exitCode -ne 0) {
        Write-Error "Service build failed! Cannot launch services."
        exit $exitCode
    }
}

function Assert-ZingBiteJarInventory {
    $missingJars = @(Get-ZingBiteMissingJars -Services $allJarServices -MicroservicesRoot $microservicesRoot)
    if ($missingJars.Count -gt 0) {
        Write-ZingBiteMissingJarReport -MissingJars $missingJars
        exit 1
    }
}

function Stop-ZingBiteExistingStack {
    try {
        Stop-ZingBiteServices -MicroservicesRoot $microservicesRoot -MlServiceRoot $mlServiceRoot -AgentServiceRoot $agentServiceRoot
    } catch {
        Write-Host $_.Exception.Message -ForegroundColor Red
        exit 1
    }
}

function Start-ZingBiteStack {
    param(
        [ValidateSet("Maven", "Jar")]
        [string]$LaunchMode
    )

    $launches = @{}
    $mlResult = Start-ZingBiteMlService -MlServiceRoot $mlServiceRoot -LogRoot $startupLogRoot -NoWait
    if ($mlResult) {
        $launches[$mlResult.Service.Name] = $mlResult.Launch
    }

    Write-Host "Launching route-backed downstream services before the gateway..." -ForegroundColor Green
    $mavenPath = $null
    if ($LaunchMode -eq "Maven") {
        $mavenPath = Ensure-ZingBiteMaven
    }
    foreach ($service in $routeServices) {
        if ($LaunchMode -eq "Maven") {
            $launches[$service.Name] = Start-ZingBiteMavenService -Service $service -MavenPath $mavenPath -MicroservicesRoot $microservicesRoot
        } else {
            $launches[$service.Name] = Start-ZingBiteJarService -Service $service -MicroservicesRoot $microservicesRoot
        }
    }

    Write-Host "Waiting up to $ReadinessTimeoutSeconds seconds for gateway route targets..." -ForegroundColor Yellow
    $routeReadiness = Wait-ZingBiteServicesReady -Services $routeServices -Launches $launches -TimeoutSeconds $ReadinessTimeoutSeconds
    if ($routeReadiness.Failures.Count -gt 0) {
        Write-ZingBiteReadinessFailureReport -Failures $routeReadiness.Failures
        return $false
    }

    Write-Host "Launching gateway-service after downstream readiness passes..." -ForegroundColor Green
    $gatewayLaunches = @{}
    if ($LaunchMode -eq "Maven") {
        $gatewayLaunches[$gatewayService.Name] = Start-ZingBiteMavenService -Service $gatewayService -MavenPath $mavenPath -MicroservicesRoot $microservicesRoot
    } else {
        $gatewayLaunches[$gatewayService.Name] = Start-ZingBiteJarService -Service $gatewayService -MicroservicesRoot $microservicesRoot
    }

    $gatewayReadiness = Wait-ZingBiteServicesReady -Services @($gatewayService) -Launches $gatewayLaunches -TimeoutSeconds $ReadinessTimeoutSeconds
    if ($gatewayReadiness.Failures.Count -gt 0) {
        Write-ZingBiteReadinessFailureReport -Failures $gatewayReadiness.Failures -Heading "Gateway was launched after downstream readiness, but its health endpoint did not become ready."
        return $false
    }

    try {
        $gatewayEndpoint = Resolve-ZingBiteServiceEndpoint -Service $gatewayService
        Write-Host "Gateway is ready at $($gatewayEndpoint.BaseUrl)/zingbite" -ForegroundColor Green
    } catch {
        Write-Host "Gateway is ready." -ForegroundColor Green
    }

    if ($optionalServices.Count -gt 0) {
        Write-Host "Launching optional services..." -ForegroundColor Green
        foreach ($service in $optionalServices) {
            if ($LaunchMode -eq "Maven") {
                $launches[$service.Name] = Start-ZingBiteMavenService -Service $service -MavenPath $mavenPath -MicroservicesRoot $microservicesRoot
            } else {
                $launches[$service.Name] = Start-ZingBiteJarService -Service $service -MicroservicesRoot $microservicesRoot
            }
        }
    }

    $optionalServicesToCheck = @($optionalServices)
    if ($mlResult) {
        $optionalServicesToCheck += $mlResult.Service
    }
    if ($optionalServicesToCheck.Count -gt 0) {
        $optionalReadiness = Wait-ZingBiteServicesReady -Services $optionalServicesToCheck -Launches $launches -TimeoutSeconds 45
        if ($optionalReadiness.Failures.Count -gt 0) {
            Write-ZingBiteReadinessFailureReport -Failures $optionalReadiness.Failures -Heading "Optional service warnings. The gateway is ready, but these services need attention." -Color Yellow
        }
    }

    Write-Host "Startup logs: $startupLogRoot" -ForegroundColor DarkGreen
    return $true
}

Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "      ZingBite Microservices Launcher        " -ForegroundColor Cyan
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "1. Start via Maven (Dev Mode - slower startup, no manual build required)"
Write-Host "2. Build & Start via JARs (Fast Mode - fast startup, builds all projects first)"
Write-Host "3. Start via JARs directly (Fastest - starts existing built JARs immediately)"
Write-Host "4. Build Frontend Only (Builds React frontend without stopping services)"
$choice = if ($Mode) { $Mode } else { Read-Host "Select option [1-4]" }

if ($choice -eq "4") {
    Invoke-ZingBiteFrontendBuild
    Write-Host "ZingBite frontend build completed successfully." -ForegroundColor Green
    exit 0
}

if (-not (Ensure-ZingBiteRedisReady)) {
    exit 1
}

if ($choice -eq "2") {
    Invoke-ZingBiteFrontendBuild
    Stop-ZingBiteExistingStack
    Invoke-ZingBiteServiceBuild
    Assert-ZingBiteJarInventory
    if (-not (Start-ZingBiteStack -LaunchMode "Jar")) {
        exit 1
    }
} elseif ($choice -eq "1") {
    Stop-ZingBiteExistingStack
    if (-not (Start-ZingBiteStack -LaunchMode "Maven")) {
        exit 1
    }
} elseif ($choice -eq "3") {
    Assert-ZingBiteJarInventory
    Stop-ZingBiteExistingStack
    if (-not (Start-ZingBiteStack -LaunchMode "Jar")) {
        exit 1
    }
} else {
    Write-Host "Invalid option. Exiting." -ForegroundColor Red
    exit 1
}

Write-Host "ZingBite startup completed." -ForegroundColor Green
