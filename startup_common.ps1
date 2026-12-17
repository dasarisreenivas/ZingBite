$OutputEncoding = [Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
# Intentionally sets session encoding for consistent ZingBite launcher log output.

function Import-ZingBiteEnv {
    param(
        [Parameter(Mandatory = $true)]
        [string]$EnvFile
    )

    if (-not (Test-Path $EnvFile)) {
        return
    }

    foreach ($line in Get-Content $EnvFile) {
        $trimmed = $line.Trim()
        if (-not $trimmed -or $trimmed.StartsWith("#")) {
            continue
        }

        $separator = $trimmed.IndexOf("=")
        if ($separator -le 0) {
            continue
        }

        $name = $trimmed.Substring(0, $separator).Trim()
        $value = $trimmed.Substring($separator + 1).Trim()
        if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'")))) {
            $value = $value.Substring(1, $value.Length - 2)
        }
        [Environment]::SetEnvironmentVariable($name, $value, "Process")
    }

    Write-Host "Loaded local configuration from .env" -ForegroundColor DarkGreen
}

function Get-ZingBiteMaven {
    $mvn = (Get-Command mvn.cmd -ErrorAction SilentlyContinue).Source
    if (-not $mvn) {
        $mvn = (Get-Command mvn -ErrorAction SilentlyContinue).Source
    }
    if (-not $mvn) {
        $wrapperMvn = Join-Path $PSScriptRoot "zingbite-microservices\mvnw.cmd"
        if (Test-Path $wrapperMvn) {
            $mvn = $wrapperMvn
        }
    }
    if (-not $mvn) {
        $mvn = Get-ChildItem "$HOME\.m2\wrapper\dists\apache-maven-*\*\apache-maven-*\bin\mvn.cmd" -ErrorAction SilentlyContinue |
            Sort-Object LastWriteTime -Descending |
            Select-Object -First 1 -ExpandProperty FullName
    }
    if (-not $mvn) {
        $mvn = Get-ChildItem "D:\apache-maven-*\bin\mvn.cmd" -ErrorAction SilentlyContinue |
            Sort-Object LastWriteTime -Descending |
            Select-Object -First 1 -ExpandProperty FullName
    }
    if (-not $mvn) {
        throw "Maven was not found. Install Maven or add mvn.cmd to PATH."
    }
    return $mvn
}

function Get-ZingBitePython {
    if ($env:ZINGBITE_PYTHON -and (Test-Path $env:ZINGBITE_PYTHON)) {
        return @{ FilePath = $env:ZINGBITE_PYTHON; Args = @("app.py") }
    }

    $python = (Get-Command python.exe -ErrorAction SilentlyContinue).Source
    if ($python) {
        return @{ FilePath = $python; Args = @("app.py") }
    }

    $py = (Get-Command py.exe -ErrorAction SilentlyContinue).Source
    if ($py) {
        return @{ FilePath = $py; Args = @("-3", "app.py") }
    }

    return $null
}

