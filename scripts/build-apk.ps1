<#
  Builds the PolicyDesk Android app (an installable APK) on this PC with free tools only:
  Java 17 (Eclipse Temurin) and Google's Android SDK. No Expo account and no Play Store.

  Run from the policydesk folder:
      powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1

  First run: downloads the tools and build libraries (about 5 GB) and takes about an hour.
  Later runs: about 10 minutes, or up to an hour after app.json, the icons or the libraries change.
  The APK is written to policydesk\builds\.

  Everything else lives in C:\pdbuild (tools, a build copy of the app, the signing key). The short path matters:
  Android's C++ build steps fail on long Windows paths, and the project folder is on OneDrive, which should not
  sync thousands of build files.

  Options:  -Clean       regenerate the Android project from app.json (done automatically when it changes)
            -BuildRoot   another work folder (keep it short, outside OneDrive)
#>
param([string]$BuildRoot = 'C:\pdbuild', [switch]$Clean)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Invoke-WebRequest is very slow with its progress bar
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Project = Split-Path -Parent $PSScriptRoot
$Mobile  = Join-Path $Project 'apps\mobile'
$Tools   = Join-Path $BuildRoot 'tools'
$Jdk     = Join-Path $Tools 'jdk17'
$Sdk     = Join-Path $Tools 'android-sdk'
$App     = Join-Path $BuildRoot 'app'
$Keys    = Join-Path $BuildRoot 'keys'
$Out     = Join-Path $Project 'builds'
$started = Get-Date

function Step([string]$t) { Write-Host ''; Write-Host "== $t" -ForegroundColor Cyan }

# Runs a program and stops the script if it fails. Programs such as Gradle write normal progress to stderr,
# which Windows PowerShell would otherwise turn into errors, so errors are judged by the exit code only.
function Invoke-Tool([string]$Exe, [string[]]$ArgList, [string]$What) {
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { & $Exe @ArgList | Out-Host } finally { $ErrorActionPreference = $old }
  if ($LASTEXITCODE -ne 0) { throw "$What failed (exit code $LASTEXITCODE). The messages above say why." }
}

function Get-Download([string]$Url, [string]$File, [string]$Algorithm, [string]$Expected) {
  if ((Test-Path $File) -and (Get-FileHash -Path $File -Algorithm $Algorithm).Hash -eq $Expected.ToUpper()) { return } # from an interrupted run
  Invoke-WebRequest -Uri $Url -OutFile $File -UseBasicParsing
  $actual = (Get-FileHash -Path $File -Algorithm $Algorithm).Hash
  if ($actual -ne $Expected.ToUpper()) { Remove-Item $File -Force; throw "The download of $Url is damaged (checksum does not match). Run the script again." }
}

function Expand-Into([string]$Zip, [string]$Target) {
  $tmp = Join-Path $Tools 'unpack-tmp'
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
  New-Item -ItemType Directory -Path $tmp | Out-Null
  # Windows' own tar (fast, reads zip files); a "tar" from Git earlier on the PATH would misread "C:" paths
  $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
  if (Test-Path $tar) { Invoke-Tool $tar @('-xf', $Zip, '-C', $tmp) 'Unpacking' }
  else { Expand-Archive -Path $Zip -DestinationPath $tmp -Force }
  $inner = Get-ChildItem $tmp -Directory | Select-Object -First 1
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Target) | Out-Null
  Move-Item $inner.FullName $Target
  Remove-Item -Recurse -Force $tmp, $Zip
}

New-Item -ItemType Directory -Force -Path $Tools, $Keys, $Out | Out-Null

# ---------------------------------------------------------------- 1. Java 17
if (-not (Test-Path "$Jdk\bin\java.exe")) {
  Step 'Downloading Java 17 (Eclipse Temurin, about 190 MB)'
  $pkg = (Invoke-RestMethod 'https://api.adoptium.net/v3/assets/latest/17/hotspot?os=windows&architecture=x64&image_type=jdk&vendor=eclipse')[0].binary.package
  $zip = Join-Path $Tools $pkg.name
  Get-Download $pkg.link $zip 'SHA256' $pkg.checksum
  Expand-Into $zip $Jdk
}

