param([string]$ProjectDir)
$verFile = Join-Path $ProjectDir "serviceworker-version.json"
$swFile  = Join-Path $ProjectDir "serviceworker.js"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$verText = [System.IO.File]::ReadAllText($verFile, [System.Text.Encoding]::UTF8)
$json = $verText | ConvertFrom-Json
$json.version = [int]$json.version + 1
[System.IO.File]::WriteAllText($verFile, ($json | ConvertTo-Json), $utf8NoBom)

$content = [System.IO.File]::ReadAllText($swFile, [System.Text.Encoding]::UTF8)
$content = [regex]::Replace($content, "const CACHE_NAME = 'AIRA-pwa-v\d+';", "const CACHE_NAME = 'AIRA-pwa-v$($json.version)';")
[System.IO.File]::WriteAllText($swFile, $content, $utf8NoBom)