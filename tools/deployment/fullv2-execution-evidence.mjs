import { GitHubEvidenceDenied, objectDigest, readGitHubArtifact, readGitHubArtifactFiles, sha256, validateArtifact } from './github-evidence.mjs';
import { fullV2Source, m60ReceiverDeployId } from './m60-fullv2-preflight.mjs';
import { m60Handoff } from './m60-fullv2-handoff.mjs';
import { receiverReleaseMode, receiverSourceSha } from './receiver-release.mjs';

const executor = 'aqua-lifestyle/aqua-deployment';
const history = Object.freeze({
  runId: '47027739582', runAttempt: 1, runNumber: 99, jobId: 143986543979,
  executorSha: '4908733c6aa6249aab9b0eedd5771fcb2255f4d8',
  artifactId: '15681414801',
  archiveDigest: 'sha256:3d348dcea1da51a2881c5d1f88471fe77bb0904102e51f8c850e222f94f50bb6',
  auditSha256: '8c719536f9895d7d889020b776eb8b24734f4565edcae1a290660f31fb2334ad',
  failureCode: 'RECEIVER_HEALTH_FAILED'
});
const check = (ok, code) => { if (!ok) throw new GitHubEvidenceDenied(code); };

export const fullV2AliasStop = Object.freeze({ runId: '47575947667', attempt: 1, runNumber: 107,
  executorSha: 'c08043160addb89e2bc55fc315d27cabeece96a8', productionJobId: 145849970469, artifactId: '15955783448',
  archiveDigest: 'sha256:baad53d8b7d31a9af4b9e2728bd73b81e22e54b191dfcf44072877b217c41822',
  auditSha256: '11b0bfa55a22a99eca60f74cef482a5cca87d3e8fe3b52a1c661b5cc7d2ce49c',
  terminalFailureCode: 'FULLV2_VERCEL_ALIAS_DRIFT' });

// Exact, independently reviewed pre-write reconciliation. The producer's first
// alias check precedes the SQL gate and both write-ahead intents. A one-row
// failure is accepted only for this immutable attempt, never by a general rule.
export function validateFullV2AliasStop(candidate, run, attempt, job, descriptor, artifact, bytes) {
  const p = fullV2AliasStop;
  const custodian = actor => actor?.id === 307076734 && actor.login === 'aqualifestyleclub';
  check(candidate?.fullV2Deployment === 'aqgreen-fullv2-v1' && candidate.sha === fullV2Source &&
    run?.id === Number(p.runId) && run.run_number === p.runNumber && run.run_attempt === p.attempt && attempt === p.attempt &&
    run.head_sha === p.executorSha && run.status === 'completed' && run.conclusion === 'failure' &&
    run.event === 'workflow_dispatch' && run.head_branch === 'main' && run.path === '.github/workflows/deploy.yml' &&
    run.repository?.full_name === executor && run.head_repository?.full_name === executor &&
    custodian(run.actor) && custodian(run.triggering_actor), 'FULLV2_ALIAS_STOP_EXECUTION_DRIFT');
  const failed = job?.steps?.filter(step => step.conclusion === 'failure');
  check(job?.id === p.productionJobId && job.run_id === run.id && job.run_attempt === attempt && job.status === 'completed' &&
    job.name === 'Unattended recovery release' && job.conclusion === 'failure' && failed?.length === 1 &&
    failed[0].name === 'Revalidate policy, provenance, providers and recovery before automatic deployment', 'FULLV2_ALIAS_STOP_JOB_DRIFT');
  check(descriptor?.runId === p.runId && descriptor.runAttempt === p.attempt && descriptor.sha === p.executorSha &&
    descriptor.artifactId === p.artifactId && artifact?.id === p.artifactId && artifact.digest === p.archiveDigest &&
    Buffer.isBuffer(bytes) && sha256(bytes) === p.auditSha256, 'FULLV2_ALIAS_STOP_AUDIT_DRIFT');
  const row = JSON.parse(bytes);
  check(row.phase === 'failed' && row.code === p.terminalFailureCode && row.releaseRunId === p.runId &&
    row.releaseRunAttempt === p.attempt && row.executorSha === p.executorSha && row.sha === candidate.sha &&
    row.ciRunId === '47223512921' && row.ciRunAttempt === 2 && row.policySha256 === candidate.policySha256 &&
    row.qualificationOnly === false && row.fullV2Deployment === candidate.fullV2Deployment &&
    ['repository', 'executorRepository', 'renderServiceId', 'vercelProjectId', 'vercelTeamId', 'environment', 'profile']
      .every(key => row[key] === candidate[key]) && !row.renderDeployId && !row.vercelDeployId, 'FULLV2_ALIAS_STOP_AUDIT_DRIFT');
  return Object.freeze({ ...p, outcome: 'FAILED_PRE_WRITE_STOP', originalConclusion: 'failure',
    providerWriteInitiated: false, successfulPredecessor: false, continuationAuthorized: false,
    // Redacted authenticated provider readbacks on 2026-12-05 corroborate the
    // stop; they are historical observations and do not satisfy live gates.
    providerReadback: { observedOn: '2026-12-05', canonicalHost: 'www.aqualifestyleclub.co.za',
      canonicalAliasDeploymentId: 'dpl_7Wu6TQsJNWQkG3HF11TKinwEff9G', productionTargetId: 'dpl_7Wu6TQsJNWQkG3HF11TKinwEff9G',
      canonicalAliasUpdatedAt: '2026-11-25T19:44:41.332Z', deploymentState: 'READY/PROMOTED', activeRollingRelease: false,
      liveRenderDeployId: 'dep-dc8e6vk9v7es738tjs4g', liveRenderSource: 'a52af868e11e46e32fda4df5936e9f76682a1625', pendingRenderDeploys: 0 } });
}