# ---------------------------------------------------------------- 2. Android SDK command-line tools
$sdkmanager = "$Sdk\cmdline-tools\latest\bin\sdkmanager.bat"
if (-not (Test-Path $sdkmanager)) {
  Step 'Downloading Android SDK command-line tools (about 150 MB)'
  $base = 'https://dl.google.com/android/repository/'
  [xml]$repo = (Invoke-WebRequest -Uri ($base + 'repository2-3.xml') -UseBasicParsing).Content
  $node = $repo.SelectSingleNode("//*[local-name()='remotePackage'][@path='cmdline-tools;latest']")
  $arch = $node.SelectNodes(".//*[local-name()='archive']") | Where-Object { $_.SelectSingleNode("*[local-name()='host-os']").InnerText -eq 'windows' } | Select-Object -First 1
  $file = $arch.SelectSingleNode("*[local-name()='complete']/*[local-name()='url']").InnerText
  $sha1 = $arch.SelectSingleNode("*[local-name()='complete']/*[local-name()='checksum']").InnerText
  $zip = Join-Path $Tools $file
  Get-Download ($base + $file) $zip 'SHA1' $sha1
  Expand-Into $zip "$Sdk\cmdline-tools\latest"
}

$env:JAVA_HOME = $Jdk
$env:ANDROID_HOME = $Sdk
$env:ANDROID_SDK_ROOT = $Sdk
$env:Path = "$Jdk\bin;$Sdk\platform-tools;$env:Path"
# Many home and office networks in India have no working IPv6; Java then waits on IPv6 and times out.
$env:JAVA_TOOL_OPTIONS = '-Djava.net.preferIPv4Stack=true'

if (-not (Test-Path "$Sdk\platform-tools")) {
  Step "Accepting the Android SDK licences and installing platform tools"
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { (1..40 | ForEach-Object { 'y' }) | & $sdkmanager --licenses | Out-Null } finally { $ErrorActionPreference = $old }
  Invoke-Tool $sdkmanager @('platform-tools') 'Installing platform tools'
  # The Android build downloads the exact SDK platform, build tools, NDK and CMake it needs on first use.
}

# ---------------------------------------------------------------- 3. A build copy of the app (outside OneDrive)
Step 'Copying the app to the build folder'
New-Item -ItemType Directory -Force -Path $App | Out-Null
# /MIR mirrors the source; the excluded folders (installed libraries, the generated Android project) stay
& robocopy.exe $Mobile $App /MIR /XD node_modules android ios .expo dist /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "Copying the app failed (robocopy code $LASTEXITCODE)." }

$envFile = Join-Path $App '.env'
$hasServer = (Test-Path $envFile) -and -not (Select-String -Path $envFile -Pattern 'YOUR-PROJECT' -Quiet) -and (Select-String -Path $envFile -Pattern '^EXPO_PUBLIC_SUPABASE_URL=https://' -Quiet)
if (-not $hasServer) {
  Write-Host 'No Supabase settings in apps\mobile\.env yet: this APK will open on a "no server address" message.' -ForegroundColor Yellow
  Write-Host 'Run "node scripts/setup.mjs" first for a working app, then build again.' -ForegroundColor Yellow
}

$lockHash = (Get-FileHash "$App\package-lock.json").Hash
$lockMark = Join-Path $BuildRoot 'installed.sha'
if (-not (Test-Path "$App\node_modules") -or ((Get-Content $lockMark -ErrorAction SilentlyContinue) -ne $lockHash)) {
  Step 'Installing the app libraries (npm ci)'
  Push-Location $App
  try { Invoke-Tool 'npm.cmd' @('ci', '--no-audit', '--no-fund') 'Installing libraries' } finally { Pop-Location }
  Set-Content -Path $lockMark -Value $lockHash
}

