@echo off
setlocal
title SpicyChat Inspector - Firefox AMO build
set "SCI_BUILD_BAT=%~f0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $raw=[System.IO.File]::ReadAllText($env:SCI_BUILD_BAT); $marker='###__INSPECTOR_FIREFOX_POWERSHELL__###'; $pos=$raw.LastIndexOf($marker); if($pos -lt 0){ throw 'Embedded script marker missing.' }; $code=$raw.Substring($pos+$marker.Length).TrimStart([char]13,[char]10); try { Invoke-Expression $code; exit 0 } catch { Write-Host ('BUILD FAILED: ' + $_.Exception.Message) -ForegroundColor Red; exit 1 }"
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" echo BUILD FAILED - see error above.
echo.
pause
exit /b %RESULT%

###__INSPECTOR_FIREFOX_POWERSHELL__###
$target = 'firefox'
$ErrorActionPreference = 'Stop'

# Resolve source from the BAT's parent folders first, with the fixed path as fallback.
$preferredRoot = 'D:\Documents\extentions\spicychat-inspector'
$root = $null
$probe = Split-Path -Parent $env:SCI_BUILD_BAT
for ($i = 0; $i -lt 6 -and $probe; $i++) {
    $candidate = Join-Path $probe 'manifest.json'
    if (Test-Path -LiteralPath $candidate -PathType Leaf) {
        $candidateData = Get-Content -LiteralPath $candidate -Raw | ConvertFrom-Json
        if ($candidateData.name -eq 'SpicyChat Inspector') { $root = $probe; break }
    }
    $parent = Split-Path -Parent $probe
    if (-not $parent -or $parent -eq $probe) { break }
    $probe = $parent
}
if (-not $root -and (Test-Path -LiteralPath (Join-Path $preferredRoot 'manifest.json') -PathType Leaf)) {
    $root = $preferredRoot
}
if (-not $root) { throw 'Inspector project folder/manifest.json not found. Put this BAT in spicychat-inspector\bat.' }
$root = [System.IO.Path]::GetFullPath($root).TrimEnd('\', '/')
$sourceManifest = Join-Path $root 'manifest.json'
$source = Get-Content -LiteralPath $sourceManifest -Raw | ConvertFrom-Json
if ($source.name -ne 'SpicyChat Inspector') { throw "Unexpected extension name in manifest: $($source.name)" }
if ($source.manifest_version -ne 3) { throw 'Expected a Manifest V3 Inspector source.' }
$version = [string]$source.version
if ($version -notmatch '^\d+\.\d+\.\d+(?:\.\d+)?$') { throw "Invalid manifest version: $version" }
if (-not $source.background.service_worker) { throw 'Source manifest must have background.service_worker.' }
$worker = [string]$source.background.service_worker
if ($worker -notmatch '^(?:[a-zA-Z0-9_.-]+/)*[a-zA-Z0-9_.-]+\.js$' -or $worker.Contains('..')) {
    throw "Unsafe worker path: $worker"
}
# A future modular importScripts entry needs order-aware conversion like QoL's.
# Refuse a broken Firefox build instead of silently omitting dependencies.
$workerPath = Join-Path $root ($worker -replace '/', '\')
if (-not (Test-Path -LiteralPath $workerPath -PathType Leaf)) { throw "Worker not found: $worker" }

$buildBase = Join-Path $root 'bat'
$stage = Join-Path $buildBase ('_stage-' + $target)
$zip = Join-Path $buildBase ("spicychat-inspector-v{0}-{1}.zip" -f $version, $target)
$stageManifest = Join-Path $stage 'manifest.json'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

# Strict safety: only delete the script's own staged build and same-version ZIP.
$expectedStage = [System.IO.Path]::GetFullPath((Join-Path $buildBase ('_stage-' + $target)))
if (-not [string]::Equals([System.IO.Path]::GetFullPath($stage), $expectedStage, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'Staging safety check failed.'
}
New-Item -ItemType Directory -Force -Path $buildBase | Out-Null
Write-Host ''
Write-Host '============================================================'
Write-Host (" SpicyChat Inspector - {0} build" -f $target.ToUpperInvariant())
Write-Host '============================================================'
Write-Host ('Source : ' + $root)
Write-Host ('Version: ' + $version)
Write-Host ('ZIP    : ' + $zip)
Write-Host ''

Write-Host '[1/5] Creating temporary extension copy...'
if (Test-Path -LiteralPath $stage -PathType Container) { Remove-Item -LiteralPath $stage -Recurse -Force }
New-Item -ItemType Directory -Force -Path $stage | Out-Null

function Test-Junk([System.IO.FileInfo]$file) {
    $name = $file.Name.ToLowerInvariant()
    if ($name -match '(\.inc\.js|\.bak|\.tmp|\.log|\.zip|\.orig|\.old|~)$') { return $true }
    if ($name -match '\.before[-_][^\\/]+$') { return $true }
    return $false
}
# Inspector currently has a flat runtime. Whitelist extension files; never
# bundle local BATs, Git history, tests, ZIPs, diagnostics, or build folders.
$sourceTopExtensions = @('.js', '.css', '.html')
Get-ChildItem -LiteralPath $root -File | Where-Object {
    $_.Extension.ToLowerInvariant() -in $sourceTopExtensions -and -not (Test-Junk $_)
} | ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $stage $_.Name) -Force
}
Copy-Item -LiteralPath $sourceManifest -Destination $stageManifest -Force
foreach ($doc in @('CHANGELOG.md', 'LICENSE', 'THIRD-PARTY-NOTICES.md')) {
    $src = Join-Path $root $doc
    if (Test-Path -LiteralPath $src -PathType Leaf) {
        Copy-Item -LiteralPath $src -Destination (Join-Path $stage $doc) -Force
    }
}
$runtimeFolders = @('icons', '_locales', 'assets', 'content', 'background', 'shared', 'popup', 'settings')
$runtimeExtensions = @('.js', '.css', '.html', '.json', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif', '.ico', '.woff', '.woff2', '.ttf', '.txt', '.md')
foreach ($folder in $runtimeFolders) {
    $srcDir = Join-Path $root $folder
    if (-not (Test-Path -LiteralPath $srcDir -PathType Container)) { continue }
    $dirFull = [System.IO.Path]::GetFullPath($srcDir).TrimEnd('\', '/')
    Get-ChildItem -LiteralPath $srcDir -Recurse -File -Force | Where-Object {
        $_.Extension.ToLowerInvariant() -in $runtimeExtensions -and -not (Test-Junk $_)
    } | ForEach-Object {
        $rel = $_.FullName.Substring($dirFull.Length).TrimStart('\','/')
        if ($rel -match '(^|[\\/])(?:node_modules|\.git|\.github|test|tests|docs|bat|dev_build|build)([\\/]|$)') { return }
        $dest = Join-Path (Join-Path $stage $folder) $rel
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
        Copy-Item -LiteralPath $_.FullName -Destination $dest -Force
    }
}

function Check-File([string]$reference) {
    if ([string]::IsNullOrWhiteSpace($reference) -or $reference.Contains('*')) { return }
    if ($reference -match '^(?:[a-z][a-z0-9+.-]*:|//|#)') { return }
    if ($reference -match '^/' -or $reference -match '(^|/)\.\.(/|$)') { throw "Unsafe manifest path: $reference" }
    $path = Join-Path $stage ($reference -replace '/', '\')
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { $script:missing.Add($reference) }
}
function Verify-PackageFiles([object]$manifest) {
    $script:missing = New-Object System.Collections.Generic.List[string]
    if ($manifest.background.service_worker) { Check-File ([string]$manifest.background.service_worker) }
    foreach ($bg in @($manifest.background.scripts)) { if ($bg) { Check-File ([string]$bg) } }
    foreach ($cs in @($manifest.content_scripts)) {
        foreach ($j in @($cs.js)) { if ($j) { Check-File ([string]$j) } }
        foreach ($c in @($cs.css)) { if ($c) { Check-File ([string]$c) } }
    }
    if ($manifest.action.default_popup) { Check-File ([string]$manifest.action.default_popup) }
    if ($manifest.options_page) { Check-File ([string]$manifest.options_page) }
    if ($manifest.options_ui.page) { Check-File ([string]$manifest.options_ui.page) }
    foreach ($icon in @($manifest.icons.PSObject.Properties)) { if ($icon) { Check-File ([string]$icon.Value) } }
    if ($manifest.action.default_icon -is [string]) { Check-File ([string]$manifest.action.default_icon) }
    elseif ($manifest.action.default_icon) {
        foreach ($icon in @($manifest.action.default_icon.PSObject.Properties)) { Check-File ([string]$icon.Value) }
    }
    foreach ($war in @($manifest.web_accessible_resources)) {
        foreach ($entry in @($war.resources)) { if ($entry) { Check-File ([string]$entry) } }
    }
    # Check all local HTML script/css links, including Inspector + Changelog.
    $stageFull = [System.IO.Path]::GetFullPath($stage).TrimEnd('\', '/')
    Get-ChildItem -LiteralPath $stage -File -Recurse -Filter '*.html' | ForEach-Object {
        $page = $_
        $pageText = [System.IO.File]::ReadAllText($page.FullName)
        $references = [regex]::Matches($pageText, '(?is)<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*["'']([^"'']+)["'']')
        foreach ($ref in $references) {
            $relative = ($ref.Groups[1].Value.Trim() -split '[?#]', 2)[0]
            if (-not $relative -or $relative -match '^(?:[a-z][a-z0-9+.-]*:|//|/|#)') { continue }
            $assetPath = [System.IO.Path]::GetFullPath((Join-Path $page.DirectoryName ($relative -replace '/', '\')))
            if (-not $assetPath.StartsWith(($stageFull + '\'), [System.StringComparison]::OrdinalIgnoreCase)) {
                throw "HTML asset escapes stage: $relative"
            }
            if (-not (Test-Path -LiteralPath $assetPath -PathType Leaf)) {
                $script:missing.Add(($page.Name + ' -> ' + $relative))
            }
        }
    }
    # The Inspector UI opens this page and loads the Markdown at runtime.
    foreach ($known in @('inspector.html', 'changelog.html', 'CHANGELOG.md')) { Check-File $known }
    $bad = @($script:missing | Sort-Object -Unique)
    if ($bad.Count -gt 0) { throw ('Required Inspector assets not packaged: ' + ($bad -join ', ')) }
    $forbidden = @(Get-ChildItem -LiteralPath $stage -File -Recurse -Force | Where-Object {
        $_.Extension.ToLowerInvariant() -in @('.bat','.cmd','.ps1','.py','.sh','.zip') -or (Test-Junk $_)
    })
    if ($forbidden.Count -gt 0) { throw ('Local build or backup files were included: ' + (($forbidden | ForEach-Object Name) -join ', ')) }
}
function Create-And-Check-Zip([object]$manifest) {
    if (Test-Path -LiteralPath $zip -PathType Leaf) { Remove-Item -LiteralPath $zip -Force }
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $fileList = @(Get-ChildItem -LiteralPath $stage -File -Recurse -Force | Sort-Object FullName)
    if ($fileList.Count -lt 8) { throw 'Suspiciously small Inspector package.' }
    $fs = [System.IO.File]::Open($zip, [System.IO.FileMode]::CreateNew)
    try {
        $archive = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create, $false)
        try {
            $prefix = [System.IO.Path]::GetFullPath($stage).TrimEnd('\','/') + '\'
            foreach ($file in $fileList) {
                $full = [System.IO.Path]::GetFullPath($file.FullName)
                if (-not $full.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) { throw 'File outside stage.' }
                $entry = $full.Substring($prefix.Length).Replace('\', '/')
                [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $full, $entry, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
            }
        } finally { $archive.Dispose() }
    } finally { $fs.Dispose() }
    $archive = [System.IO.Compression.ZipFile]::OpenRead($zip)
    try {
        if ($archive.Entries.Count -ne $fileList.Count) { throw 'ZIP file-count verification failed.' }
        $names = @($archive.Entries | ForEach-Object FullName)
        if (@($names | Sort-Object -Unique).Count -ne $names.Count) { throw 'Duplicate ZIP entry names.' }
        if (@($names | Where-Object { $_.Contains('\') -or $_.StartsWith('/') -or $_ -match '(^|/)\.\.(/|$)' }).Count -gt 0) {
            throw 'Unsafe or invalid ZIP entry path.'
        }
        $entry = $archive.GetEntry('manifest.json')
        if (-not $entry) { throw 'Missing ZIP-root manifest.json.' }
        $reader = New-Object System.IO.StreamReader($entry.Open())
        try { $fromZip = $reader.ReadToEnd() | ConvertFrom-Json }
        finally { $reader.Dispose() }
        if ($fromZip.version -ne $version -or $fromZip.name -ne 'SpicyChat Inspector') { throw 'ZIP manifest identity/version mismatch.' }
        if ($target -eq 'firefox') {
            if ($fromZip.browser_specific_settings.gecko.id -ne 'spicychat-inspector@drache.uk') { throw 'Firefox AMO ID mismatch.' }
            if ($fromZip.background.service_worker -or @($fromZip.background.scripts).Count -lt 1) { throw 'Firefox ZIP background conversion failed.' }
            if ([version]$fromZip.browser_specific_settings.gecko_android.strict_min_version -lt [version]'142.0') { throw 'Firefox Android compatibility declaration missing.' }
        } else {
            if ($fromZip.background.service_worker -ne $worker) { throw 'Chrome worker changed.' }
            if ($fromZip.PSObject.Properties.Name -contains 'browser_specific_settings') { throw 'Firefox settings leaked into Chrome ZIP.' }
        }
    } finally { $archive.Dispose() }
    Write-Host ''
    Write-Host '============================================================'
    Write-Host (" {0} BUILD COMPLETE" -f $target.ToUpperInvariant()) -ForegroundColor Green
    Write-Host '============================================================'
    Write-Host ('ZIP   : ' + $zip)
    Write-Host ('Files : ' + $fileList.Count)
    Write-Host ('Size  : ' + [math]::Round((Get-Item -LiteralPath $zip).Length / 1KB, 1) + ' KB')
    Write-Host 'Source files were not modified.'
}
Write-Host '[2/5] Applying Firefox-only manifest changes...'
$manifest = Get-Content -LiteralPath $stageManifest -Raw | ConvertFrom-Json
$stagedWorker = Join-Path $stage ($worker -replace '/', '\')
$workerText = [System.IO.File]::ReadAllText($stagedWorker)
if ($workerText -match '\bimportScripts\s*\(') {
    throw 'Worker uses importScripts. Firefox script ordering needs a dedicated conversion before publishing; stopping rather than shipping a broken ZIP.'
}
$manifest.background = [pscustomobject]@{ scripts = @($worker) }
# Existing Firefox AMO listing ID (not the Chrome extension ID).
$gecko = [pscustomobject]@{
    id = 'spicychat-inspector@drache.uk'
    strict_min_version = '142.0'
    data_collection_permissions = [pscustomobject]@{ required = @('none') }
}
# This same Firefox event-page build is intended for desktop and Android.
# gecko_android is necessary for AMO to list the extension on Firefox Android;
# merely giving the desktop gecko ID is not sufficient.
$geckoAndroid = [pscustomobject]@{ strict_min_version = '142.0' }
$manifest | Add-Member -NotePropertyName browser_specific_settings -NotePropertyValue ([pscustomobject]@{ gecko = $gecko; gecko_android = $geckoAndroid }) -Force
if ($manifest.PSObject.Properties.Name -contains 'version_name') { $manifest.PSObject.Properties.Remove('version_name') }
[System.IO.File]::WriteAllText($stageManifest, ($manifest | ConvertTo-Json -Depth 100), $utf8NoBom)

Write-Host '[3/5] Applying targeted Firefox attribution fixes...'
function Replace-Staged([string]$relative, [string]$old, [string]$new) {
    $path = Join-Path $stage $relative
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing expected Inspector runtime: $relative" }
    $txt = [System.IO.File]::ReadAllText($path)
    if ($txt.Contains($old)) {
        $txt = $txt.Replace($old, $new)
        [System.IO.File]::WriteAllText($path, $txt, $utf8NoBom)
        Write-Host ('      Patched ' + $relative)
    } elseif ($txt.Contains($new)) {
        Write-Host ('      Already compatible: ' + $relative)
    } else {
        Write-Host ('      Pattern no longer used; review on future Inspector releases: ' + $relative) -ForegroundColor Yellow
    }
}
# Firefox extension URLs are moz-extension://, not chrome-extension://.
# Preserve the original diagnostics logic and only broaden scheme detection.
Replace-Staged 'background.js' "if (raw.startsWith('chrome-extension://'))" 'if (/^(?:chrome|moz)-extension:\/\//i.test(raw))'
Replace-Staged 'content.js' 'if (/chrome-extension:\/\//i.test(stack))' 'if (/(?:chrome|moz)-extension:\/\//i.test(stack))'
Replace-Staged 'content.js' 'if (/^chrome-extension:\/\//i.test(src))' 'if (/^(?:chrome|moz)-extension:\/\//i.test(src))'
Replace-Staged 'content.js' 'src.includes(`chrome-extension://${chrome.runtime.id}/`)' "src.startsWith(chrome.runtime.getURL(''))"
# Firefox's moz-extension host is not the Chrome Web Store ID. Keep the
# existing QoL-confirmation logic; do not guess or fabricate Firefox host IDs.

Write-Host '[4/5] Checking runtime assets and Firefox manifest...'
$manifest = Get-Content -LiteralPath $stageManifest -Raw | ConvertFrom-Json
if (-not $manifest.background.scripts -or $manifest.background.service_worker) { throw 'Firefox background manifest is invalid.' }
if ($manifest.browser_specific_settings.gecko.id -ne 'spicychat-inspector@drache.uk') { throw 'Wrong Firefox add-on ID.' }
if ([version]$manifest.browser_specific_settings.gecko.strict_min_version -lt [version]'142.0') { throw 'Firefox 142+ minimum required for data collection declaration.' }
if (-not $manifest.browser_specific_settings.gecko_android -or [version]$manifest.browser_specific_settings.gecko_android.strict_min_version -lt [version]'142.0') { throw 'Firefox Android manifest compatibility declaration missing.' }
if (@($manifest.browser_specific_settings.gecko.data_collection_permissions.required) -notcontains 'none') {
    throw 'Firefox data collection declaration missing.'
}
Verify-PackageFiles $manifest
Write-Host '[5/5] Creating and verifying Firefox AMO ZIP...'
Create-And-Check-Zip $manifest
# The ZIP has already been verified. Do not leave a stale unpacked build next
# to the source; Brave users should load the project root, not this temp stage.
if (Test-Path -LiteralPath $stage -PathType Container) {
    Remove-Item -LiteralPath $stage -Recurse -Force
}
Write-Host 'Temporary stage removed after successful ZIP verification.' 
