param(
  [string]$Output = (Join-Path $PSScriptRoot '..\data\snapshots\lxns-cn-song-list.json'),
  [int]$Version = 25500
)
$ErrorActionPreference = 'Stop'
$url = "https://maimai.lxns.net/api/v0/maimai/song/list?version=$Version&notes=true"
$directory = Split-Path -Parent $Output
New-Item -ItemType Directory -Force -Path $directory | Out-Null
Invoke-WebRequest -Uri $url -OutFile $Output -TimeoutSec 45
$data = Get-Content -LiteralPath $Output -Raw -Encoding UTF8 | ConvertFrom-Json
[pscustomobject]@{
  Source = $url
  FetchedAt = (Get-Date).ToUniversalTime().ToString('o')
  SongCount = @($data.songs).Count
  GenreCount = @($data.genres).Count
  VersionCount = @($data.versions).Count
  Output = (Resolve-Path $Output).Path
} | Format-List
