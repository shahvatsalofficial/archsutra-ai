# Bring existing architecture rules with you

You already wrote rules in dependency-cruiser, import-linter, or ArchUnit. `import-rules` copies the ones that are a plain "this folder must not import that folder" rule. It tells you, in the same output, which rules it left behind and why.

The command reads the files as text. It does not run the JavaScript, Python, or Java. It does not phone home.

Imported folder rules become architecture rules as code: they live in your repository and run in CI.

## Copy the rules

From the project root:

```bash
npx --yes archsutra-ai@0.8.9 import-rules . --dry-run
```

Read the "Copied" and "Not copied" lists. When the list looks right, run the same command without `--dry-run`. That writes `.archsutra/config.json`. The next `audit` reports a crossed boundary as `AS-FIT-001`.

A dependency-cruiser rule like this is copied:

```json
{
  "name": "not-to-test",
  "from": { "path": "^src" },
  "to": { "path": "^test" }
}
```

That becomes "src must not import test".

## What is not copied

These stay in the original tool. The command names each one.

- A path that is a real regular expression, such as `^src/[^/]+`.
- A rule that calls a function. The JavaScript file is not run, so the function's result is unknown.
- import-linter contract types other than `forbidden`, `independence`, and `layers`.
- An ArchUnit `onlyDependOn` rule. That is an allow-list. ArchSutra stores forbidden pairs.
- A cycle budget, if `.archsutra/config.json` already has one. The existing number is kept.

An import-linter module `sample.domain` is stored as the folder `sample/domain`. Dots become slashes. That matches the usual folder layout. If your folders use a different shape, edit the config after the copy.

## Where the files are read

Only in the project directory you pass:

- `.dependency-cruiser.json`, or else `.dependency-cruiser.cjs` / `.dependency-cruiser.js`
- `.importlinter`, or else `setup.cfg` when it has `[importlinter:contract:*]`
- `archunit-rules.txt` lines shaped `forbidden <from> <to>`
- Java files whose name ends in `ArchTest.java` or `ArchitectureTest.java`

A workflow you can copy is `examples/import-rules.yml`. This repository's CI runs the same command on `fixtures/foreign-rules` with `--dry-run`.
