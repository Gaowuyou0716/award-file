# =========================================================
#  获奖档案 · 本地预览服务
#  纯 PowerShell，无任何依赖。关闭此窗口即停止。
#  为什么需要它：浏览器对 file:// 页面的本地存储限制较多，
#  走本地服务能让数据稳定存放在一个固定的源下。
# =========================================================
param(
  [int]$Port = 8791,
  [switch]$NoOpen
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = $Port

$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.htm'  = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.webp' = 'image/webp'
  '.gif'  = 'image/gif'
  '.svg'  = 'image/svg+xml'
  '.ico'  = 'image/x-icon'
  '.wasm' = 'application/wasm'
  '.gz'   = 'application/octet-stream'
  '.map'  = 'application/json'
}

$CRLF = "`r`n"

try {
  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
  $listener.Start()
} catch {
  Write-Host "端口 $port 被占用，请关闭上一个窗口后重试。" -ForegroundColor Red
  Read-Host "按回车退出"
  exit 1
}

$url = "http://127.0.0.1:$port/index.html"
Write-Host ""
Write-Host "  获奖档案 已启动" -ForegroundColor Green
Write-Host "  $url"
Write-Host ""
Write-Host "  关闭此窗口即停止服务。" -ForegroundColor DarkGray
Write-Host ""

if (-not $NoOpen) { Start-Process $url }

$rootFull = [System.IO.Path]::GetFullPath($root).TrimEnd('\') + '\'

while ($true) {
  $client = $listener.AcceptTcpClient()
  try {
    $stream = $client.GetStream()
    $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII)
    $requestLine = $reader.ReadLine()
    if ([string]::IsNullOrWhiteSpace($requestLine)) { continue }
    while ($true) {
      $line = $reader.ReadLine()
      if ($null -eq $line -or $line -eq '') { break }
    }

    $parts = $requestLine.Split(' ')
    $urlPath = if ($parts.Length -ge 2) { $parts[1] } else { '/' }
    $urlPath = $urlPath.Split('?')[0]
    if ($urlPath -eq '/') { $urlPath = '/index.html' }
    if ($urlPath -eq '/favicon.ico') {
      $head = "HTTP/1.1 204 No Content$CRLF$CRLF"
      $hb = [System.Text.Encoding]::ASCII.GetBytes($head)
      $stream.Write($hb, 0, $hb.Length)
      continue
    }

    $rel = [System.Uri]::UnescapeDataString($urlPath).TrimStart('/')
    $full = [System.IO.Path]::GetFullPath((Join-Path $root $rel))

    if (-not $full.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase)) {
      throw 'forbidden'
    }
    if (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
      throw 'not found'
    }

    $bytes = [System.IO.File]::ReadAllBytes($full)
    $ext = [System.IO.Path]::GetExtension($full).ToLower()
    $type = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }

    $head = "HTTP/1.1 200 OK$CRLF" +
            "Content-Type: $type$CRLF" +
            "Content-Length: $($bytes.Length)$CRLF" +
            "Cache-Control: no-cache$CRLF" +
            "Connection: close$CRLF$CRLF"
    $hb = [System.Text.Encoding]::ASCII.GetBytes($head)
    $stream.Write($hb, 0, $hb.Length)
    $stream.Write($bytes, 0, $bytes.Length)
    $stream.Flush()
  } catch {
    try {
      $head = "HTTP/1.1 404 Not Found$CRLF Content-Length: 0$CRLF Connection: close$CRLF$CRLF"
      $hb = [System.Text.Encoding]::ASCII.GetBytes($head)
      $client.GetStream().Write($hb, 0, $hb.Length)
    } catch {}
  } finally {
    try { $client.Close() } catch {}
  }
}
