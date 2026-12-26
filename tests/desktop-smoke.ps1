# Use a fresh local profile with no user work. Never attach to existing windows.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$root = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $root 'src-tauri\target\release\checkpoint.exe'
if (Get-Process -Name checkpoint -ErrorAction SilentlyContinue) { throw "Close Checkpoint before running this isolated test." }
$profileDir = Join-Path $root ('.tools\desktop-fixture-' + [guid]::NewGuid())
New-Item -Path $profileDir -ItemType Directory | Out-Null
$originalLocal = $env:LOCALAPPDATA
$originalWebView = $env:WEBVIEW2_USER_DATA_FOLDER
$originalArgs = $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS
function Find-CheckpointControl([int]$processId, [string]$name) {
    $predicate = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty,$name)
    for ($attempt = 0; $attempt -lt 90; $attempt++) {
        $fixture = Get-Process -Id $processId -ErrorAction SilentlyContinue
        if (!$fixture) { throw 'Test process exited early' }
        if ($fixture.MainWindowHandle -ne 0) {
            $window = [System.Windows.Automation.AutomationElement]::FromHandle($fixture.MainWindowHandle)
            $element = $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants,$predicate)
            if ($element) {return $element}
        }
        Start-Sleep -Milliseconds 750
    }
    throw "Control unavailable in test window: $name"
}
try {
    $env:LOCALAPPDATA = $profileDir
    $env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $profileDir 'WebView'
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--force-renderer-accessibility'
    foreach($round in 1,2){
        $timer = [Diagnostics.Stopwatch]::StartNew()
        $child = Start-Process -FilePath $exe -WindowStyle Hidden -PassThru
        try {
            if($round -eq 1){
                $skip = Find-CheckpointControl $child.Id 'Skip'
                $skip.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
            }
            $null = Find-CheckpointControl $child.Id 'Continue working'
            $timer.Stop()
            if (!(Test-Path (Join-Path $profileDir 'app.checkpoint.local\checkpoint.sqlite'))) { throw 'Fixture database missing' }
            $child.Refresh()
            $startCpu = $child.TotalProcessorTime.TotalMilliseconds
            $idleTime = [Diagnostics.Stopwatch]::StartNew()
            Start-Sleep -Milliseconds 4000
            $child.Refresh()
            $cpu = 100 * ($child.TotalProcessorTime.TotalMilliseconds - $startCpu) / $idleTime.ElapsedMilliseconds
            Write-Output ("Native host idle working set {0:N1} MiB, CPU {1:N2}% of one core (four-second sample, excludes WebView2 children)" -f ($child.WorkingSet64 / 1MB),$cpu)
            Write-Output "Round $round reached Home in $($timer.ElapsedMilliseconds) ms including UI Automation and test polling"
        } finally {
            $child.Refresh()
            if (!$child.HasExited) {
                # Close only the new WebView2 host window owned by this fixture.
                $window = [System.Windows.Automation.AutomationElement]::FromHandle($child.MainWindowHandle)
                $window.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern).Close()
                if (!$child.WaitForExit(20000)) {throw 'Close the isolated test window before continuing.'}
            }
        }
    }
} finally {
    $env:LOCALAPPDATA = $originalLocal
    $env:WEBVIEW2_USER_DATA_FOLDER = $originalWebView
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = $originalArgs
}