export async function readFullV2AliasStop(api, candidate, run, attempt, job, descriptor) {
  const p = fullV2AliasStop;
  const artifact = validateArtifact(await api.executor(`/actions/artifacts/${p.artifactId}`), p.runId, p.executorSha,
    `production-release-audit-${p.runId}-1`, 1423239668);
  check(artifact.id === p.artifactId && artifact.digest === p.archiveDigest, 'FULLV2_ALIAS_STOP_AUDIT_DRIFT');
  const bytes = await readGitHubArtifact(api, 'executor', artifact, 'release-report.jsonl');
  return validateFullV2AliasStop(candidate, run, attempt, job, descriptor, artifact, bytes);
}

export const fullV2TimestampStop = Object.freeze({ runId: '47627022398', attempt: 1, runNumber: 110,
  executorSha: 'ab202f9bd4d800c40fc97d0c05eaf73228d151e4', productionJobId: 146011514348, artifactId: '15977669451',
  archiveDigest: 'sha256:362ea66452ac1814ff5d47b029744105fee499ae447521c2728aef48637eb1f4',
  auditSha256: '0b607511e8c07cb82e9c51fdfa80ed11e975cf6bb0cdadf7eb38138ce2e58653',
  terminalFailureCode: 'FULLV2_INSTANCE_NOT_BOUND_TO_ROLLOUT' });

