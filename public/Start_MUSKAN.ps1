# Zero-dependency local HTTP server for MUSKAN — Music & Starlight
# Works on Windows 10/11 without installing Python or Node.js.
# Serves proper MIME types and HTTP 206 byte-range requests for audio seeking.

$ErrorActionPreference = 'Stop'
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)

if (-not (Test-Path (Join-Path $root 'index.html'))) {
    Write-Host 'ERROR: index.html was not found next to Start_MUSKAN.ps1.' -ForegroundColor Red
    Write-Host 'Make sure you extracted the entire ZIP folder before running this script.'
    exit 1
}

$mimeMap = @{
    '.html' = 'text/html; charset=utf-8'
    '.htm'  = 'text/html; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.mjs'  = 'application/javascript; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.webp' = 'image/webp'
    '.ico'  = 'image/x-icon'
    '.glb'  = 'model/gltf-binary'
    '.gltf' = 'model/gltf+json'
    '.bin'  = 'application/octet-stream'
    '.wav'  = 'audio/wav'
    '.mp3'  = 'audio/mpeg'
    '.ogg'  = 'audio/ogg'
    '.flac' = 'audio/flac'
    '.m4a'  = 'audio/mp4'
    '.txt'  = 'text/plain; charset=utf-8'
}

$listener = $null
$port = 4173
for ($candidate = 4173; $candidate -le 4193; $candidate++) {
    $tryListener = New-Object System.Net.HttpListener
    $prefix = "http://127.0.0.1:$candidate/"
    $tryListener.Prefixes.Add($prefix)
    try {
        $tryListener.Start()
        $listener = $tryListener
        $port = $candidate
        break
    } catch {
        $tryListener.Close()
    }
}

if (-not $listener) {
    Write-Host 'ERROR: Could not bind a local port between 4173 and 4193.' -ForegroundColor Red
    exit 1
}

$url = "http://127.0.0.1:$port/"
Write-Host ''
Write-Host '  ============================================' -ForegroundColor DarkYellow
Write-Host '    MUSKAN — Music & Starlight' -ForegroundColor Yellow
Write-Host "    Running at: $url" -ForegroundColor Cyan
Write-Host '    Keep this window open while listening.' -ForegroundColor Gray
Write-Host '    Close this window (or press Ctrl+C) to stop.' -ForegroundColor Gray
Write-Host '  ============================================' -ForegroundColor DarkYellow
Write-Host ''

# Open default browser (skip if MUSKAN_NO_BROWSER=1 for automated testing)
if ($env:MUSKAN_NO_BROWSER -ne '1') {
    try { Start-Process $url | Out-Null } catch { }
}

$rootPrefix = $root.TrimEnd('\') + '\'

try {
    while ($listener.IsListening) {
        $ctx = $listener.GetContext()
        $req = $ctx.Request
        $res = $ctx.Response

        try {
            $relPath = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath).TrimStart('/')
            if ([string]::IsNullOrEmpty($relPath)) { $relPath = 'index.html' }
            $relWin = $relPath -replace '/', '\'
            $fullPath = [System.IO.Path]::GetFullPath((Join-Path $root $relWin))

            # Security: ensure requested file stays inside the dist folder
            if (-not $fullPath.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase) -and
                -not $fullPath.Equals($root, [System.StringComparison]::OrdinalIgnoreCase)) {
                $res.StatusCode = 403
                $res.Close()
                continue
            }

            if (Test-Path -LiteralPath $fullPath -PathType Container) {
                $fullPath = Join-Path $fullPath 'index.html'
            }

            if (-not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
                $res.StatusCode = 404
                $res.Close()
                continue
            }

            $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
            $contentType = if ($mimeMap.ContainsKey($ext)) { $mimeMap[$ext] } else { 'application/octet-stream' }
            $res.ContentType = $contentType
            $res.Headers['Accept-Ranges'] = 'bytes'
            $res.Headers['Cache-Control'] = 'no-cache'

            $fi = New-Object System.IO.FileInfo($fullPath)
            $totalLen = $fi.Length
            $rangeHeader = $req.Headers['Range']

            $fs = [System.IO.File]::Open($fullPath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::Read)
            try {
                if ($rangeHeader -and $rangeHeader -match '^bytes=(\d*)-(\d*)$' -and $totalLen -gt 0) {
                    $startStr = $Matches[1]
                    $endStr = $Matches[2]
                    if ($startStr -eq '' -and $endStr -ne '') {
                        $suffix = [int64]$endStr
                        $start = [Math]::Max(0L, $totalLen - $suffix)
                        $end = $totalLen - 1L
                    } else {
                        $start = if ($startStr -ne '') { [int64]$startStr } else { 0L }
                        $end = if ($endStr -ne '') { [Math]::Min($totalLen - 1L, [int64]$endStr) } else { $totalLen - 1L }
                    }
                    if ($start -ge $totalLen -or $start -gt $end) {
                        $res.StatusCode = 416
                        $res.Headers['Content-Range'] = "bytes */$totalLen"
                    } else {
                        $len = $end - $start + 1L
                        $res.StatusCode = 206
                        $res.ContentLength64 = $len
                        $res.Headers['Content-Range'] = "bytes $start-$end/$totalLen"
                        if ($req.HttpMethod -ne 'HEAD') {
                            $fs.Seek($start, [System.IO.SeekOrigin]::Begin) | Out-Null
                            $buf = New-Object byte[] 65536
                            $remaining = $len
                            while ($remaining -gt 0) {
                                $toRead = [int][Math]::Min($buf.Length, $remaining)
                                $read = $fs.Read($buf, 0, $toRead)
                                if ($read -le 0) { break }
                                $res.OutputStream.Write($buf, 0, $read)
                                $remaining -= $read
                            }
                        }
                    }
                } else {
                    $res.StatusCode = 200
                    $res.ContentLength64 = $totalLen
                    if ($req.HttpMethod -ne 'HEAD') {
                        $fs.CopyTo($res.OutputStream)
                    }
                }
            } finally {
                $fs.Dispose()
            }
        } catch {
            # Ignore client-side socket disconnects during audio/media abort
            try { $res.StatusCode = 500 } catch { }
        } finally {
            try { $res.OutputStream.Close() } catch { }
            try { $res.Close() } catch { }
        }
    }
} finally {
    if ($listener -and $listener.IsListening) { $listener.Stop() }
    if ($listener) { $listener.Close() }
}
