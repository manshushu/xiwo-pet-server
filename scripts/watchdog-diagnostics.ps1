function Start-PetSampler($state, $directory) {
    $worker = [PowerShell]::Create()
    $path = Join-Path $PSScriptRoot 'watchdog-sampler.ps1'
    [void]$worker.AddCommand($path).AddArgument($state).AddArgument($directory)
    $handle = $worker.BeginInvoke()
    return [pscustomobject]@{ Worker = $worker; Handle = $handle }
}

function Read-PetLogTail($path) {
    # Limit I/O even when the server has been writing continuously for weeks.
    try {
        $file = [IO.File]::Open($path, 'Open', 'Read', 'ReadWrite, Delete')
        try {
            $count = [int][Math]::Min(32768L, $file.Length)
            [void]$file.Seek(-$count, 'End')
            $buffer = New-Object byte[] $count
            $length = $file.Read($buffer, 0, $count)
            return [Text.Encoding]::UTF8.GetString($buffer, 0, $length)
        } finally {
            $file.Dispose()
        }
    } catch {
        return "[unavailable: $($_.Exception.GetType().Name)]"
    }
}

function Save-PetIncident($directory, $reason, $process, $state, $failures) {
    $ErrorActionPreference = 'Stop'
    $now = Get-Date
    $folder = Join-Path $directory 'diagnostics'
    [void][IO.Directory]::CreateDirectory($folder)
    $process.Refresh()
    $exited = $process.HasExited
    $exitCode = $cpuSeconds = $workingBytes = $privateBytes = $null
    if ($exited) {
        $exitCode = $process.ExitCode
    } else {
        $cpuSeconds = $process.CPU
        $workingBytes = $process.WorkingSet64
        $privateBytes = $process.PrivateMemorySize64
    }
    $snapshot = [ordered]@{
        at = $now.ToString('o')
        reason = $reason
        nodeId = $process.Id
        exited = $exited
        exitCode = $exitCode
        cpuSeconds = $cpuSeconds
        workingBytes = $workingBytes
        privateBytes = $privateBytes
        failures = @($failures)
        samplerError = $state.Error
        samples = $state.Recent
        serviceTail = Read-PetLogTail (Join-Path $directory 'service.log')
        stdoutTail = Read-PetLogTail (Join-Path $directory 'server_stdout.log')
        stderrTail = Read-PetLogTail (Join-Path $directory 'server_stderr.log')
    }
    $name = 'incident-{0}-{1}.json' -f $now.ToString('yyyyMMdd-HHmmss-fff'), $process.Id
    $content = ConvertTo-Json -InputObject $snapshot -Depth 9
    [IO.File]::WriteAllText((Join-Path $folder $name), $content, [Text.UTF8Encoding]::new($false))
    Get-ChildItem -LiteralPath $folder -File -Filter 'incident-*.json' |
        Where-Object { $_.Name -match '^incident-\d{8}-\d{6}-\d{3}-\d+\.json$' } |
        Sort-Object Name -Descending | Select-Object -Skip 20 |
        ForEach-Object { Remove-Item -LiteralPath $_.FullName -ErrorAction SilentlyContinue }
    return $name
}
