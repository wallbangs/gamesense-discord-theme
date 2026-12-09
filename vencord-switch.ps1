# Switches Discord between stock and Vencord (with the GameSense theme).
#
#   powershell -ExecutionPolicy Bypass -File vencord-switch.ps1 off   stock Discord
#   powershell -ExecutionPolicy Bypass -File vencord-switch.ps1 on    Vencord + theme back
#
# It closes Discord, swaps two files in Discord's resources folder and starts
# Discord again. Nothing in the Vencord settings or the theme is deleted.
param([Parameter(Mandatory = $true)][ValidateSet('on', 'off')][string]$Mode)

$discord = Join-Path $env:LOCALAPPDATA 'Discord'
$dirs = Get-ChildItem $discord -Directory -Filter 'app-*' | ForEach-Object { Join-Path $_.FullName 'resources' }

Get-Process Discord -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2

foreach ($dir in $dirs) {
    $app = Join-Path $dir 'app.asar'
    $stock = Join-Path $dir '_app.asar'
    $stub = Join-Path $dir 'app.asar.vencord'
    if ($Mode -eq 'off') {
        if (Test-Path $stock) {
            Move-Item $app $stub -Force
            Move-Item $stock $app
            Write-Output "Stock Discord restored in $dir"
        } else {
            Write-Output "Already stock: $dir"
        }
    } else {
        if (Test-Path $stub) {
            Move-Item $app $stock
            Move-Item $stub $app
            Write-Output "Vencord restored in $dir"
        } else {
            Write-Output "No saved Vencord loader in $dir (already on, or reinstall Vencord)"
        }
    }
}

Start-Process (Join-Path $discord 'Update.exe') -ArgumentList '--processStart', 'Discord.exe'
