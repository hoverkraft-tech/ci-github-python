# CI GitHub Python

<img src=".github/logo.svg" width="120" alt="CI GitHub Python logo" />

Opinionated GitHub Actions and reusable workflows for Python projects,
following the conventions of [ci-github-nodejs](https://github.com/hoverkraft-tech/ci-github-nodejs)
and [ci-github-php](https://github.com/hoverkraft-tech/ci-github-php).

## Prerequisites

A uv project with committed `pyproject.toml` and `uv.lock`. Declare Ruff,
Black, mypy, pytest and pytest-cov in the default development dependency group.
Use GitHub.com and a Linux Actions runner supporting Node.js 24 actions and
same-repository `$/` references.

## Quick start

```yaml
name: CI
on: [push, pull_request]
permissions: {}
jobs:
  python:
    uses: hoverkraft-tech/ci-github-python/.github/workflows/continuous-integration.yml@main
    permissions:
      actions: read
      contents: read
      security-events: write
```

The workflow detects the project's runtime and runs CodeQL for Python by default.
If GitHub default setup already scans your repository, see the
[CodeQL options](.github/workflows/continuous-integration.md#codeql).
Pin the workflow to a reviewed commit SHA in production.

## Actions

| Action                                         | Purpose                                                     |
| ---------------------------------------------- | ----------------------------------------------------------- |
| [setup-python](actions/setup-python/README.md) | Install the project runtime and dependencies                |
| [lint](actions/lint/README.md)                 | Check style and static analysis                             |
| [test](actions/test/README.md)                 | Run tests and retain native reports                         |
| [audit](actions/audit/README.md)               | Check dependency vulnerabilities                            |
| [package/test](actions/package/test/README.md) | Validate wheels and source distributions in clean consumers |

## Documentation

- [Workflow reference](.github/workflows/continuous-integration.md)
- [Contributing](CONTRIBUTING.md)
- [Documentation index](docs/README.md)

## License

[MIT](LICENSE)
