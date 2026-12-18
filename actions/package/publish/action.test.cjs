const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { describe, it } = require("node:test");
const {
  createWorkspace,
  runActionStep,
} = require("../../../tests/action-test-helpers.cjs");

const action = path.join(__dirname, "action.yml");
const wheel = "example-1.2.3-py3-none-any.whl";
const source = "example-1.2.3.tar.gz";

function prepare(t, files = [wheel, source]) {
  const directory = createWorkspace(t);
  const dist = path.join(directory, "dist");
  fs.mkdirSync(dist);
  for (const file of files) fs.writeFileSync(path.join(dist, file), "");
  fs.writeFileSync(
    path.join(directory, "uv"),
    `#!/bin/bash
set -eu
test -z "\${UV_PUBLISH_TOKEN:-}"
echo "$*"
if [[ "$*" == *"\${REJECT_FILE:-none.invalid}"* ]]; then exit 13; fi
`,
    { mode: 0o755 },
  );
  return (env) =>
    runActionStep(action, "publish", dist, {
      PATH: `${directory}:${process.env.PATH}`,
      REGISTRY: "pypi",
      VERSION: "1.2.3",
      DRY_RUN: "false",
      UV_PUBLISH_TOKEN: "unused",
      ...env,
    });
}

describe("Publish Python package", () => {
  it("previews both files without authenticating or uploading", (t) => {
    // Arrange
    const publish = prepare(t);

    // Act
    const result = publish({ DRY_RUN: "true" });

    // Assert
    assert.equal(result.status, 0, result.stderr);
    const previews = result.stdout.trim().split("\n");
    assert.equal(previews.length, 2);
    for (const [index, file] of [wheel, source].entries()) {
      assert.match(previews[index], /--dry-run --trusted-publishing never/);
      assert.ok(previews[index].endsWith(file));
    }
    assert.doesNotMatch(result.stdout, /--check-url/);
  });

  for (const [registry, host, index] of [
    ["pypi", "upload.pypi.org", "pypi.org"],
    ["testpypi", "test.pypi.org", "test.pypi.org"],
  ]) {
    it(`requires trusted publishing and checks retries on ${registry}`, (t) => {
      // Arrange
      const publish = prepare(t);

      // Act
      const result = publish({ REGISTRY: registry });

      // Assert
      assert.equal(result.status, 0, result.stderr);
      const upload = result.stdout.trim().split("\n").at(-1);
      assert.ok(upload.includes(wheel) && upload.includes(source));
      assert.ok(upload.includes(`--publish-url https://${host}/legacy/`));
      assert.ok(upload.includes(`--check-url https://${index}/simple/`));
      assert.match(upload, /--trusted-publishing always/);
      assert.doesNotMatch(upload, /--dry-run/);
    });
  }

  it("stops before requesting credentials when validation fails", (t) => {
    // Arrange
    const publish = prepare(t);

    // Act
    const result = publish({ REJECT_FILE: source });

    // Assert
    assert.equal(result.status, 13);
    assert.doesNotMatch(result.stdout, /--trusted-publishing always/);
  });

  for (const [reason, files, env] of [
    ["a missing wheel", [source]],
    ["an extra file", [wheel, source, ".hidden"]],
    ["different projects", [wheel, "other-1.2.3.tar.gz"]],
    ["a different version", [wheel, source], { VERSION: "1.2.4" }],
    ["an unknown registry", [wheel, source], { REGISTRY: "other" }],
  ]) {
    it(`refuses ${reason} before invoking uv`, (t) => {
      // Arrange
      const publish = prepare(t, files);

      // Act
      const result = publish(env);

      // Assert
      assert.notEqual(result.status, 0);
      assert.equal(result.stdout, "");
    });
  }
});