function New-ZingBiteServiceCatalog {
    # RequiredForGateway means the launcher blocks gateway startup until the service is healthy.
    # Optional routed services still start, but their readiness failures are warnings.
    return @(
        # Core gateway dependencies
        [pscustomobject]@{ Name = "auth-service"; EnvUrl = "ZINGBITE_AUTH_SERVICE_URL"; DefaultUrl = "http://localhost:8081"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/login" },
        [pscustomobject]@{ Name = "orders-service"; EnvUrl = "ZINGBITE_ORDERS_SERVICE_URL"; DefaultUrl = "http://localhost:8082"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/cart, /zingbite/api/orders" },
        [pscustomobject]@{ Name = "restaurant-service"; EnvUrl = "ZINGBITE_RESTAURANT_SERVICE_URL"; DefaultUrl = "http://localhost:8083"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/home, /zingbite/api/sdui/**" },
        [pscustomobject]@{ Name = "delivery-service"; EnvUrl = "ZINGBITE_DELIVERY_SERVICE_URL"; DefaultUrl = "http://localhost:8084"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/delivery" },
        [pscustomobject]@{ Name = "careers-service"; EnvUrl = "ZINGBITE_CAREERS_SERVICE_URL"; DefaultUrl = "http://localhost:8085"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/careers, /zingbite/api/contact" },
        [pscustomobject]@{ Name = "chat-service"; EnvUrl = "ZINGBITE_CHAT_SERVICE_URL"; DefaultUrl = "http://localhost:8086"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/chat, /zingbite/ws/**" },
        [pscustomobject]@{ Name = "ai-service"; EnvUrl = "ZINGBITE_AI_SERVICE_URL"; DefaultUrl = "http://localhost:8087"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/ai/**" },
        [pscustomobject]@{ Name = "wishlist-service"; EnvUrl = "ZINGBITE_WISHLIST_SERVICE_URL"; DefaultUrl = "http://localhost:8088"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/wishlist" },
        [pscustomobject]@{ Name = "reviews-service"; EnvUrl = "ZINGBITE_REVIEWS_SERVICE_URL"; DefaultUrl = "http://localhost:8089"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/reviews" },
        [pscustomobject]@{ Name = "recommendations-service"; EnvUrl = "ZINGBITE_RECOMMENDATIONS_SERVICE_URL"; DefaultUrl = "http://localhost:8091"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/recommendations" },
        [pscustomobject]@{ Name = "notifications-service"; EnvUrl = "ZINGBITE_NOTIFICATIONS_SERVICE_URL"; DefaultUrl = "http://localhost:8092"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/notifications" },
        [pscustomobject]@{ Name = "payment-service"; EnvUrl = "ZINGBITE_PAYMENT_SERVICE_URL"; DefaultUrl = "http://localhost:8093"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/payment/**" },
        [pscustomobject]@{ Name = "admin-service"; EnvUrl = "ZINGBITE_ADMIN_SERVICE_URL"; DefaultUrl = "http://localhost:8094"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/super-admin" },
        # Optional routed services
        [pscustomobject]@{ Name = "analytics-service"; EnvUrl = "ZINGBITE_ANALYTICS_SERVICE_URL"; DefaultUrl = "http://localhost:8095"; RequiredForGateway = $false; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/analytics" },
        [pscustomobject]@{ Name = "surge-pricing-service"; EnvUrl = "ZINGBITE_SURGE_PRICING_SERVICE_URL"; DefaultUrl = "http://localhost:8096"; RequiredForGateway = $false; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/surge" },
        # Route planning and collaboration
        [pscustomobject]@{ Name = "routing-service"; EnvUrl = "ZINGBITE_ROUTING_SERVICE_URL"; DefaultUrl = "http://localhost:8097"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/delivery/route" },
        [pscustomobject]@{ Name = "group-order-service"; EnvUrl = "ZINGBITE_GROUP_ORDER_SERVICE_URL"; DefaultUrl = "http://localhost:8098"; RequiredForGateway = $true; ProbePath = "/actuator/health"; RouteHint = "/zingbite/api/group-order/**" },
        [pscustomobject]@{ Name = "agent-service"; EnvUrl = "ZINGBITE_AGENT_SERVICE_URL"; DefaultUrl = "http://localhost:8099"; RequiredForGateway = $false; ProbePath = "/health"; RouteHint = "not routed by gateway" }
    )
}

function New-ZingBiteGatewayDefinition {
    $port = $env:PORT
    if (-not $port) {
        $port = $env:ZINGBITE_GATEWAY_PORT
    }
    if (-not $port) {
        $port = "8090"
    }

    return [pscustomobject]@{
        Name = "gateway-service"
        EnvUrl = "ZINGBITE_GATEWAY_URL"
        DefaultUrl = "http://localhost:$port"
        RequiredForGateway = $false
        ProbePath = "/actuator/health"
        RouteHint = "/zingbite"
    }
}

function Get-ZingBiteJarPath {
    param(
        [Parameter(Mandatory = $true)]
        [string]$MicroservicesRoot,
        [Parameter(Mandatory = $true)]
        [string]$ServiceName
    )

    return (Join-Path $MicroservicesRoot "$ServiceName\target\$ServiceName-0.0.1-SNAPSHOT.jar")
}

function Get-ZingBiteMissingJars {
    param(
        [Parameter(Mandatory = $true)]
        [array]$Services,
        [Parameter(Mandatory = $true)]
        [string]$MicroservicesRoot
    )

    $missing = @()
    foreach ($service in $Services) {
        $jarPath = Get-ZingBiteJarPath -MicroservicesRoot $MicroservicesRoot -ServiceName $service.Name
        if (-not (Test-Path $jarPath)) {
            $missing += [pscustomobject]@{
                ServiceName = $service.Name
                JarPath = $jarPath
                RouteHint = $service.RouteHint
            }
        }
    }
    return $missing
}

function Write-ZingBiteMissingJarReport {
    param(
        [Parameter(Mandatory = $true)]
        [array]$MissingJars
    )

    Write-Host ""
    Write-Host "Cannot start from existing JARs because required artifacts are missing." -ForegroundColor Red
    foreach ($missing in $MissingJars) {
        Write-Host (" - {0}: {1}" -f $missing.ServiceName, $missing.JarPath) -ForegroundColor Yellow
        Write-Host ("   Gateway route coverage: {0}" -f $missing.RouteHint)
    }
    Write-Host ""
    Write-Host "Gateway was not started." -ForegroundColor Red
    Write-Host "Build the missing artifacts with: .\start_all.ps1 -Mode 2" -ForegroundColor Cyan
    Write-Host "Or run from zingbite-microservices: mvn clean package -DskipTests" -ForegroundColor Cyan
}

function Resolve-ZingBiteServiceEndpoint {
    param(
        [Parameter(Mandatory = $true)]
        [object]$Service
    )

    $rawUrl = $null
    if ($Service.EnvUrl) {
        $rawUrl = [Environment]::GetEnvironmentVariable($Service.EnvUrl, "Process")
    }
    if (-not $rawUrl) {
        $rawUrl = $Service.DefaultUrl
    }
    if ($rawUrl.StartsWith("ws://")) {
        $rawUrl = "http://" + $rawUrl.Substring(5)
    } elseif ($rawUrl.StartsWith("wss://")) {
        $rawUrl = "https://" + $rawUrl.Substring(6)
    }

    $uri = [Uri]$rawUrl
    $port = $uri.Port
    if ($port -lt 0) {
        if ($uri.Scheme -eq "https") {
            $port = 443
        } else {
            $port = 80
        }
    }

    return [pscustomobject]@{
        RawUrl = $rawUrl
        BaseUrl = $uri.GetLeftPart([UriPartial]::Authority)
        Host = $uri.Host
        Port = $port
    }
}

function Join-ZingBiteUrl {
    param(
        [Parameter(Mandatory = $true)]
        [string]$BaseUrl,
        [Parameter(Mandatory = $true)]
        [string]$Path
    )

    return "$($BaseUrl.TrimEnd('/'))/$($Path.TrimStart('/'))"
}

function Test-ZingBiteTcpPort {
    param(
        [Parameter(Mandatory = $true)]
        [string]$HostName,
        [Parameter(Mandatory = $true)]
        [int]$Port,
        [int]$TimeoutMilliseconds = 1000
    )

    $hostCandidates = @($HostName)
    if ($HostName -eq "localhost") {
        $hostCandidates = @("127.0.0.1")
    }

    foreach ($candidate in $hostCandidates) {
        $client = [System.Net.Sockets.TcpClient]::new()
        try {
            $isLoopback = ($candidate -eq "127.0.0.1" -or $candidate -eq "::1" -or $candidate -eq "localhost")
            if ($isLoopback) {
                # Synchronous connect on loopback fails or succeeds instantly without block/timeout issues
                $client.Connect($candidate, $Port)
                return $true
            } else {
                # Asynchronous connect for remote addresses to honor the timeout
                $async = $client.BeginConnect($candidate, $Port, $null, $null)
                if ($async.AsyncWaitHandle.WaitOne($TimeoutMilliseconds, $false)) {
                    $client.EndConnect($async)
                    return $true
                }
            }
        } catch {
            continue
        } finally {
            $client.Close()
        }
    }

    return $false
}

function Resolve-ZingBiteRedisEndpoint {
    $hostName = $env:ZINGBITE_REDIS_HOST
    if (-not $hostName) {
        $hostName = "127.0.0.1"
    }

    $rawPort = $env:ZINGBITE_REDIS_PORT
    if (-not $rawPort) {
        $rawPort = "6379"
    }

    $port = 0
    if (-not [int]::TryParse($rawPort, [ref]$port)) {
        throw "ZINGBITE_REDIS_PORT must be a valid integer, but was '$rawPort'."
    }

    $localHosts = @("127.0.0.1", "localhost", "::1")
    $isLocal = $localHosts -contains $hostName

    $serviceName = $env:ZINGBITE_REDIS_SERVICE_NAME
    if (-not $serviceName) {
        $serviceName = "Redis"
    }

    return [pscustomobject]@{
        Host = $hostName
        Port = $port
        IsLocal = $isLocal
        ServiceName = $serviceName
    }
}

function Start-ZingBiteRedisServiceIfAvailable {
    param(
        [Parameter(Mandatory = $true)]
        [object]$Endpoint
    )

    if (-not $Endpoint.IsLocal) {
        return $null
    }

    $service = Get-Service -Name $Endpoint.ServiceName -ErrorAction SilentlyContinue
    if (-not $service) {
        return "No Windows service named '$($Endpoint.ServiceName)' was found."
    }

    if ($service.Status -eq "Running") {
        return "Windows service '$($Endpoint.ServiceName)' is already running."
    }

    try {
        Write-Host "Starting Redis service '$($Endpoint.ServiceName)'..." -ForegroundColor Yellow
        Start-Service -Name $Endpoint.ServiceName -ErrorAction Stop
        return "Started Windows service '$($Endpoint.ServiceName)'."
    } catch {
        return "Could not start Windows service '$($Endpoint.ServiceName)': $($_.Exception.Message)"
    }
}

function Ensure-ZingBiteRedisReady {
    param(
        [int]$TimeoutSeconds = 30,
        [int]$PollMilliseconds = 500
    )

    try {
        $endpoint = Resolve-ZingBiteRedisEndpoint
    } catch {
        Write-Host $_.Exception.Message -ForegroundColor Red
        return $false
    }

    if (Test-ZingBiteTcpPort -HostName $endpoint.Host -Port $endpoint.Port -TimeoutMilliseconds 750) {
        Write-Host "Redis is ready at $($endpoint.Host):$($endpoint.Port)." -ForegroundColor DarkGreen
        return $true
    }

    $serviceDetail = Start-ZingBiteRedisServiceIfAvailable -Endpoint $endpoint
    if ($serviceDetail) {
        Write-Host $serviceDetail -ForegroundColor DarkYellow
    }

    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-ZingBiteTcpPort -HostName $endpoint.Host -Port $endpoint.Port -TimeoutMilliseconds 750) {
            Write-Host "Redis is ready at $($endpoint.Host):$($endpoint.Port)." -ForegroundColor DarkGreen
            return $true
        }
        Start-Sleep -Milliseconds $PollMilliseconds
    }

    Write-Host ""
    Write-Host "Redis is not accepting connections at $($endpoint.Host):$($endpoint.Port)." -ForegroundColor Red
    if ($endpoint.IsLocal) {
        Write-Host "Start Redis manually or set ZINGBITE_REDIS_SERVICE_NAME if your Windows service uses a different name." -ForegroundColor Cyan
    } else {
        Write-Host "Check ZINGBITE_REDIS_HOST and ZINGBITE_REDIS_PORT, then verify the remote Redis instance is reachable." -ForegroundColor Cyan
    }
    Write-Host "Gateway and service startup was stopped before Spring Boot began reporting Redis health failures." -ForegroundColor Red
    return $false
}

function Test-ZingBiteHttpEndpoint {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Url
    )

    $previousProgressPreference = $ProgressPreference
    $ProgressPreference = "SilentlyContinue"
    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -Method Get -TimeoutSec 3
        $statusCode = [int]$response.StatusCode
        return [pscustomobject]@{
            Ready = ($statusCode -ge 200 -and $statusCode -lt 500)
            Detail = "HTTP $statusCode from $Url"
        }
    } catch {
        $statusCode = $null
        if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
            $statusCode = [int]$_.Exception.Response.StatusCode
        }
        if ($statusCode -and $statusCode -lt 500) {
            return [pscustomobject]@{
                Ready = $true
                Detail = "HTTP $statusCode from $Url"
            }
        }
        return [pscustomobject]@{
            Ready = $false
            Detail = $_.Exception.Message
        }
    } finally {
        $ProgressPreference = $previousProgressPreference
    }
}

function Test-ZingBiteServiceReady {
    param(
        [Parameter(Mandatory = $true)]
        [object]$Service
    )

    try {
        $endpoint = Resolve-ZingBiteServiceEndpoint -Service $Service
    } catch {
        return [pscustomobject]@{
            Ready = $false
            Endpoint = $null
            Detail = "Invalid URL for $($Service.Name): $($_.Exception.Message)"
        }
    }

    # Optimization: Check TCP port first before invoking slow web requests
    if ($endpoint.Host -and $endpoint.Port) {
        $tcpReady = Test-ZingBiteTcpPort -HostName $endpoint.Host -Port $endpoint.Port -TimeoutMilliseconds 100
        if (-not $tcpReady) {
            return [pscustomobject]@{
                Ready = $false
                Endpoint = $endpoint
                Detail = "TCP port $($endpoint.Port) is closed"
            }
        }
    }

    if ($Service.ProbePath) {
        $probeUrl = Join-ZingBiteUrl -BaseUrl $endpoint.BaseUrl -Path $Service.ProbePath
        $httpCheck = Test-ZingBiteHttpEndpoint -Url $probeUrl
        return [pscustomobject]@{
            Ready = $httpCheck.Ready
            Endpoint = $endpoint
            Detail = $httpCheck.Detail
        }
    }

    return [pscustomobject]@{
        Ready = $true
        Endpoint = $endpoint
        Detail = "TCP $($endpoint.Host):$($endpoint.Port) accepted a connection"
    }
}

function New-ZingBiteReadinessFailure {
    param(
        [Parameter(Mandatory = $true)]
        [object]$Service,
        [Parameter(Mandatory = $true)]
        [string]$Reason,
        [string]$Detail,
        [object]$Endpoint,
        [object]$Launch
    )

    $targetUrl = "unknown"
    if ($Endpoint) {
        $targetUrl = $Endpoint.RawUrl
    }

    $logHint = $null
    $stdOutLog = $null
    $stdErrLog = $null
    if ($Launch) {
        $logHint = $Launch.LogHint
        $stdOutLog = $Launch.StdOutLog
        $stdErrLog = $Launch.StdErrLog
    }

    return [pscustomobject]@{
        ServiceName = $Service.Name
        RouteHint = $Service.RouteHint
        TargetUrl = $targetUrl
        Reason = $Reason
        Detail = $Detail
        LogHint = $logHint
        StdOutLog = $stdOutLog
        StdErrLog = $stdErrLog
    }
}

function Get-ZingBiteLaunch {
    param(
        [hashtable]$Launches,
        [string]$ServiceName
    )

    if ($Launches -and $Launches.ContainsKey($ServiceName)) {
        return $Launches[$ServiceName]
    }
    return $null
}

function Wait-ZingBiteServicesReady {
    param(
        [Parameter(Mandatory = $true)]
        [array]$Services,
        [hashtable]$Launches,
        [int]$TimeoutSeconds = 120,
        [int]$PollSeconds = 1
    )

    $pending = @{}
    $lastChecks = @{}
    $readyServices = @()
    $failures = @()
    foreach ($service in $Services) {
        $pending[$service.Name] = $service
    }

    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ($pending.Count -gt 0 -and (Get-Date) -lt $deadline) {
        foreach ($name in @($pending.Keys)) {
            $service = $pending[$name]
            $launch = Get-ZingBiteLaunch -Launches $Launches -ServiceName $name

            if ($launch -and $launch.Process) {
                try {
                    $launch.Process.Refresh()
                    if ($launch.Process.HasExited) {
                        $endpoint = $null
                        try {
                            $endpoint = Resolve-ZingBiteServiceEndpoint -Service $service
                        } catch {
                            $endpoint = $null
                        }
                        $failures += New-ZingBiteReadinessFailure -Service $service -Reason "process exited before readiness" -Detail ("Exit code {0}" -f $launch.Process.ExitCode) -Endpoint $endpoint -Launch $launch
                        $pending.Remove($name)
                        continue
                    }
                } catch {
                    $lastChecks[$name] = "Could not inspect process: $($_.Exception.Message)"
                }
            }

            $check = Test-ZingBiteServiceReady -Service $service
            $lastChecks[$name] = $check.Detail
            if ($check.Ready) {
                Write-Host ("Ready: {0} ({1})" -f $service.Name, $check.Detail) -ForegroundColor DarkGreen
                $readyServices += $service.Name
                $pending.Remove($name)
            }
        }

        if ($pending.Count -gt 0 -and (Get-Date) -lt $deadline) {
            Start-Sleep -Seconds $PollSeconds
        }
    }

    foreach ($name in @($pending.Keys)) {
        $service = $pending[$name]
        $launch = Get-ZingBiteLaunch -Launches $Launches -ServiceName $name
        $check = Test-ZingBiteServiceReady -Service $service
        $detail = $lastChecks[$name]
        if (-not $detail) {
            $detail = $check.Detail
        }
        $failures += New-ZingBiteReadinessFailure -Service $service -Reason ("timed out after {0}s" -f $TimeoutSeconds) -Detail $detail -Endpoint $check.Endpoint -Launch $launch
    }

    return [pscustomobject]@{
        Ready = $readyServices
        Failures = $failures
    }
}

function Get-ZingBiteLogTail {
    param(
        [string]$Path,
        [int]$Lines = 6
    )

    if ($Path -and (Test-Path $Path)) {
        $item = Get-Item $Path
        if ($item.Length -gt 0) {
            return @(Get-Content $Path -Tail $Lines)
        }
    }
    return @()
}

function Write-ZingBiteReadinessFailureReport {
    param(
        [Parameter(Mandatory = $true)]
        [array]$Failures,
        [string]$Heading = "Gateway was not started because required downstream services did not become ready.",
        [ConsoleColor]$Color = [ConsoleColor]::Red
    )

    Write-Host ""
    Write-Host $Heading -ForegroundColor $Color
    foreach ($failure in $Failures) {
        Write-Host (" - {0}: {1}" -f $failure.ServiceName, $failure.Reason) -ForegroundColor Yellow
        Write-Host ("   Target: {0}" -f $failure.TargetUrl)
        Write-Host ("   Gateway route coverage: {0}" -f $failure.RouteHint)
        Write-Host ("   Last check: {0}" -f $failure.Detail)
        if ($failure.LogHint) {
            Write-Host ("   Logs: {0}" -f $failure.LogHint)
        }
        $stderrTail = @(Get-ZingBiteLogTail -Path $failure.StdErrLog)
        if ($stderrTail.Count -gt 0) {
            Write-Host "   Recent stderr:"
            foreach ($line in $stderrTail) {
                Write-Host ("     {0}" -f $line)
            }
        }
    }

    Write-Host ""
    Write-Host "Useful checks:" -ForegroundColor Cyan
    Write-Host " - Rebuild stale or missing JARs with .\start_all.ps1 -Mode 2"
    Write-Host " - Verify Redis/MySQL are running and .env contains the needed DB values"
    Write-Host " - Check that no other process already owns the target service port"
}

function Stop-ZingBiteServices {
    param(
        [Parameter(Mandatory = $true)]
        [string]$MicroservicesRoot,
        [string]$MlServiceRoot,
        [string]$AgentServiceRoot
    )

    try {
        $running = @(Get-CimInstance Win32_Process -Filter "name = 'java.exe'" -ErrorAction Stop |
            Where-Object {
                $_.CommandLine -like "*$MicroservicesRoot*"
            })
        $mlRunning = @()
        if ($MlServiceRoot) {
            $mlRunning = @(Get-CimInstance Win32_Process -ErrorAction Stop |
                Where-Object {
                    $_.Name -like "python*" -and $_.CommandLine -like "*$MlServiceRoot*"
                })
        }
        $agentRunning = @()
        if ($AgentServiceRoot) {
            $agentRunning = @(Get-CimInstance Win32_Process -ErrorAction Stop |
                Where-Object {
                    $_.Name -like "python*" -and $_.CommandLine -like "*$AgentServiceRoot*"
                })
        }
    } catch {
        throw "Unable to inspect existing ZingBite processes before restart: $($_.Exception.Message). Gateway was not started. Stop any old java/python ZingBite processes manually or run this script from a PowerShell session that can query Win32_Process."
    }

    if ($running.Count -eq 0 -and $mlRunning.Count -eq 0 -and $agentRunning.Count -eq 0) {
        return
    }

    $processIds = @($running + $mlRunning + $agentRunning | Select-Object -ExpandProperty ProcessId -Unique)
    Write-Host "Stopping existing ZingBite services before restart..." -ForegroundColor Yellow
    Stop-Process -Id $processIds -Force -ErrorAction Stop

    $deadline = (Get-Date).AddSeconds(15)
    do {
        $remaining = @(Get-Process -Id $processIds -ErrorAction SilentlyContinue)
        if ($remaining.Count -gt 0) {
            Start-Sleep -Milliseconds 250
        }
    } while ($remaining.Count -gt 0 -and (Get-Date) -lt $deadline)

    if ($remaining.Count -gt 0) {
        throw "Some existing ZingBite services did not stop within 15 seconds."
    }
}

function Start-ZingBiteMavenService {
    param(
        [Parameter(Mandatory = $true)]
        [object]$Service,
        [Parameter(Mandatory = $true)]
        [string]$MavenPath,
        [Parameter(Mandatory = $true)]
        [string]$MicroservicesRoot
    )

    Write-Host "Launching $($Service.Name) via Maven..." -ForegroundColor DarkGreen
    $command = "title $($Service.Name) & `"$MavenPath`" -pl $($Service.Name) spring-boot:run"
    $process = Start-Process -FilePath cmd.exe -ArgumentList @("/k", $command) -WorkingDirectory $MicroservicesRoot -PassThru
    return [pscustomobject]@{
        Process = $process
        LogHint = "window titled $($Service.Name)"
        StdOutLog = $null
        StdErrLog = $null
    }
}

function Start-ZingBiteJarService {
    param(
        [Parameter(Mandatory = $true)]
        [object]$Service,
        [Parameter(Mandatory = $true)]
        [string]$MicroservicesRoot,
        [string]$LogRoot,
        [switch]$Headless
    )

    $jarPath = Get-ZingBiteJarPath -MicroservicesRoot $MicroservicesRoot -ServiceName $Service.Name
    if ($Headless) {
        $stdout = Join-Path $LogRoot "$($Service.Name).out.log"
        $stderr = Join-Path $LogRoot "$($Service.Name).err.log"
        Write-Host "Launching $($Service.Name) from JAR..." -ForegroundColor DarkGreen
        $process = Start-Process -FilePath "java.exe" -ArgumentList @("-jar", $jarPath) -WorkingDirectory $MicroservicesRoot -RedirectStandardOutput $stdout -RedirectStandardError $stderr -WindowStyle Hidden -PassThru
        return [pscustomobject]@{
            Process = $process
            LogHint = "$stdout / $stderr"
            StdOutLog = $stdout
            StdErrLog = $stderr
        }
    }

    Write-Host "Launching $($Service.Name) from JAR..." -ForegroundColor DarkGreen
    $command = "title $($Service.Name) & java -jar `"$jarPath`""
    $process = Start-Process -FilePath cmd.exe -ArgumentList @("/k", $command) -WorkingDirectory $MicroservicesRoot -PassThru
    return [pscustomobject]@{
        Process = $process
        LogHint = "window titled $($Service.Name)"
        StdOutLog = $null
        StdErrLog = $null
    }
}

function Start-ZingBiteMlService {
    param(
        [Parameter(Mandatory = $true)]
        [string]$MlServiceRoot,
        [string]$LogRoot,
        [int]$TimeoutSeconds = 20,
        [switch]$NoWait
    )

    if (-not (Test-Path $MlServiceRoot)) {
        return $null
    }

    $python = Get-ZingBitePython
    if (-not $python) {
        Write-Warning "Python was not found. Skipping zingbite-ml-service. Set ZINGBITE_PYTHON to enable it."
        return $null
    }

    if (-not $env:ZINGBITE_ML_SERVICE_URL) {
        $env:ZINGBITE_ML_SERVICE_URL = "http://localhost:5010"
    }

    $stdout = $null
    $stderr = $null
    $redirectParameters = @{}
    if ($LogRoot) {
        $stdout = Join-Path $LogRoot "zingbite-ml-service.out.log"
        $stderr = Join-Path $LogRoot "zingbite-ml-service.err.log"
        $redirectParameters.RedirectStandardOutput = $stdout
        $redirectParameters.RedirectStandardError = $stderr
    }

    Write-Host "Launching zingbite-ml-service at $env:ZINGBITE_ML_SERVICE_URL..." -ForegroundColor DarkGreen
    $process = Start-Process -FilePath $python.FilePath -ArgumentList $python.Args -WorkingDirectory $MlServiceRoot -WindowStyle Hidden -PassThru @redirectParameters
    $launch = [pscustomobject]@{
        Process = $process
        LogHint = if ($stdout) { "$stdout / $stderr" } else { "hidden Python process" }
        StdOutLog = $stdout
        StdErrLog = $stderr
    }

    $mlService = [pscustomobject]@{
        Name = "zingbite-ml-service"
        EnvUrl = "ZINGBITE_ML_SERVICE_URL"
        DefaultUrl = "http://localhost:5010"
        RequiredForGateway = $false
        ProbePath = "/health"
        RouteHint = "used by ai-service and routing-service"
    }

    if (-not $NoWait) {
        $launches = @{ "zingbite-ml-service" = $launch }
        $ready = Wait-ZingBiteServicesReady -Services @($mlService) -Launches $launches -TimeoutSeconds $TimeoutSeconds
        if ($ready.Failures.Count -gt 0) {
            Write-ZingBiteReadinessFailureReport -Failures $ready.Failures -Heading "zingbite-ml-service did not become healthy; continuing because gateway routes do not target it directly." -Color Yellow
        }
    }

    return [pscustomobject]@{
        Launch = $launch
        Service = $mlService
    }
}
