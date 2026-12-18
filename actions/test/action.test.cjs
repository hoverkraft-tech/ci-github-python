const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { describe, it } = require("node:test");
const {
  assertCustomCommand,
  createWorkspace,
  runActionStep,
} = require("../../tests/action-test-helpers.cjs");

const actionFile = path.join(__dirname, "action.yml");

describe("test", () => {
  it("preserves quoting and propagates custom command failures", (t) => {
    assertCustomCommand(actionFile, t);
  });

  for (const coverage of ["wrong", "true"]) {
    it(`validates the coverage option "${coverage}"`, (t) => {
      // Arrange
      const directory = createWorkspace(t);

      // Act
      const result = runActionStep(actionFile, "validate", directory, {
        COVERAGE: coverage,
      });

      // Assert
      assert.equal(result.status === 0, coverage === "true", result.stderr);
    });
  }

  for (const coverage of ["true", "false"]) {
    it(`writes fresh reports with coverage set to ${coverage}`, (t) => {
      // Arrange
      const directory = createWorkspace(t);
      const log = path.join(directory, "arguments.json");
      fs.writeFileSync(
        path.join(directory, "uv"),
        `#!/usr/bin/env node
require("node:fs").writeFileSync(process.env.ARGUMENT_LOG, JSON.stringify(process.argv.slice(2)));
`,
        { mode: 0o700 },
      );

      // Act
      const result = runActionStep(actionFile, "run", directory, {
        COMMAND: "",
        CI_TEST_COVERAGE: coverage,
        CI_REPORTS_DIR: path.join(directory, "fresh reports"),
        PATH: `${directory}:${process.env.PATH}`,
        ARGUMENT_LOG: log,
      });

      // Assert
      assert.equal(result.status, 0, result.stderr);
      const args = JSON.parse(fs.readFileSync(log, "utf8"));
      assert.ok(
        args.includes(`--junitxml=${directory}/fresh reports/junit.xml`),
      );
      assert.equal(args.includes("--no-cov"), coverage === "false");
      assert.equal(args.includes("--cov"), coverage === "true");
    });
  }
});
