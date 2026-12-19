<#
.SYNOPSIS
    Registers the ARC Security Monitor Windows 11 Scapy agent in Task Scheduler
    to start automatically at user logon and restart on failure.

.DESCRIPTION
    Run ONLY after manually verifying `python -m agent.run_agent` works and
    syncs properly to your cloud FastAPI backend.

.EXAMPLE
    .\agent\install_startup_task.ps1
#>

param(
    [string]$TaskName = "ARC-Security-Monitor-Agent",
    [string]$BackendDir = "C:\Users\moses\Documents\ARC\arc-backend"
)

$PythonExe = Join-Path $BackendDir ".venv\Scripts\pythonw.exe"
if (-not (Test-Path $PythonExe)) {
    $PythonExe = Join-Path $BackendDir ".venv\Scripts\python.exe"
}

if (-not (Test-Path $PythonExe)) {
    Write-Error "Python venv executable not found in $BackendDir\.venv\Scripts"
    exit 1
}

$Action = New-ScheduledTaskAction -Execute $PythonExe -Argument "-m agent.run_agent" -WorkingDirectory $BackendDir
$Trigger = New-ScheduledTaskTrigger -AtLogOn
$Settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -ExecutionTimeLimit (New-TimeSpan -Days 0)

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $Action `
    -Trigger $Trigger `
    -Settings $Settings `
    -Description "ARC Security Monitor local Windows 11 Scapy packet metadata capture agent" `
    -Force

Write-Host "Registered scheduled task '$TaskName'." -ForegroundColor Green
Write-Host "To start immediately: Start-ScheduledTask -TaskName '$TaskName'"
Write-Host "To remove later:      Unregister-ScheduledTask -TaskName '$TaskName' -Confirm:`$false"
