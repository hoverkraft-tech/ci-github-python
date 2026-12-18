# ADR 0002 - Consumer release artifacts

- Status: Accepted
- Date: 2026-12-18

## Context

[ADR 0001](0001-language-ci.md) established isolated installation tests for
Python distributions. Rebuilding in a job with write access would run project
code with publication privileges and could produce different files.

## Decision

Use the same preparation, validation and publication stages as the other
language workflows.

1. Plan the tag with CI GitHub Publish. Only a `ready` result starts validation.
2. After enabled checks pass, use the primary Python version to build a wheel
   and source distribution. Test both in clean environments. Retain the files
   together and return their artifact ID.
3. Check the tag, source commit, run and artifact before publishing. Pass the
   validated ID to CI GitHub Publish. Only this last job has `contents: write`.

## Consequences

Tagged builds need a static project version that uv can set temporarily.
Snapshot artifacts cannot be published through the release workflow.
Publication can reuse the tested files until they expire. A manual retry on
an existing tag rebuilds from that commit.

Registry credentials stay with the consumer. As of the decision date,
[PyPI trusted publishing](https://docs.pypi.org/trusted-publishers/troubleshooting/)
requires a job in the caller workflow. The optional
[publication action](../../actions/package/publish/README.md) runs there with
`id-token: write`. It reuses the release checks and tested artifact before
the GitHub release is created. This order keeps a failed registry upload
retryable without marking the GitHub release as complete.
