const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { ReleaseArtifact } = require("./src/ReleaseArtifact.cjs");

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

function check({
  data = artifact,
  tag = "v1.2.3",
  artifactId = "123",
  dryRun = "false",
  ...event
}) {
  return ReleaseArtifact.verify({
    context: { ...context, ...event },
    tag,
    artifactId,
    dryRun,
    getArtifact: async (id) => {
      assert.equal(id, 123);
      return { data };
    },
  });
}

describe("Verify Python release", () => {
  it("uses the PR head for previews and refuses live publication", async () => {
    // Arrange
    const pr = {
      eventName: "pull_request",
      sha: "merge",
      payload: {
        ...context.payload,
        pull_request: { head: { sha: context.sha } },
      },
    };

    // Act
    const preview = await check({ ...pr, dryRun: "true" });
    const live = check(pr);

    // Assert
    assert.equal(preview, "1.2.3");
    await assert.rejects(live, /cannot publish/);
  });

  it("rejects ambiguous publication modes", async () => {
    // Arrange
    const dryRun = "yes";

    // Act
    const invalid = check({ dryRun });

    // Assert
    await assert.rejects(invalid, /dry-run/);
  });

  for (const [tag, version] of [
    ["1.2.3-alpha.1", "1.2.3a1"],
    ["v1.2.3-beta.2", "1.2.3b2"],
    ["v1.2.3-rc.1", "1.2.3rc1"],
  ]) {
    it(`maps ${tag} to the built Python version`, async () => {
      // Arrange
      const data = { ...artifact, name: `python-release-${tag}-42-1-fixture` };

      // Act
      const result = await check({ data, tag });

      // Assert
      assert.equal(result, version);
    });
  }

  it("accepts a matching artifact from a previous attempt of this run", async () => {
    // Arrange
    const data = { ...artifact, name: "python-release-v1.2.3-42-1-fixture" };

    // Act
    const publication = check({ data, runAttempt: 2 });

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
      const publication = check({ artifactId: id });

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
    const tag = "../tag";
    const eventName = "pull_request_target";

    // Act
    const invalidTag = check({ tag });
    const untrusted = check({ eventName });

    // Assert
    await assert.rejects(invalidTag, /Python release tag/);
    await assert.rejects(untrusted, /cannot publish/);
  });
});
