# Stage the verified product release as a separate portable package. Never run NSIS setup.
param(
    [Parameter(Mandatory=$true)][string]$Version,
    [Parameter(Mandatory=$true)][string]$Sha256,
    [Parameter(Mandatory=$true)][long]$Bytes
)
$ErrorActionPreference='Stop'
if($Version -cnotmatch '^(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})$' -or
    $Sha256 -cnotmatch '^[a-f0-9]{64}$' -or $Bytes -lt 1000000 -or $Bytes -gt 1073741824){throw 'Invalid upstream release identity'}
$name="Orbit-$Version.zip"
$publisher=$PSScriptRoot
if($env:GITHUB_REPOSITORY -cne 'jlc12three-ship-it/Orbit'){throw 'This publisher must run in the verified Orbit repository'}
$setup="Orbit-Setup-$Version.exe"
gh release download "v$Version" --repo 'jlc12three-ship-it/Orbit' --pattern $setup --dir .
if($LASTEXITCODE -ne 0 -or !(Test-Path $setup -PathType Leaf)){throw 'Verified Orbit installer unavailable'}
Move-Item -LiteralPath $setup -Destination OrbitSetup.exe
if($LASTEXITCODE -ne 0 -or (Get-Item OrbitSetup.exe).Length -ne $Bytes -or (Get-FileHash OrbitSetup.exe -Algorithm SHA256).Hash -ne $Sha256){throw 'Orbit installer digest or length mismatch'}
& 7z x -y '-oouter' OrbitSetup.exe
if($LASTEXITCODE){throw 'NSIS extraction failed'}
& 7z x -y '-oapp' 'outer\$PLUGINSDIR\app-64.7z'
if($LASTEXITCODE){throw 'Electron package extraction failed'}
if(!(Test-Path app\Orbit.exe -PathType Leaf) -or !(Test-Path app\resources\app.asar -PathType Leaf)){throw 'Orbit app layout changed'}
if((Get-Item app\Orbit.exe).Length -lt 1000000){throw 'Invalid Orbit executable'}
py -3 "$publisher\OrbitInspect.py" app\resources\app.asar $Version
if($LASTEXITCODE){throw 'Orbit ASAR identity mismatch'}
# The hub owns release activation and rollback; retain the actual app and remove only native update configuration.
if(Test-Path app\resources\app-update.yml){Remove-Item -LiteralPath app\resources\app-update.yml}
if(Test-Path 'app\Uninstall Orbit.exe'){throw 'Unexpected uninstaller in the portable tree'}
$tree=Get-ChildItem app -Recurse -Force
if($tree.Count -gt 65000 -or ($tree | Where-Object {$_.Attributes -band [IO.FileAttributes]::ReparsePoint})){throw 'Unexpected portable file tree'}
$files=$tree | Where-Object {!$_.PSIsContainer}
if(($files | Measure-Object Length -Sum).Sum -gt 5368709120 -or ($files | Where-Object {$_.Length -gt 2147483648})){throw 'Portable package exceeds hub extraction limits'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory("$PWD\app","$PWD\$name",[IO.Compression.CompressionLevel]::Optimal,$false)
if((Get-Item $name).Length -gt 1073741824){throw 'Portable ZIP exceeds supported download size'}
[IO.Compression.ZipFile]::ExtractToDirectory("$PWD\$name","$PWD\managed")
# Compare byte-for-byte before launching the exact archive that will be published.
foreach($file in @("Orbit.exe","resources\app.asar")){
    if((Get-FileHash "app\$file").Hash -ne (Get-FileHash "managed\$file").Hash){throw 'Portable archive changed app bytes'}
}
Push-Location managed
try {
    $profile=Join-Path $env:RUNNER_TEMP "Astropatch Orbit $Version"
    $start=[Diagnostics.ProcessStartInfo]::new()
    $start.FileName="$PWD\Orbit.exe"
    $start.WorkingDirectory="$PWD"
    $start.UseShellExecute=$false
    $start.Arguments="--user-data-dir=`"$profile`""
    foreach($key in @('ASTROPATCH_READ_TOKEN','GITHUB_TOKEN','GH_TOKEN')){$start.EnvironmentVariables.Remove($key)}
    $p=[Diagnostics.Process]::Start($start)
    for($i=0;$i -lt 120;$i++){
        Start-Sleep -Milliseconds 500
        $p.Refresh()
        if($p.HasExited){throw 'Orbit exited early'}
        if($p.MainWindowTitle -like 'Orbit*3D Viewer*' -and $p.Responding){break}
    }
    Start-Sleep -Seconds 8
    $p.Refresh()
    if($p.HasExited -or $p.MainWindowTitle -notlike 'Orbit*3D Viewer*' -or !$p.Responding -or !$p.MainWindowHandle){throw 'No responsive Orbit viewer'}
    Write-Host "PASS: Managed Orbit $Version viewer opened and responded"
    if(!$p.CloseMainWindow()){throw 'No closeable Orbit window'}
    if(!$p.WaitForExit(20000)){throw 'Viewer close timed out'}
    if($p.ExitCode -ne 0){throw "Exit $($p.ExitCode)"}
    Write-Host 'PASS: Normal viewer exit'
}finally{
    if($p -and !$p.HasExited){$p.Kill()}
    Pop-Location
}
$zipHash=(Get-FileHash $name -Algorithm SHA256).Hash.ToLowerInvariant()
"$zipHash  $name" | Set-Content "Orbit-$Version.SHA256SUMS.txt" -Encoding ascii
[ordered]@{format='orbit.managed.1';version=$Version;sourceTag="v$Version";sourceBytes=$Bytes;sourceSha256=$Sha256;file=$name;bytes=(Get-Item $name).Length;sha256=$zipHash} | ConvertTo-Json -Compress | Set-Content "Orbit-$Version.managed.json" -Encoding utf8
Get-FileHash $name

