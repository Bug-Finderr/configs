# Builds a Smooth release with smooth.patch and prints the path of the program.
param([string]$Version = (Invoke-RestMethod https://api.github.com/repos/fursonek/smooth/releases/latest).tag_name.TrimStart('v'))
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$src = Join-Path ([IO.Path]::GetTempPath()) "smooth-$Version"
if (Test-Path $src) { Remove-Item $src -Recurse -Force }
git clone -q --depth 1 -b "v$Version" -c core.autocrlf=false -c advice.detachedHead=false https://github.com/fursonek/smooth $src
git -C $src apply "$PSScriptRoot\smooth.patch"
cargo build -q --release --locked --manifest-path "$src\Cargo.toml" --target-dir "$src\target"
Copy-Item "$src\target\release\smooth.exe" "$src.exe" -Force
Remove-Item $src -Recurse -Force
"$src.exe"
