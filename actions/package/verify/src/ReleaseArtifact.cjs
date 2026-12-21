const releaseTag =
  /^v?(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}(?:-(?:alpha|beta|rc)\.(?:0|[1-9]\d*))?$/;

function canPublish(context, tag) {
  const manual = context.eventName === "workflow_dispatch";
  if (manual && context.ref === `refs/tags/${tag}`) return true;
  const onDefault =
    context.ref === `refs/heads/${context.payload.repository.default_branch}`;
  return onDefault && (manual || context.eventName === "schedule");
}

function assertProvenance(artifact, context, tag) {
  const sha =
    context.eventName === "pull_request"
      ? context.payload.pull_request.head.sha
      : context.sha;
  if (
    artifact.expired ||
    artifact.workflow_run?.id !== context.runId ||
    artifact.workflow_run?.head_sha !== sha ||
    !artifact.name.startsWith(`python-release-${tag}-${context.runId}-`)
  ) {
    throw new Error(
      "Expected an available release artifact for this run, commit and tag.",
    );
  }
}

const ReleaseArtifact = {
  async verify({ context, tag, artifactId, dryRun, getArtifact }) {
    if (!releaseTag.test(tag)) {
      throw new Error(
        "Use a Python release tag such as v1.2.3 or v1.2.3-rc.1.",
      );
    }
    const id = Number(artifactId);
    if (!/^[1-9]\d*$/.test(artifactId) || !Number.isSafeInteger(id)) {
      throw new Error("artifact-id must be one positive integer.");
    }
    if (!["true", "false"].includes(dryRun)) {
      throw new Error("dry-run must be true or false.");
    }
    if (dryRun === "false" && !canPublish(context, tag)) {
      throw new Error(
        "This event or ref cannot publish the requested release.",
      );
    }

    const { data } = await getArtifact(id);
    assertProvenance(data, context, tag);
    return tag
      .replace(/^v/, "")
      .replace("-alpha.", "a")
      .replace("-beta.", "b")
      .replace("-rc.", "rc");
  },
};

module.exports = { ReleaseArtifact };