export function validateFullV2TimestampStop(candidate, run, attempt, job, descriptor, artifact, bytes) {
  const p = fullV2TimestampStop;
  const custodian = actor => actor?.id === 307076734 && actor.login === 'aqualifestyleclub';
  check(candidate?.fullV2Deployment === 'aqgreen-fullv2-v1' && candidate.sha === fullV2Source &&
    run?.id === Number(p.runId) && run.run_number === p.runNumber && run.run_attempt === p.attempt && attempt === p.attempt &&
    run.head_sha === p.executorSha && run.status === 'completed' && run.conclusion === 'failure' &&
    run.event === 'workflow_dispatch' && run.head_branch === 'main' && run.path === '.github/workflows/deploy.yml' &&
    run.repository?.full_name === executor && run.head_repository?.full_name === executor &&
    custodian(run.actor) && custodian(run.triggering_actor), 'FULLV2_TIMESTAMP_STOP_EXECUTION_DRIFT');
  const failed = job?.steps?.filter(step => step.conclusion === 'failure');
  check(job?.id === p.productionJobId && job.run_id === run.id && job.run_attempt === attempt && job.status === 'completed' &&
    job.name === 'Unattended recovery release' && job.conclusion === 'failure' && failed?.length === 1 &&
    failed[0].name === 'Revalidate policy, provenance, providers and recovery before automatic deployment',
  'FULLV2_TIMESTAMP_STOP_JOB_DRIFT');
  check(descriptor?.runId === p.runId && descriptor.runAttempt === p.attempt && descriptor.sha === p.executorSha &&
    descriptor.artifactId === p.artifactId && artifact?.id === p.artifactId && artifact.digest === p.archiveDigest &&
    Buffer.isBuffer(bytes) && sha256(bytes) === p.auditSha256, 'FULLV2_TIMESTAMP_STOP_AUDIT_DRIFT');
  const rows = bytes.toString('utf8').trimEnd().split('\n').map(JSON.parse);
  check(rows.length === 1, 'FULLV2_TIMESTAMP_STOP_AUDIT_DRIFT');
  const [row] = rows;
  check(row.phase === 'failed' && row.code === p.terminalFailureCode && row.version === 4 &&
    row.releaseRunId === p.runId && row.releaseRunAttempt === p.attempt && row.executorSha === p.executorSha &&
    row.sha === candidate.sha && row.ciRunId === '47223512921' && row.ciRunAttempt === 2 &&
    row.policySha256 === candidate.policySha256 && row.qualificationOnly === false &&
    row.fullV2Deployment === candidate.fullV2Deployment &&
    ['repository', 'executorRepository', 'renderServiceId', 'vercelProjectId', 'vercelTeamId', 'environment', 'profile']
      .every(key => row[key] === candidate[key]) && !row.renderDeployId && !row.vercelDeployId,
  'FULLV2_TIMESTAMP_STOP_AUDIT_DRIFT');
  return Object.freeze({ ...p, outcome: 'FAILED_PRE_WRITE_STOP', originalConclusion: 'failure',
    providerWriteInitiated: false, successfulPredecessor: false, continuationAuthorized: false,
    providerReadback: { observedOn: '2026-12-06', selector: 'M57-M60',
      liveRenderDeployId: 'dep-dc8e6vk9v7es738tjs4g', liveRenderSource: 'a52af868e11e46e32fda4df5936e9f76682a1625',
      liveRenderCreatedAt: '2026-12-03T03:35:26.412417Z', liveRenderStartedAt: '2026-12-03T03:35:26.382477Z',
      liveRenderFinishedAt: '2026-12-03T03:36:13.07333Z', instanceId: 'srv-d9f0k8e1a83c73d8n1b0-49ptz',
      instanceCreatedAt: '2026-12-03T03:35:44Z', canonicalHost: 'www.aqualifestyleclub.co.za',
      canonicalAliasDeploymentId: 'dpl_7Wu6TQsJNWQkG3HF11TKinwEff9G',
      canonicalAliasUpdatedAt: '2026-11-25T19:44:41.332Z', deploymentState: 'READY/PROMOTED',
      activeRollingRelease: false, pendingRenderDeploys: 0 } });
}

export async function readFullV2TimestampStop(api, candidate, run, attempt, job, descriptor) {
  const p = fullV2TimestampStop;
  const artifact = validateArtifact(await api.executor(`/actions/artifacts/${p.artifactId}`), p.runId, p.executorSha,
    `production-release-audit-${p.runId}-1`, 1423239668);
  check(artifact.id === p.artifactId && artifact.digest === p.archiveDigest, 'FULLV2_TIMESTAMP_STOP_AUDIT_DRIFT');
  const bytes = await readGitHubArtifact(api, 'executor', artifact, 'release-report.jsonl');
  return validateFullV2TimestampStop(candidate, run, attempt, job, descriptor, artifact, bytes);
}

