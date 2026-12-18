const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { runScript } = require("../github-script.cjs");
const { loadWorkflow } = require("./load-workflow.cjs");

const workflow = loadWorkflow("continuous-integration");
const config = workflow.jobs.configuration.steps.find(
  (step) => step.id === "config",
);
const inputs = workflow.on.workflow_call.inputs;
const defaultEnv = Object.fromEntries(
  Object.entries(config.env).map(([key, value]) => {
    const input = value.match(/inputs[.]([a-z-]+)/)[1];
    return [key, inputs[input].default];
  }),
);

function configure(env = {}) {
  return runScript(config, { env: { ...defaultEnv, ...env } });
}

describe("continuous-integration.yml", () => {
  it("detects the project version by default and selects the highest explicit version", async () => {
    // Arrange
    const versions = ["3.15", "3.13"];

    // Act
    const automatic = await configure();
    const explicit = await configure({ VERSIONS: JSON.stringify(versions) });

    // Assert
    assert.deepEqual(automatic.versions, [""]);
    assert.equal(automatic["primary-version"], "");
    assert.deepEqual(explicit.versions, versions);
    assert.equal(explicit["primary-version"], "3.15");
  });

  it("rejects ambiguous or unbounded version matrices", async () => {
    // Arrange
    const oversized = Array.from({ length: 21 }, (_, index) => `3.${index}`);
    const invalid = [
      '["", "3.15"]',
      "[]",
      '["1.2", "1.2"]',
      "[1.2]",
      '["latest"]',
      "{}",
      "broken",
      JSON.stringify(oversized),
    ];

    for (const value of invalid) {
      // Act
      const result = configure({ VERSIONS: value });

      // Assert
      await assert.rejects(result, /versions|JSON/, value);
    }
  });

  it("supports disabling lint and tests independently", async () => {
    // Arrange
    const disabled = ["", "false", "null"];

    for (const value of disabled) {
      // Act
      const noLint = await configure({ LINT: value });
      const noTests = await configure({ TEST: value });

      // Assert
      assert.equal(noLint.lint, "null");
      assert.ok(JSON.parse(noLint.test));
      assert.equal(noTests.test, "null");
      assert.ok(JSON.parse(noTests.lint));
    }
  });

  it("preserves multiline commands and explicit test options", async () => {
    // Arrange
    const test = {
      command: 'printf "%s\n" "$VALUE"\nexit 17',
      coverage: false,
    };

    // Act
    const result = await configure({
      TEST: JSON.stringify(test),
      LINT: "make lint",
    });

    // Assert
    assert.deepEqual(JSON.parse(result.test), test);
    assert.equal(JSON.parse(result.lint).command, "make lint");
  });

  describe("CodeQL configuration", () => {
    it("scans Python by default, including when only a config file is given", async () => {
      // Arrange
      const settings = { "config-file": ".github/codeql/config.yml" };

      // Act
      const defaults = await configure();
      const custom = await configure({ CODE_QL: JSON.stringify(settings) });

      // Assert
      assert.equal(JSON.parse(defaults["code-ql"]).languages, "python");
      assert.deepEqual(JSON.parse(custom["code-ql"]), {
        languages: "python",
        ...settings,
      });
    });

    it("accepts a language override and an explicit opt-out", async () => {
      // Arrange
      const languages = "python,actions";

      // Act
      const override = await configure({ CODE_QL: languages });
      const disabled = await configure({ CODE_QL: "" });

      // Assert
      assert.equal(JSON.parse(override["code-ql"]).languages, languages);
      assert.equal(disabled["code-ql"], "null");
    });
  });

  it("tests the current package version only when requested", async () => {
    // Arrange
    const tests = 'python -I -c "import sample"\n';

    // Act
    const defaults = await configure();
    const snapshot = await configure({ PACKAGE: "true" });
    const smoke = await configure({ PACKAGE: JSON.stringify({ tests }) });

    // Assert
    assert.equal(defaults.package, "null");
    assert.deepEqual(JSON.parse(snapshot.package), { tag: "", tests: "" });
    assert.deepEqual(JSON.parse(smoke.package), { tag: "", tests });
  });

  it("accepts a prepared tag directly or with a custom smoke test", async () => {
    // Arrange
    const tag = "v1.2.3-rc.1";
    const options = { tag, tests: 'test "$PACKAGE_VERSION" = 1.2.3rc1' };

    // Act
    const automatic = await configure({ PACKAGE: tag });
    const custom = await configure({ PACKAGE: JSON.stringify(options) });

    // Assert
    assert.deepEqual(JSON.parse(automatic.package), { tag, tests: "" });
    assert.deepEqual(JSON.parse(custom.package), options);
  });

  const invalidCommands = [
    "{",
    "[]",
    '{"unknown":true}',
    '{"command":null}',
    '{"command":false}',
  ];
  for (const [key, invalid, error] of [
    ["LINT", invalidCommands, /JSON|Unknown lint|lint[.]command/],
    [
      "TEST",
      [
        ...invalidCommands,
        '{"coverage":"unknown"}',
        '{"coverage":"false"}',
        '{"coverage":null}',
      ],
      /JSON|Unknown test|test[.](command|coverage)/,
    ],
    [
      "CODE_QL",
      ['{"languages":" "}', '{"config-file":false}', '{"language":"python"}'],
      /code-ql/,
    ],
    [
      "PACKAGE",
      [
        '{"tag":false}',
        '{"tests":false}',
        '{"tests":null}',
        '{"unknown":true}',
        '"true"',
        "null",
        "v1.2",
        "v1.2.3-nightly",
        "01.2.3",
        "[]",
      ],
      /package/,
    ],
  ]) {
    it(`rejects invalid ${key.toLowerCase().replace("_", "-")} options`, async () => {
      for (const value of invalid) {
        // Arrange
        const env = { [key]: value };

        // Act
        const result = configure(env);

        // Assert
        await assert.rejects(result, error, value);
      }
    });
  }
});
