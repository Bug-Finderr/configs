# Builds a Smooth release with smooth.patch, made for the version below, and prints the path of the program.
param([string]$Version = '0.7.2')
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
trap { [Console]::Error.WriteLine("Smooth $Version cannot be built with smooth.patch: $_"); exit 1 }

$src = Join-Path ([IO.Path]::GetTempPath()) "smooth-$Version"
if (Test-Path $src) { Remove-Item $src -Recurse -Force }
git clone -q --depth 1 -b "v$Version" -c core.autocrlf=false -c advice.detachedHead=false https://github.com/fursonek/smooth $src
# Git needs the files the patch was made from to fit it to another version.
git -C $src fetch -q --depth 1 origin tag v0.7.2
git -C $src apply --3way "$PSScriptRoot\smooth.patch"
Push-Location $src # cargo reads the flags in its .cargo folder only from there
cargo build -q --release --locked --target-dir target
Pop-Location
Copy-Item "$src\target\release\smooth.exe" "$src.exe" -Force
Remove-Item $src -Recurse -Force
"$src.exe"
