param(
    [ValidateRange(15, 600)]
    [int]$ReadinessTimeoutSeconds = 120
)

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $repoRoot "startup_common.ps1")

$envFile = Join-Path $repoRoot ".env"
$microservicesRoot = Join-Path $repoRoot "zingbite-microservices"
$mlServiceRoot = Join-Path $repoRoot "zingbite-ml-service"
$agentServiceRoot = Join-Path $repoRoot "zingbite-agent-service"
$startupLogRoot = Join-Path $repoRoot ("logs\headless-startup-" + (Get-Date -Format "yyyyMMdd-HHmmss"))

Import-ZingBiteEnv -EnvFile $envFile
New-Item -ItemType Directory -Force -Path $startupLogRoot | Out-Null
if (-not (Ensure-ZingBiteRedisReady)) {
    exit 1
}

$serviceCatalog = @(New-ZingBiteServiceCatalog)
$gatewayService = New-ZingBiteGatewayDefinition
$routeServices = @($serviceCatalog | Where-Object { $_.RequiredForGateway })
$optionalServices = @($serviceCatalog | Where-Object { -not $_.RequiredForGateway })
$allJarServices = @($serviceCatalog) + @($gatewayService)

$missingJars = @(Get-ZingBiteMissingJars -Services $allJarServices -MicroservicesRoot $microservicesRoot)
if ($missingJars.Count -gt 0) {
    Write-ZingBiteMissingJarReport -MissingJars $missingJars
    exit 1
}

try {
    Stop-ZingBiteServices -MicroservicesRoot $microservicesRoot -MlServiceRoot $mlServiceRoot -AgentServiceRoot $agentServiceRoot
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
$launches = @{}
$mlResult = Start-ZingBiteMlService -MlServiceRoot $mlServiceRoot -LogRoot $startupLogRoot -NoWait
if ($mlResult) {
    $launches[$mlResult.Service.Name] = $mlResult.Launch
}
Write-Host "Starting route-backed downstream services before the gateway..."
foreach ($service in $routeServices) {
    $launches[$service.Name] = Start-ZingBiteJarService -Service $service -MicroservicesRoot $microservicesRoot -LogRoot $startupLogRoot -Headless
}

Write-Host "Waiting up to $ReadinessTimeoutSeconds seconds for gateway route targets..."
$routeReadiness = Wait-ZingBiteServicesReady -Services $routeServices -Launches $launches -TimeoutSeconds $ReadinessTimeoutSeconds
if ($routeReadiness.Failures.Count -gt 0) {
    Write-ZingBiteReadinessFailureReport -Failures $routeReadiness.Failures
    exit 1
}

Write-Host "Starting gateway-service after downstream readiness passes..."
$gatewayLaunches = @{}
$gatewayLaunches[$gatewayService.Name] = Start-ZingBiteJarService -Service $gatewayService -MicroservicesRoot $microservicesRoot -LogRoot $startupLogRoot -Headless

$gatewayReadiness = Wait-ZingBiteServicesReady -Services @($gatewayService) -Launches $gatewayLaunches -TimeoutSeconds $ReadinessTimeoutSeconds
if ($gatewayReadiness.Failures.Count -gt 0) {
    Write-ZingBiteReadinessFailureReport -Failures $gatewayReadiness.Failures -Heading "Gateway was launched after downstream readiness, but its health endpoint did not become ready."
    exit 1
}

try {
    $gatewayEndpoint = Resolve-ZingBiteServiceEndpoint -Service $gatewayService
    Write-Host "Headless services are ready at $($gatewayEndpoint.BaseUrl)/zingbite"
} catch {
    Write-Host "Headless services are ready."
}

if ($optionalServices.Count -gt 0) {
    Write-Host "Starting optional services..."
    foreach ($service in $optionalServices) {
        $launches[$service.Name] = Start-ZingBiteJarService -Service $service -MicroservicesRoot $microservicesRoot -LogRoot $startupLogRoot -Headless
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

Write-Host "Headless startup logs: $startupLogRoot"

# Keep the process alive so that the sandbox task does not exit and terminate child processes.
while ($true) {
    Start-Sleep -Seconds 60
}
