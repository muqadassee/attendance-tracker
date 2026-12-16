# Starts the app on this computer and makes it reachable on the internet
# through a free tunnel (no account, no card). The public https:// address is
# printed below; it changes every time you run this script.
# Keep this window open during the demo. Press Ctrl+C to stop everything.
#
# Run:  powershell -ExecutionPolicy Bypass -File .\start-demo.ps1
#       powershell -ExecutionPolicy Bypass -File .\start-demo.ps1 -Tunnel cloudflare

param([ValidateSet("localhostrun", "cloudflare")] [string]$Tunnel = "localhostrun")

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")

# Demo data and admin password live in demo-data/ (not uploaded to GitHub)
New-Item -ItemType Directory -Force demo-data | Out-Null
$pwFile = "demo-data\admin-password.txt"
if (-not (Test-Path $pwFile)) {
    $chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    -join (1..12 | ForEach-Object { $chars[(Get-Random -Maximum $chars.Length)] }) | Set-Content -Encoding ascii $pwFile
}
$secretFile = "demo-data\jwt-secret.txt"
if (-not (Test-Path $secretFile)) {
    [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N") | Set-Content -Encoding ascii $secretFile
}

$env:NODE_ENV = "production"
$env:PORT = "4000"
$env:SQLITE_FILE = "demo-data\attendance.db"
$env:ADMIN_PASSWORD = (Get-Content $pwFile).Trim()
$env:JWT_SECRET = (Get-Content $secretFile).Trim()

Write-Host "Admin login for the demo: admin / $($env:ADMIN_PASSWORD)   (saved in $pwFile)"
$server = Start-Process node -ArgumentList "server/index.js" -NoNewWindow -PassThru
try {
    Start-Sleep -Seconds 2
    if ($Tunnel -eq "cloudflare") {
        Write-Host "Starting the public link... look for the https://....trycloudflare.com address below."
        cloudflared tunnel --no-autoupdate --url http://localhost:4000
    } else {
        Write-Host "Starting the public link... look for the https://....lhr.life address below."
        ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -R 80:localhost:4000 nokey@localhost.run
    }
} finally {
    Stop-Process -Id $server.Id -ErrorAction SilentlyContinue
}
