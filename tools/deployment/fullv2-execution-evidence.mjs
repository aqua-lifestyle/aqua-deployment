import { GitHubEvidenceDenied, objectDigest, readGitHubArtifact, readGitHubArtifactFiles, sha256, validateArtifact } from './github-evidence.mjs';
import { m60ReceiverDeployId } from './m60-fullv2-preflight.mjs';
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
