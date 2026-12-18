const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { describe, it } = require("node:test");
const {
  createWorkspace,
  runActionStep,
} = require("../../tests/action-test-helpers.cjs");

const actionFile = path.join(__dirname, "action.yml");

describe("setup-python", () => {
  for (const [description, files, install, valid] of [
    ["rejects a missing manifest", [], "false", false],
    ["rejects invalid input without a manifest", [], "invalid", false],
    ["allows setup without installation", ["pyproject.toml"], "false", true],
    [
      "rejects a non-boolean install option",
      ["pyproject.toml"],
      "invalid",
      false,
    ],
    [
      "requires the lockfile for installation",
      ["pyproject.toml"],
      "true",
      false,
    ],
    ["accepts a locked project", ["pyproject.toml", "uv.lock"], "true", true],
  ]) {
    it(description, (t) => {
      // Arrange
      const directory = createWorkspace(t);
      for (const file of files)
        fs.writeFileSync(path.join(directory, file), "");

      // Act
      const result = runActionStep(actionFile, "validate", directory, {
        INSTALL_DEPENDENCIES: install,
      });

      // Assert
      assert.equal(result.status === 0, valid, result.stderr);
    });
  }
});
