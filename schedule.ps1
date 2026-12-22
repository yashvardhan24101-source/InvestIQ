param(
    [Parameter(Mandatory=$true)][string]$Python,
    [string]$At = '22:30'
)
$ErrorActionPreference = 'Stop'
$runner = (Resolve-Path -LiteralPath $Python).Path
$scriptPath = Join-Path $PSScriptRoot 'update.py'
$action = New-ScheduledTaskAction -Execute $runner -Argument ('"' + $scriptPath + '"') -WorkingDirectory $PSScriptRoot
$trigger = New-ScheduledTaskTrigger -Daily -At $At
$options = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 45)
$owner = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName 'InvestIQ-Daily-Data' -Action $action -Trigger $trigger -Principal $owner -Settings $options -Description 'Refresh the local InvestIQ financial datasets and retrieval index.' | Select-Object TaskName,State
