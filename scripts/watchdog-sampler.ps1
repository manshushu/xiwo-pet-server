param([hashtable]$State, [string]$LogDir)

# A dedicated runspace keeps slow performance providers out of the HTTP watchdog.
$ErrorActionPreference = 'Stop'
$utf8 = [Text.UTF8Encoding]::new($false)
$previous = @{}
$lastTick = $null
$clock = [Diagnostics.Stopwatch]::StartNew()
$lastDay = ''
$history = [Collections.Generic.Queue[object]]::new()

function Read-PetCounter($className, $filter = $null) {
    $options = @{ ClassName = "Win32_PerfFormattedData_$className"; OperationTimeoutSec = 3 }
    if ($filter) { $options.Filter = $filter }
    try {
        Get-CimInstance @options
    } catch {
        $issues.Add($className)
    }
}

function Get-PetProcessSample($nodeId) {
    $now = $clock.Elapsed.TotalSeconds
    $elapsed = ($now - $lastTick) * [Environment]::ProcessorCount
    $current = @{}
    $rows = foreach ($p in Get-Process) {
        if ($p.Id -eq 0) { continue }
        try {
            $seconds = $p.TotalProcessorTime.TotalSeconds
            $key = "$($p.Id):$($p.ProcessName)"
            $current[$key] = $seconds
            $pct = $null
            if ($previous.ContainsKey($key) -and $elapsed -gt 0 -and $seconds -ge $previous[$key]) {
                $pct = [Math]::Round(100 * ($seconds - $previous[$key]) / $elapsed, 1)
            }
            [pscustomobject]@{
                name = $p.ProcessName
                id = $p.Id
                cpuPct = $pct
                privateMB = [Math]::Round($p.PrivateMemorySize64 / 1MB, 1)
                workingMB = [Math]::Round($p.WorkingSet64 / 1MB, 1)
            }
        } catch {
            # A process may exit while we read its counters.
        } finally {
            $p.Dispose()
        }
    }
    $script:previous = $current
    $script:lastTick = $now
    return [ordered]@{
        pet = $rows | Where-Object id -eq $nodeId | Select-Object -First 1
        topCpu = @($rows | Where-Object cpuPct -gt 0 | Sort-Object cpuPct -Descending | Select-Object -First 3)
        topMemory = @($rows | Sort-Object privateMB -Descending | Select-Object -First 3)
    }
}

while (-not $State.Stop) {
    $started = $clock.ElapsedMilliseconds
    $at = Get-Date
    $day = $at.ToString('yyyy-MM-dd')
    $issues = [Collections.Generic.List[string]]::new()
    try {
        $nodeId = $State.NodeId
        $processes = Get-PetProcessSample $nodeId
        $cpu = Read-PetCounter 'PerfOS_Processor' "Name='_Total'"
        $mem = Read-PetCounter 'PerfOS_Memory'
        $disk = Read-PetCounter 'PerfDisk_PhysicalDisk' "Name='_Total'"
        $entry = [ordered]@{
            at = $at.ToString('o')
            nodeId = $nodeId
            cpuPct = $cpu.PercentProcessorTime
            availableMB = $mem.AvailableMBytes
            commitPct = $mem.PercentCommittedBytesInUse
            pagesInPerSec = $mem.PagesInputPersec
            diskIdlePct = $disk.PercentIdleTime
            diskQueue = $disk.CurrentDiskQueueLength
            readBps = $disk.DiskReadBytesPersec
            writeBps = $disk.DiskWriteBytesPersec
            processes = $processes
            lastProbe = $State.LastProbe
            sampleMs = $clock.ElapsedMilliseconds - $started
            missing = $issues.ToArray()
        }
        $history.Enqueue($entry)
        while ($history.Count -gt 30) { [void]$history.Dequeue() }
        $State.Recent = $history.ToArray()
        if ($lastDay -ne $day) {
            [void][IO.Directory]::CreateDirectory($LogDir)
            Get-ChildItem -LiteralPath $LogDir -File -Filter 'perf-*.jsonl' |
                Where-Object { $_.Name -match '^perf-\d{4}-\d{2}-\d{2}\.jsonl$' -and
                    $_.Name -lt ('perf-' + $at.Date.AddDays(-6).ToString('yyyy-MM-dd') + '.jsonl') } |
                ForEach-Object { Remove-Item -LiteralPath $_.FullName -ErrorAction SilentlyContinue }
            $lastDay = $day
        }
        $line = ConvertTo-Json -InputObject $entry -Depth 6 -Compress
        [IO.File]::AppendAllText((Join-Path $LogDir "perf-$day.jsonl"), $line + [Environment]::NewLine, $utf8)
        $State.Error = $null
    } catch {
        $State.Error = $_.Exception.Message
    }
    $remaining = 10000 - ($clock.ElapsedMilliseconds - $started)
    Start-Sleep -Milliseconds ([Math]::Max(1000L, $remaining))
}
