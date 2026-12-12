# Windows PowerShell 5.1+; changes no user/machine execution policy.
[CmdletBinding()]
param([switch]$SmokeTest)
$ErrorActionPreference = 'Stop'
try {
    foreach ($tool in @('node', 'npm.cmd', 'java')) {
        if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
            throw "Missing $tool. Install Node.js 24 (includes npm) and Java JDK 21 or newer, add them to PATH, then open a new PowerShell window."
        }
    }
    $version = & node --version
    if ($LASTEXITCODE -ne 0 -or $version -notmatch '^v24\.') {
        throw "Found Node $version. Node.js 24.13.0 is supported; use Node 24 to match the Functions package."
    }
    # Java prints its version to stderr; capture it without PS 5.1 NativeCommandError.
    $javaProcess = New-Object System.Diagnostics.Process
    $javaProcess.StartInfo.FileName = (Get-Command java).Source
    $javaProcess.StartInfo.Arguments = '-version'
    $javaProcess.StartInfo.UseShellExecute = $false
    $javaProcess.StartInfo.RedirectStandardError = $true
    $javaProcess.StartInfo.CreateNoWindow = $true
    [void]$javaProcess.Start()
    $javaVersion = $javaProcess.StandardError.ReadToEnd()
    $javaProcess.WaitForExit()
    $javaExit = $javaProcess.ExitCode
    $javaProcess.Dispose()
    if ($javaExit -ne 0 -or $javaVersion -notmatch 'version "\d+') {
        throw 'Could not read the Java version. Verify java -version in a new PowerShell window.'
    }
    [void]($javaVersion -match 'version "(\d+)')
    if ([int]$Matches[1] -lt 21) {
        throw 'Java JDK 21 or newer must be on PATH. Verify java -version in a new PowerShell window.'
    }
    $projectRoot = Split-Path -Parent $PSScriptRoot
    if ($SmokeTest) {
        & node (Join-Path $projectRoot 'scripts/local-demo.mjs') --smoke
    } else {
        & node (Join-Path $projectRoot 'scripts/local-demo.mjs')
    }
    exit $LASTEXITCODE
} catch {
    Write-Host "Local demo could not start: $_" -ForegroundColor Red
    exit 1
}
