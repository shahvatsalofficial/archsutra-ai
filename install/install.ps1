# Installs ArchSutra skills into the current project.
# Usage: .\install.ps1 -HostName claude [-DryRun]
param(
  [Parameter(Mandatory = $true)][ValidateSet('claude', 'cursor', 'codex', 'copilot', 'gemini')][string]$HostName,
  [switch]$DryRun
)
# ARCHSUTRA_PACKAGE installs from a local tarball instead (used by the installer check).
$Package = if ($env:ARCHSUTRA_PACKAGE) { $env:ARCHSUTRA_PACKAGE } else { 'github:shahvatsalofficial/archsutra-ai' }
$NpxArgs = @('--yes', $Package, 'install', '--host', $HostName, '--target', '.')
if ($DryRun) { $NpxArgs += '--dry-run' }
& npx @NpxArgs
exit $LASTEXITCODE
