#!/usr/bin/env sh
# Installs ArchSutra skills into the current project. Usage: ./install.sh <host> [--dry-run]
set -eu
host="${1:?usage: install.sh <claude|cursor|codex|copilot|gemini> [--dry-run]}"
shift || true
# ARCHSUTRA_PACKAGE installs from a local tarball instead (used by the installer check).
exec npx --yes "${ARCHSUTRA_PACKAGE:-github:shahvatsalofficial/archsutra-ai}" install --host "$host" --target . "$@"
