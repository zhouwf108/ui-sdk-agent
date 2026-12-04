$steps = @()
for ($i = 1; $i -le 25; $i++) {
  $steps += @{ ref = "c20"; action = "setValue"; args = @("agent-$i") }
}
$body = @{ target = "page-21"; method = "act"; args = @{ steps = $steps } } | ConvertTo-Json -Depth 8 -Compress
$bytes = [System.Text.Encoding]::UTF8.GetBytes($body)
Invoke-RestMethod -Uri "http://127.0.0.1:5174/agent" -Method Post -ContentType "application/json; charset=utf-8" -Body $bytes -TimeoutSec 300 | Out-Null
