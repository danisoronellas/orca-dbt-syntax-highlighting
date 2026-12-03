# Contributing

This guide tells you how to change the grammars, update the keyword lists and add tests.

## Requirements

- Node.js (the tests run on Node.js 26)
- [pre-commit](https://pre-commit.com)
- Orca 1.4.246 or later, with the `orca` command

## Files

| File | Content |
| --- | --- |
| `scripts/build.mjs` | The grammar source. It writes the files in `syntaxes/`. |
| `scripts/reference/*.json` | The official reserved words and data types of each warehouse, with the source URLs |
| `scripts/not-colored.json` | The official words that do not get a color, because they are common column names |
| `syntaxes/*.tmLanguage.json` | The generated grammars. Do not edit these files. |
| `syntaxes/*.language-configuration.json` | Comments, brackets and auto-closing pairs |
| `orca-plugin.json` | The plugin manifest |
| `images/` | The icon, cover and screenshots for the Orca plugin catalog |
| `test/grammar.test.mjs` | The tests |
| `test/fixtures/` | The files that the tests tokenize |

## Change a grammar

1. Install the test tools: `npm install`
2. Install the Git hooks: `pre-commit install`
3. Edit `scripts/build.mjs`.
4. Build the grammars and run the tests: `npm test`
5. Load the folder into Orca: `orca plugin dev load .`
6. Open a `.sql` or `.yml` file in Orca and look at the colors.
7. After each change, run `npm test` again, then reload the plugin: `orca plugin dev reload`
8. Validate the plugin: `orca plugin validate .`

If a file was open before the reload, close it and open it again. Orca keeps the old grammar for open files.

## Update a keyword list

1. Open the official documentation of the warehouse. Use only official pages or the official source repository.
2. Update `scripts/reference/<warehouse>.json`. Keep the `sources` URLs current.
3. Run `npm test`. The test `official words: <warehouse>` makes sure that each reserved word and type gets a color.

If a new word is a common column name and at most 2 warehouses reserve it, add it to `scripts/not-colored.json`.

The lists contain only reserved words. Non-reserved keywords stay out, because many of them are column names.

## Add a test

1. Add the SQL or YAML to a file in `test/fixtures/`. For a new warehouse, add `test/fixtures/warehouses/<warehouse>.sql`.
2. End each fixture with a comment line, for example `-- end of fixture`. The tests make sure that no rule stays open to this line.
3. Add the checks to `test/grammar.test.mjs`. Use `is(lines, needle, scope)` and `isNot(lines, needle, scope)`.

A `»` in a needle marks the character to examine. For example, `'type: »date'` examines the value `date`, not the key.

The tests tokenize the fixtures with `vscode-textmate` and `vscode-oniguruma`. These are the TextMate engine and the regular expression library that VS Code uses.

## Scope names

Orca maps TextMate scopes to editor colors by prefix. Use these scopes:

| Item | Scope |
| --- | --- |
| YAML keys | `entity.name.tag` |
| dbt built-ins | `support.variable` |
| Jinja delimiters `{{ }}` and `{% %}` | `keyword.other.delimiter.*.jinja` |
| Jinja filters | `entity.name.type.filter.jinja` |
| SQL and Jinja keywords | `keyword.*` |
| SQL types | `storage.type` |
| SQL functions | `support.function` |

The Jinja scope names are the same as in the Better Jinja grammar. Thus Jinja themes color dbt files the same way as `.j2` templates.

## Git hooks

The pre-commit hooks run on each commit:

- JSON syntax, merge conflict markers, large files, end of files and trailing spaces
- gitleaks, which finds secrets
- A check that `syntaxes/` matches `scripts/build.mjs`
- `npm test` and `orca plugin validate .`
- A check of the commit message: it must follow [Conventional Commits](https://www.conventionalcommits.org), for example `feat(sql): add Trino types`

To run all hooks on all files: `pre-commit run --all-files`

GitHub Actions (`.github/workflows/test.yml`) runs `npm test` and the `syntaxes/` check on each push to `main` and on each pull request. It cannot run `orca plugin validate .`, because Orca is not available in GitHub Actions.

## Release

GitHub Actions creates the tag and the GitHub Release. You only change the version.

1. In `orca-plugin.json`, set `version` to the new version, for example `0.2.0`. Use the `X.Y.Z` format.
2. Commit the change, for example with the message `chore: release 0.2.0`.
3. Push the commit to `main`.
4. Make sure that the `release` workflow passes. It runs the tests first. Then it creates the tag `v0.2.0` and a GitHub Release with notes from the commit messages.

The `release` workflow (`.github/workflows/release.yml`) starts when a push to `main` changes `orca-plugin.json`. If the version did not change or the tag exists, it does nothing.

To release the current version by hand, open **Actions → release** on GitHub and click **Run workflow** on `main`. Use this for the first release, `v0.1.0`, because its version never changes. If the tag exists, the workflow does nothing.

Orca installs the newest `vX.Y.Z` tag. Thus users get the new version only after the `release` workflow creates the tag.

## Before you open a pull request

1. Run `pre-commit run --all-files`. All hooks must pass.
2. In the description, write which syntax the change affects (dbt SQL or dbt YAML).
