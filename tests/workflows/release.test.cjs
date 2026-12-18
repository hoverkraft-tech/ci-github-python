const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { runScript } = require("../github-script.cjs");
const { loadWorkflow } = require("./load-workflow.cjs");

const { steps } = loadWorkflow("release").jobs.verify;
const verify = steps.find((step) => step.id === "verify");
const context = {
  repo: { owner: "example", repo: "app" },
  runId: 42,
  sha: "abc123",
  eventName: "workflow_dispatch",
  ref: "refs/heads/main",
  payload: { repository: { default_branch: "main" } },
};
const artifact = {
  name: "python-release-v1.2.3-42-1-unique",
  expired: false,
  workflow_run: { id: context.runId, head_sha: context.sha },
};

function check({ data = artifact, env, ...event }) {
  return runScript(verify, {
    github: { rest: { actions: { getArtifact: async () => ({ data }) } } },
    context: { ...context, ...event },
    env: { TAG: "v1.2.3", ARTIFACT_ID: "123", ...env },
  });
}

describe("release.yml", () => {
  it("accepts a matching artifact from a previous attempt of this run", async () => {
    // Arrange
    const env = { GITHUB_RUN_ATTEMPT: "2" };

    // Act
    const publication = check({ env });

    // Assert
    await assert.doesNotReject(publication);
  });

  for (const [reason, overrides] of [
    ["expired", { expired: true }],
    ["from another run", { workflow_run: { id: 41, head_sha: context.sha } }],
    [
      "from another commit",
      { workflow_run: { id: context.runId, head_sha: "other" } },
    ],
    ["a snapshot", { name: "python-release-snapshot-42-1-unique" }],
    ["for another tag", { name: "python-release-v1.2.4-42-1-unique" }],
  ]) {
    it(`rejects an artifact that is ${reason}`, async () => {
      // Arrange
      const data = { ...artifact, ...overrides };

      // Act
      const publication = check({ data });

      // Assert
      await assert.rejects(
        publication,
        /Expected an available release artifact/,
      );
    });
  }

  it("requires a single positive, safe artifact ID", async () => {
    // Arrange
    const invalid = ["", "0", "1,2", "1e3", "9007199254740992"];

    for (const id of invalid) {
      // Act
      const publication = check({ env: { ARTIFACT_ID: id } });

      // Assert
      await assert.rejects(publication, /positive integer/, id);
    }
  });

  it("allows a manual retry only on the prepared tag", async () => {
    // Arrange
    const ref = "refs/tags/v1.2.3";

    // Act
    const retry = check({ ref });
    const mismatch = check({ ref: "refs/tags/v1.2.4" });
    const branch = check({ ref: "refs/heads/feature" });

    // Assert
    await assert.doesNotReject(retry);
    await assert.rejects(mismatch, /cannot publish/);
    await assert.rejects(branch, /cannot publish/);
  });

  it("rejects invalid tags and pull request events", async () => {
    // Arrange
    const env = { TAG: "../tag" };
    const eventName = "pull_request_target";

    // Act
    const invalidTag = check({ env });
    const untrusted = check({ eventName });

    // Assert
    await assert.rejects(invalidTag, /Python release tag/);
    await assert.rejects(untrusted, /cannot publish/);
  });
});
