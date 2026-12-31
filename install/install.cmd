@echo off
rem Installs ArchSutra skills into the current project. Usage: install.cmd claude [--dry-run]
if "%~1"=="" (
  echo usage: install.cmd ^<claude^|cursor^|codex^|copilot^|gemini^> [--dry-run]
  exit /b 2
)
rem ARCHSUTRA_PACKAGE installs from a local tarball instead (used by the installer check).
if not defined ARCHSUTRA_PACKAGE set "ARCHSUTRA_PACKAGE=github:shahvatsalofficial/archsutra-ai"
call npx --yes "%ARCHSUTRA_PACKAGE%" install --host %1 --target . %2
exit /b %ERRORLEVEL%