// Authenticate a past write and its original failure. Current liveness and M60
// have to be checked independently; this fact is never a verified predecessor.
export async function readFullV2ReceiverFailure(api) {
  const p = history;
  const runPath = `/actions/runs/${p.runId}`;
  const run = await api.executor(runPath);
  check(run?.id === Number(p.runId) && run.run_attempt === p.runAttempt && run.run_number === p.runNumber &&
    run.head_sha === p.executorSha && run.created_at === '2026-12-03T03:27:03Z' && run.conclusion === 'failure' &&
    run.status === 'completed' && run.path === '.github/workflows/deploy.yml' && run.head_branch === 'main' &&
    run.event === 'workflow_dispatch' && run.repository?.full_name === executor && run.head_repository?.full_name === executor,
  'FULLV2_RECEIVER_HISTORY_DRIFT');
  const [jobs, metadata] = await Promise.all([
    api.executor(`${runPath}/attempts/1/jobs?per_page=100`), api.executor(`/actions/artifacts/${p.artifactId}`)
  ]);
  const failedJob = jobs?.jobs?.find(row => row.id === p.jobId);
  const failures = failedJob?.steps?.filter(row => row.conclusion === 'failure');
  check(jobs?.total_count === 5 && jobs.jobs?.length === 5 && jobs.jobs.every(row =>
    row.run_id === run.id && row.run_attempt === 1 && row.status === 'completed') &&
    new Set(jobs.jobs.map(row => row.id)).size === 5 &&
    failedJob?.name === 'Unattended recovery release' && failedJob.conclusion === 'failure' &&
    failures?.length === 1 && failures[0].name === 'Revalidate policy, provenance, providers and recovery before automatic deployment',
  'FULLV2_RECEIVER_HISTORY_JOB_MISMATCH');
  const artifact = validateArtifact(metadata, p.runId, p.executorSha, `production-release-audit-${p.runId}-1`, 1423239668);
  check(artifact.id === p.artifactId && artifact.digest === p.archiveDigest, 'FULLV2_RECEIVER_HISTORY_ARTIFACT_MISMATCH');
  const bytes = await readGitHubArtifact(api, 'executor', artifact, 'release-report.jsonl');
  check(sha256(bytes) === p.auditSha256, 'FULLV2_RECEIVER_HISTORY_AUDIT_MISMATCH');
  const rows = bytes.toString('utf8').trimEnd().split('\n').map(JSON.parse);
  const [request, acknowledgement, failed] = rows.slice(-3);
  check(rows.length === 57 && rows.every(row => row.releaseRunId === p.runId && row.releaseRunAttempt === p.runAttempt &&
    row.executorSha === p.executorSha && row.sha === receiverSourceSha && row.renderServiceId === m60Handoff.serviceId &&
    row.receiverDeployment === receiverReleaseMode && (row.renderDeployId === undefined || row.renderDeployId === m60ReceiverDeployId)) &&
    rows[0].phase === 'receiver-configuration-requesting' && request.phase === 'receiver-render-requesting' &&
    acknowledgement.phase === 'receiver-render-requested' && acknowledgement.renderDeployId === m60ReceiverDeployId &&
    failed.phase === 'failed' && failed.code === p.failureCode && failed.renderDeployId === m60ReceiverDeployId,
  'FULLV2_RECEIVER_HISTORY_AUDIT_MISMATCH');
  return Object.freeze({ ...p, sourceSha: receiverSourceSha, renderDeployId: m60ReceiverDeployId,
    originalConclusion: 'failure', deploymentRequested: true, successfulPredecessor: false, liveStateVerified: false });
}

// The last receiver admission authenticated prior releases and reconciliations
// for this exact service. Freeze that original checkpoint, including all 99 run
// identities, so no newly failed or rerun attempt is covered by it.
export async function readFullV2HistoryCheckpoint(api, runs) {
  const inventory = runs.filter(row => row.run_number <= history.runNumber).sort((a, b) => a.run_number - b.run_number)
    .map(row => [row.run_number, row.id, row.run_attempt, row.head_sha, row.status, row.conclusion].map(String));
  check(inventory.length === history.runNumber && objectDigest(inventory) ===
    'f2fa7f82281fc49fb915d9896bd4e65f47e6220e3aec5234f2dbf383f018e971', 'FULLV2_HISTORY_CHECKPOINT_DRIFT');
  const receiver = await readFullV2ReceiverFailure(api);
  const artifact = validateArtifact(await api.executor('/actions/artifacts/15682810858'), receiver.runId,
    receiver.executorSha, `verified-admission-${receiver.runId}-1`, 1423239668);
  check(artifact.id === '15682810858' && artifact.digest ===
    'sha256:6c25ef505fa050f2c3891f7a568d62fa774a61d2184d2dde7ff1de4bc2219e51', 'FULLV2_HISTORY_CHECKPOINT_ARTIFACT_DRIFT');
  const files = await readGitHubArtifactFiles(api, 'executor', artifact,
    ['admission-receipt.json', 'evidence-plan.json', 'receiver-build.json']);
  const planSha256 = sha256(files['evidence-plan.json']);
  check(planSha256 === 'e6fe3e84bf0aa0bbd32e0b70c72a615f90b75b5d2c7e34c5f026e0a9c8d8c554' &&
    sha256(files['admission-receipt.json']) === '2fb732df0bc59fbdfc00f02cf444fc027f8c300221c7fcbf86976ccaa9d7e48d',
  'FULLV2_HISTORY_CHECKPOINT_CONTENT_DRIFT');
  return Object.freeze({ ...receiver, planSha256 });
}
