# Distribution

These files ship in the repository. They are not submissions to Homebrew core, Scoop's main bucket, winget, or a public container registry.

- Docker: `docker build -t archsutra .` then `docker run --rm archsutra audit .` The image is local. It is not pushed from this release.
- npm: `npm pack` writes a tarball you can install offline with `npm install ./archsutra-ai-0.7.0.tgz`.
- Node API: `import { runAudit, buildMap, loadConfig } from 'archsutra-ai'`.
- A single executable is not built. npm and Docker are the supported installs.
- Homebrew, Scoop, and winget manifests below are templates for a maintainer. They are not in the public taps.

## Homebrew

`packaging/homebrew/archsutra.rb` documents `npm install -g archsutra-ai@0.7.0`. It does not download a tarball whose checksum is not known yet.

## Scoop

`packaging/scoop/archsutra.json` points at the npm registry tarball URL. Fill `hash` from `npm pack` before you publish a bucket.

## winget

`packaging/winget/ArchSutra.ArchSutra.installer.yaml` is a draft. It is not submitted.
