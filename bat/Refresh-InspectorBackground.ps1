# Optional source maintenance helper. Run after changing a shared SCT module.
# The existing Chrome/Firefox build BATs do not need to call this for the
# supplied patch; background.js already contains the correct generated block.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$path = Join-Path $root 'background.js'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$source = [IO.File]::ReadAllText($path, $utf8)
$begin = '// BEGIN GENERATED SCT BACKGROUND MODULES'
$end = '// END GENERATED SCT BACKGROUND MODULES'
$startIndex = $source.IndexOf($begin, [StringComparison]::Ordinal)
$endIndex = $source.IndexOf($end, [StringComparison]::Ordinal)
if ($startIndex -ne 0 -or $endIndex -lt $begin.Length -or $source.LastIndexOf($begin, [StringComparison]::Ordinal) -ne $startIndex -or $source.LastIndexOf($end, [StringComparison]::Ordinal) -ne $endIndex) {
    throw 'Expected exactly one generated SCT background block at the beginning of background.js.'
}
$modules = @('sct-core.js','sct-store.js','sct-transport.js','sct-direct.js','sct-worker.js')
$block = $begin + "`n// Static bundle for Chromium workers and Firefox event pages.`n// Refresh after changing SCT modules: bat\Refresh-InspectorBackground.ps1`n"
foreach ($name in $modules) {
    $text = [IO.File]::ReadAllText((Join-Path $root $name), $utf8).TrimEnd([char[]]"`r`n")
    $block += "`n// $name`n" + $text + "`n;`n"
}
$block += $end
$result = $block + $source.Substring($endIndex + $end.Length)
if ($result -ceq $source) {
    Write-Host 'Inspector SCT background bundle is already current.'
} else {
    [IO.File]::WriteAllText($path, $result, $utf8)
    Write-Host 'Inspector SCT background bundle refreshed.'
}
