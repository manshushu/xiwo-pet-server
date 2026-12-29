$ErrorActionPreference = 'Continue'
$AppDir = Split-Path -Parent $PSScriptRoot
Set-Location $AppDir

# Single-instance watchdog mutex so 1-minute scheduled task checks never spawn duplicates
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, 'Global\XiwoPetWatchdogMutex', [ref]$createdNew)
if (-not $createdNew) {
    exit 0
}

$LogDir = Join-Path $AppDir 'logs'
if (-not (Test-Path $LogDir)) {
    New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
}
$ServiceLog = Join-Path $LogDir 'service.log'
$OutLog = Join-Path $LogDir 'server_stdout.log'
$ErrLog = Join-Path $LogDir 'server_stderr.log'
. (Join-Path $PSScriptRoot 'watchdog-diagnostics.ps1')
$diagnostics = [hashtable]::Synchronized(@{ Stop = $false; Recent = @(); NodeId = 0 })
$sampler = $null

function Write-SvcLog($msg) {
    $ts = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    Add-Content -Path $ServiceLog -Value "[$ts] $msg" -Encoding UTF8
}

function Rotate-Log($path, $maxBytes) {
    if ((Test-Path $path) -and ((Get-Item $path).Length -gt $maxBytes)) {
        $bak = "$path.old"
        if (Test-Path $bak) { Remove-Item $bak -Force -ErrorAction SilentlyContinue }
        Move-Item $path $bak -Force -ErrorAction SilentlyContinue
    }
}

function Get-TargetPort {
    $cfgPath = Join-Path $AppDir 'data\config.json'
    if (Test-Path $cfgPath) {
        try {
            $cfg = Get-Content -Path $cfgPath -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($cfg -and $cfg.port) {
                return [int]$cfg.port
            }
        } catch {}
    }
    return 3001
}

function Invoke-PetProbe($port) {
    $timer = [Diagnostics.Stopwatch]::StartNew()
    $status = $null
    $failure = $null
    try {
        $url = 'http://{0}:{1}/student/' -f [Net.IPAddress]::Loopback, $port
        $resp = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
        $status = [int]$resp.StatusCode
    } catch {
        if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
        $failure = "$($_.Exception.GetType().Name) $($_.Exception.Status)"
    }
    return [pscustomobject]@{
        at = (Get-Date).ToString('o')
        elapsedMs = $timer.ElapsedMilliseconds
        status = $status
        error = $failure
        ok = (-not $failure -and $status -ge 200 -and $status -lt 400)
    }
}

function Write-PetIncident($reason) {
    try {
        $name = Save-PetIncident $LogDir $reason $proc $diagnostics $failures
        Write-SvcLog "Captured $reason in diagnostics/$name"
    } catch {
        Write-SvcLog "Incident capture failed: $($_.Exception.Message)"
    }
}

function Update-PetSampler {
    if ($sampler -and $sampler.Handle.IsCompleted) {
        Write-SvcLog "Sampler stopped: $($sampler.Worker.Streams.Error | Select-Object -Last 1)"
        $sampler.Worker.Dispose()
        $script:sampler = $null
    }
    if (-not $sampler) {
        try {
            $script:sampler = Start-PetSampler $diagnostics (Join-Path $LogDir 'diagnostics')
        } catch {
            Write-SvcLog "Sampler start failed: $($_.Exception.Message)"
        }
    }
    if ($diagnostics.Error -ne $script:lastSamplerError) {
        $script:lastSamplerError = $diagnostics.Error
        Write-SvcLog "Sampler status: $($diagnostics.Error)"
    }
}

try {
    # Only consider a previous server still holding this instance's port.
    $port = Get-TargetPort
    $owners = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($ownerId in ($owners.OwningProcess | Sort-Object -Unique)) {
        if (-not $ownerId) { continue }
        $old = Get-CimInstance Win32_Process -Filter "Name='node.exe' AND ProcessId=$ownerId" -ErrorAction SilentlyContinue
        if ($old.CommandLine -match '\s"?src[\\/]server\.js"?\s*$') {
            Stop-Process -Id $ownerId -Force -ErrorAction SilentlyContinue
        }
    }

    $bundledNode = Join-Path $AppDir 'runtime\node.exe'
    $nodeCmd = if (Test-Path $bundledNode) { $bundledNode } else { (Get-Command node.exe -ErrorAction SilentlyContinue).Source }
    if (-not $nodeCmd) {
        $nodeCmd = 'C:\Program Files\nodejs\node.exe'
    }

    $port = Get-TargetPort
    Write-SvcLog "Watchdog started with HTTP health check. AppDir=$AppDir Node=$nodeCmd Port=$port"

    while ($true) {
        Rotate-Log $ServiceLog 5MB
        Rotate-Log $OutLog 0
        Rotate-Log $ErrLog 0

        $port = Get-TargetPort
        Write-SvcLog "Starting src\server.js on port $port..."
        $proc = Start-Process -FilePath $nodeCmd `
            -ArgumentList 'src\server.js' `
            -WorkingDirectory $AppDir `
            -WindowStyle Hidden `
            -RedirectStandardOutput $OutLog `
            -RedirectStandardError $ErrLog `
            -PassThru

        # Retain the Windows process handle so ExitCode survives a short-lived server.
        [void]$proc.Handle
        # Startup grace period before probing HTTP
        $diagnostics.NodeId = $proc.Id
        $diagnostics.LastProbe = $null
        Update-PetSampler
        $failures = @()
        $forced = $false
        $graceRemaining = 15
        while (-not $proc.HasExited -and $graceRemaining -gt 0) {
            Start-Sleep -Seconds 3
            $graceRemaining -= 3
        }

        while (-not $proc.HasExited) {
            Start-Sleep -Seconds 15
            if ($proc.HasExited) { break }

            Update-PetSampler
            $probe = Invoke-PetProbe $port
            $diagnostics.LastProbe = $probe
            if ($probe.ok) {
                if ($failures.Count) { Write-SvcLog "Health check recovered after $($failures.Count) failure(s)." }
                $failures = @()
            } else {
                $failures += $probe
                Write-SvcLog "Health check failed ($($failures.Count)/3) PID=$($proc.Id) port=$port ms=$($probe.elapsedMs) http=$($probe.status) error=$($probe.error)"
                if ($failures.Count -ge 3 -and -not $proc.HasExited) {
                    Write-PetIncident 'unresponsive'
                    Write-SvcLog "Server unresponsive for 3 consecutive checks. Killing PID $($proc.Id) to restart..."
                    try {
                        $proc.Kill()
                        $forced = $true
                    } catch {
                        Write-SvcLog "Stop failed: $($_.Exception.Message)"
                    }
                    if (-not $proc.WaitForExit(3000)) { continue }
                    break
                }
            }
        }

        $proc.WaitForExit()
        if (-not $forced) { Write-PetIncident 'process-exit' }
        Write-SvcLog "node.exe exited with code $($proc.ExitCode). Restarting in 3s..."
        $proc.Dispose()
        Start-Sleep -Seconds 3
    }
} finally {
    $diagnostics.Stop = $true
    if ($sampler) { $sampler.Worker.Stop(); $sampler.Worker.Dispose() }
    try { $mutex.ReleaseMutex() } catch {}
    try { $mutex.Dispose() } catch {}
}