# ---------------------------------------------------------------- 4. The Android project (from app.json)
$configFiles = @("$App\app.json", "$App\package.json") + (Get-ChildItem "$App\assets" -File -Recurse | ForEach-Object FullName)
$configHash = ($configFiles | ForEach-Object { (Get-FileHash $_).Hash }) -join ''
$configMark = Join-Path $BuildRoot 'prebuild.sha'
if ($Clean -or -not (Test-Path "$App\android\gradlew.bat") -or ((Get-Content $configMark -ErrorAction SilentlyContinue) -ne $configHash)) {
  Step 'Generating the Android project (expo prebuild)'
  $env:CI = '1'
  Push-Location $App
  try { Invoke-Tool 'npx.cmd' @('expo', 'prebuild', '--platform', 'android', '--clean', '--no-install') 'Generating the Android project' } finally { Pop-Location }
  Set-Content -Path $configMark -Value $configHash
}
Set-Content -Path "$App\android\local.properties" -Value ('sdk.dir=' + ($Sdk -replace '\\', '\\')) -Encoding ascii
# give slow connections 2 minutes (instead of 10 seconds) to download Gradle itself
$wrapper = "$App\android\gradle\wrapper\gradle-wrapper.properties"
(Get-Content $wrapper) -replace '^networkTimeout=\d+', 'networkTimeout=120000' | Set-Content -Path $wrapper -Encoding ascii
# Windows stops at 260 characters in a file path. The native part of the build names some files after their
# full source path (over 300 characters); CMake swaps the long folder part for a short hash when given a limit.
$appGradle = "$App\android\app\build.gradle"
$gradleText = [IO.File]::ReadAllText($appGradle)
if ($gradleText -notmatch 'CMAKE_OBJECT_PATH_MAX') {
  $line = "defaultConfig {`n        externalNativeBuild { cmake { arguments '-DCMAKE_OBJECT_PATH_MAX=240' } }"
  $gradleText = ([regex]'defaultConfig \{').Replace($gradleText, $line, 1)
  [IO.File]::WriteAllText($appGradle, $gradleText)
}

# The Android build does not notice a changed .env (the server address) and would reuse the old JavaScript
# bundle, so drop that bundle whenever .env changes.
$envHash = if (Test-Path $envFile) { (Get-FileHash $envFile).Hash } else { 'none' }
$envMark = Join-Path $BuildRoot 'env.sha'
if ((Get-Content $envMark -ErrorAction SilentlyContinue) -ne $envHash) {
  foreach ($kind in 'assets', 'res', 'sourcemaps') {
    $oldBundle = "$App\android\app\build\generated\$kind\react\release"
    if (Test-Path $oldBundle) { Remove-Item -Recurse -Force $oldBundle }
  }
}

# ---------------------------------------------------------------- 5. Build
Step 'Building the APK (the first time this downloads build libraries and takes a while)'
Push-Location "$App\android"
try {
  # phones only (32- and 64-bit ARM): leaves out emulator code and keeps the APK small
  Invoke-Tool '.\gradlew.bat' @('assembleRelease', '-PreactNativeArchitectures=armeabi-v7a,arm64-v8a', '--console=plain') 'The Android build'
} finally { Pop-Location }
$built = "$App\android\app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path $built)) { throw "The build finished but $built is missing." }
Set-Content -Path $envMark -Value $envHash

# ---------------------------------------------------------------- 6. Sign with this project's own key
# Every later APK must be signed with the same key, or phones refuse it as an update. Back up the keys folder.
$ks = Join-Path $Keys 'policydesk-release.jks'
$pwFile = Join-Path $Keys 'keystore-password.txt'
if (-not (Test-Path $ks)) {
  Step 'Creating the signing key (once)'
  $bytes = New-Object byte[] 24
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $pw = ([Convert]::ToBase64String($bytes)) -replace '[+/=]', 'x'
  [IO.File]::WriteAllText($pwFile, $pw)
  Invoke-Tool "$Jdk\bin\keytool.exe" @('-genkeypair', '-keystore', $ks, '-alias', 'policydesk', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-storepass', $pw, '-keypass', $pw, '-dname', 'CN=PolicyDesk, O=PolicyDesk, C=IN') 'Creating the signing key'
}
$buildTools = Get-ChildItem "$Sdk\build-tools" -Directory | Sort-Object { [version](($_.Name -split '-')[0]) } | Select-Object -Last 1
$apksigner = Join-Path $buildTools.FullName 'apksigner.bat'
$version = (Get-Content "$Mobile\app.json" -Raw | ConvertFrom-Json).expo.version
$name = 'PolicyDesk-' + $version + $(if ($hasServer) { '' } else { '-NO-SERVER' }) + '.apk'
$final = Join-Path $Out $name
Step 'Signing'
Invoke-Tool $apksigner @('sign', '--ks', $ks, '--ks-key-alias', 'policydesk', '--ks-pass', "file:$pwFile", '--out', $final, $built) 'Signing'
Invoke-Tool $apksigner @('verify', $final) 'Checking the signature'
Remove-Item "$final.idsig" -ErrorAction SilentlyContinue

$mb = [math]::Round((Get-Item $final).Length / 1MB, 1)
$min = [math]::Round(((Get-Date) - $started).TotalMinutes, 1)
Write-Host ''
Write-Host "Done in $min minutes: $final ($mb MB)" -ForegroundColor Green
Write-Host "Back up $Keys (the signing key and its password) somewhere private: updates need the same key." -ForegroundColor Yellow
