# Convenience for the preview cluster created on this Windows workstation.
param([ValidateSet("start","stop","status")][string]$Action = "start")
$ErrorActionPreference = "Stop"
$base = Join-Path $PSScriptRoot "../.local"
$bin = Join-Path $base "node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe"
$data = Join-Path $base "data"
if (!(Test-Path -LiteralPath $bin) -or !(Test-Path -LiteralPath "$data/PG_VERSION")) {
    throw "Preview database missing. Follow the PostgreSQL setup in README.md."
}
if ($Action -eq "start") {
    & $bin -D $data status
    if ($LASTEXITCODE -eq 0) { exit 0 }
    & $bin -D $data -l "$base/postgres.log" -o "-p 55432 -h 127.0.0.1" start
} else {
    & $bin -D $data $Action
}
exit $LASTEXITCODE