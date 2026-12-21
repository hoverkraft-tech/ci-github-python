# Development

Install Node.js from `.node-version`, npm, uv and a supported Python runtime, and Docker.
Node.js and the development-only `yaml` dependency exercise the actual inline
Actions configuration scripts. Lint and test actions use common `prepare-ci-reports` for fresh-file validation,
execution identity and retention. Native parsers and publication live only in common.

```sh
make setup
make deps-audit
make test
make lint-fixture
make test-fixture
make lint
```

Use a private disk-backed temporary directory or the managed scratch wrapper
for local tests. Keep caches under ignored `.cache/` and clean disposable files
after use. `make ci` runs checks without automatically fixing source.

## Dev container

Open the repository with Visual Studio Code's "Dev Containers: Reopen in Container" command
or create a GitHub Codespace. The [configuration](../../.devcontainer/devcontainer.json)
provides Node.js, uv and the Python runtime selected by the fixture, GitHub CLI with `gh act`,
and Docker-in-Docker for `make lint` and `make docs`.
Nested Docker requires a host that supports privileged containers.

The container runs development commands as `vscode` and waits for `make setup`
to install dependencies before attaching. Run `make ci` in its terminal to execute
the repository checks. Setup uses the fixture's `.python-version` and `uv.lock`.
Visual Studio Code uses the resulting fixture virtual environment, with Black
and Ruff extensions.

The container uses the Microsoft Debian base image directly and installs tools
through Dev Container features. Dependabot maintains the features and their
[lockfile](../../.devcontainer/devcontainer-lock.json). Feature defaults select
tool versions when rebuilding. Rebuild after changing the configuration or lockfile.

## Coverage

The [workflow suites](../../tests/workflows) execute the inline scripts for CI
and release preparation. The [package suites](../../actions/package) check
artifact ownership, tag retries and upload arguments with a local uv stub.
Action contract tests live beside each action as `action.test.cjs`, including
[setup](../../actions/setup-python/action.test.cjs),
[lint](../../actions/lint/action.test.cjs) and [test](../../actions/test/action.test.cjs).
They run the action scripts from the adjacent metadata and source files to
check quoting, failure propagation, setup preconditions and artifact selection.

Each test package owns its npm manifest and lockfile. Run `make test` for
all packages or `npm --prefix actions/lint run test:watch` for one action.
Use `npm --prefix tests/workflows test` for the reusable workflows.

`__checks.yml` calls [Node.js CI](https://github.com/hoverkraft-tech/ci-github-nodejs/blob/5.0.1/.github/workflows/continuous-integration.md)
for each test package. The first job handles JavaScript CodeQL and repository-wide
dependency review. Add new test packages to that matrix. Set `coverage: true` on
entries that test JavaScript source files. Make discovers packages from their
manifests and `make deps-audit` checks each lockfile.

Each `__test-action-*.yml` workflow exercises one action on a GitHub runner.
`__test-workflow-continuous-integration.yml` tests the public workflow with real
fixture versions and with checks disabled. It downloads the tested wheel and
source distribution by artifact ID. The verification and publication suites use
this same artifact to reject a mismatched tag and run a real `uv publish --dry-run`
with read-only permissions. `__shared-ci.yml` publishes reports once and checks
completion.
These GitHub runner/artifact boundaries cannot be covered by local unit tests.
The fixture is deliberately small; it validates action wiring rather than the
language's arithmetic implementation.

Super-Linter uses Black for formatting. The dedicated lint action runs Black,
Ruff and strict mypy with the [fixture configuration](../../tests/python-project/pyproject.toml).

## Documentation

Edit action metadata or workflow header comments, then run `make docs`.
CI Dokumentor refreshes the marked sections of `README.md` and the action and
public workflow guides. It reads the Overview from the repository's About
description. Set `GITHUB_TOKEN` when authentication is required or anonymous
API limits are reached.

Keep manual content outside the markers in `README.md`. Never edit generated guides
by hand. Put usage instructions in action descriptions and workflow header
comments so `make docs` preserves them. Contributor procedures belong here.

## Maintenance and releases

External actions and reusable workflows are pinned to full commit SHAs with
the exact matching release tag in an inline comment. Verify each tag resolves
to its pinned commit before changing either value. Dependabot updates actions,
Docker, npm validation dependencies and the language fixture. Renovate updates
embedded tool versions and the Node version file. Release changes use Conventional
Commits and the shared `ci-github-publish` preparation, planning, creation and
documentation workflows. Internal workflow filenames retain the `__` prefix.

Main CI runs on pushes to main, tags and manual dispatches. The weekly release
runs the same checks before planning a release. The release and Renovate jobs
require the organization's variable `CI_BOT_APP_CLIENT_ID` and secret
`CI_BOT_APP_PRIVATE_KEY`. Public workflows need neither credential.

`__release.yml` versions this Actions repository. Consumer repositories call
[the public release workflows](../../.github/workflows/release.md#example)
to publish tested distributions to GitHub. Consumers can add
[PyPI publishing](../../actions/package/publish/README.md) directly in their
own workflow. The repository test workflows have no registry credentials.

## Branding

The SVG assets derive from the supplied Hoverkraft project artwork. Outlined
wordmarks and language marks preserve the supplied shapes without requiring fonts.
`.github/logo.svg` contains the compact badge. `.github/social-preview.svg` places
the full badge and wordmark on a white 1280 x 640 canvas; export it at those exact
dimensions to regenerate `.github/social-preview.png` and inspect the result.

Duplication checks include every repository source and reference file. Inline
markers cover repeated generated API sections and repository boilerplate in
the references. Action metadata marks only repeated setup and reporting
paragraphs; unique overview text and examples remain checked. The generator
preserves these markers, and all Markdown sections still receive formatting and
Markdown validation.

## Reporting boundary

One outer `publish-ci-reports` job publishes all evidence. A separate required `CI complete`
job calls `check-jobs.yml` to check every producer and reporting. Failed native tests
fail the producer, while valid reports can still be published successfully.
Unexpected skips fail the gate. Configure explicitly allowed conditional skips
in the caller; the reporting workflow owns no skip policy.

All Node.js suites report test results. The package suite also collects coverage
for [release verification](../../actions/package/verify/src). The composite action loads the
same module through `github.action_path`. Bash and inline workflow tests report
results only. The language fixture collects application coverage on its primary runtime.

## CI testing strategy

Group action tests with `node:test` using `describe` and `it`. Keep setup,
execution and assertions distinct in each case.

Use `Arrange -`, `Act -` and `Assert -` step names in the dedicated action
workflows. Verify observable outputs and expected failures. Run necessary
`Cleanup -` steps even when assertions fail.
