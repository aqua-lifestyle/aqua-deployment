import { GitHubEvidenceDenied, objectDigest, readGitHubArtifact, sha256, validateArtifact } from './github-evidence.mjs';
import { receiverAbsentKey, receiverIncumbent, receiverSettings, validateReceiverPurpose } from './receiver-release.mjs';
import { releaseCustodian } from './exact-schema-qualification.mjs';

export const receiverConfigFailureRunId = '46639602592';
export const receiverOperatorFailureRunId = '46921319420';
export const receiverHealthFailureRunId = '46964921979';
export const receiverRecoveryAbsentKeys = Object.freeze(['DecisionPath', 'DecisionSha256', 'VerifiedAuthorityPath',
  'VerifiedAuthoritySha256', 'CleanStartEvidencePath', 'CleanStartEvidenceSha256'].map(key => `App__AQGreenV2__Commissioning__${key}`));
const producer = 'e229c559cc769df249394d0fd87b94bce503889a';
const failedSource = '7b1884822d7fbef20f7c958ac06dfab9a149cc29';
const service = 'srv-d9f0k8e1a83c73d8n1b0';
const database = receiverIncumbent.databaseResourceId;
const blueprint = 'exs-d9f05m741pts73fom2d0';
const original = 'aqualifestyle', replacement = 'aqualifestylepostgres_8s7l_user';
export const receiverConfigurationObservation = Object.freeze({
  runId: receiverConfigFailureRunId, runAttempt: 1, producer, service, database, blueprint,
  incumbent: receiverIncumbent.renderDeployId, revision: receiverIncumbent.revision,
  originalConclusion: 'failure', historicalWriteOutcomes: 'UNKNOWN',
  affectedKeys: Object.freeze(Object.keys(receiverSettings)),
  auditId: '15485941516', archiveSha256: '7137ae0a99de75421e856590f81fb639fabf5c5dfea9a227820fe87cde0481d6',
  auditSha256: 'b234396bc9e2a1221c6083b4ce5e68bda795672c8413ec8c197ced4fd6d1f64d',
  readbackSha256: '7a81e0ecb439ae753f3f49ab645ccf40b41bce2deeea08c1dee8a428f5fae88b',
  observedThrough: '2026-12-02T13:00:12.394Z',
  settingsSha256: 'f47271e6da0ffcb48138647e2a7564cd650552f8aeb098b1911bc7ce693d06fd',
  historySince: '2026-11-25T00:00:00Z',
  historySha256: '6e3cc3fae5507009658841da0ef2f77109cd7ec8743b813eb30cd0ec9b4e546b',
  databaseBindings: Object.freeze({ host: database, database: 'aqualifestyle', original, replacement,
    observed: 'ORIGINAL_URL_RESTORED', beforeWrite: 'EXACT_RENDER_MANAGED_REPLACEMENT', override: 'ABSENT' })
});
const observed = receiverConfigurationObservation;
const proofDigest = objectDigest(observed);
const approvalPr = Object.freeze({ number: 91, head: '7268bdd860306d7c08b50510920c6fc05750e156',
  merge: 'af8aea418ffdc47b3bfa856636cc4652f11a8c73', mergedAt: '2026-12-02T14:27:44Z', authorId: 86495928,
  reviewId: 6152739365, reviewedAt: '2026-12-02T14:27:30Z' });
const attestation = Object.freeze({ id: 7350113483, createdAt: '2026-12-02T15:18:55Z',
  bodySha256: 'a1bf8d440f0d5c182aab4b433cade6baea7491a848d52b63616ee032afd0b0ff' });
const attestationText = `I approve AQGreen reconciliation ${receiverConfigFailureRunId}/1, digest ${proofDigest}, for executor ${approvalPr.merge} and Render service ${service}. I attest to current-state readback ${observed.readbackSha256}; the original attempt remains failed and individual write outcomes remain unknown.`;
const check = (value, code) => { if (!value) throw new GitHubEvidenceDenied(code); };
const producerDigests = {
  '.github/workflows/deploy.yml': 'f370a721e0efac3e09ed91d7a5717c83d11183a260606c5460e19c8552ebc245',
  'tools/deployment/release-control.mjs': '43d48977fb5c908719ceea48456104eb7953d2377417c3c17cb81e1308292c2f',
  'tools/deployment/receiver-release.mjs': '016dbb663d72cb8c2a877ff5e930c2af3d90fefc253087a9539f99c43549ca0f'
};

export async function reconcileReceiverConfiguration(api, candidate, run, attempt, job, approvedPr) {
  validateReceiverPurpose(candidate);
  check(candidate.renderServiceId === service && candidate.releaseRunAttempt === 1 && String(run.id) === receiverConfigFailureRunId &&
    attempt === 1 && run.run_number === 94 && run.run_attempt === 1 && run.head_sha === producer &&
    run.created_at === '2026-12-01T11:46:03Z' && run.status === 'completed' && run.conclusion === 'failure' &&
    job.id === 142617078798 && job.run_id === run.id && job.run_attempt === 1 && job.name === 'Unattended recovery release' &&
    job.status === 'completed' && job.conclusion === 'failure' && job.steps?.filter(s => s.conclusion === 'failure').length === 1 &&
    job.steps.some(s => s.conclusion === 'failure' && s.name === 'Revalidate policy, provenance, providers and recovery before automatic deployment'),
  'RECEIVER_CONFIG_HISTORY_SCOPE_MISMATCH');
  check(approvedPr?.merged === true && approvedPr.merge_commit_sha === candidate.executorSha &&
    /^[a-f0-9]{40}$/.test(approvedPr.head?.sha) && Number.isSafeInteger(approvedPr.number) && approvedPr.number > 0 &&
    approvedPr.user?.id !== releaseCustodian.id &&
    Number.isFinite(Date.parse(approvedPr.merged_at)), 'RECEIVER_CONFIG_CUSTODIAN_APPROVAL_REQUIRED');
  const historicalPr = approvedPr.number === approvalPr.number ? approvedPr : await api.executor(`/pulls/${approvalPr.number}`);
  check(historicalPr?.number === approvalPr.number && historicalPr.merged === true &&
    historicalPr.merge_commit_sha === approvalPr.merge && historicalPr.head?.sha === approvalPr.head &&
    historicalPr.merged_at === approvalPr.mergedAt && historicalPr.user?.id === approvalPr.authorId &&
    historicalPr.base?.ref === 'main' && historicalPr.base.repo?.full_name === candidate.executorRepository,
  'RECEIVER_CONFIG_CUSTODIAN_APPROVAL_REQUIRED');
  const reviews = await api.executor(`/pulls/${approvalPr.number}/reviews?per_page=100`);
  check(Array.isArray(reviews) && reviews.length < 100, 'RECEIVER_CONFIG_CUSTODIAN_APPROVAL_REQUIRED');
  const review = reviews.filter(r => r.user?.id === releaseCustodian.id && r.user.login === releaseCustodian.login &&
    r.state !== 'COMMENTED').at(-1);
  check(review?.id === approvalPr.reviewId && review.state === 'APPROVED' && review.commit_id === approvalPr.head &&
    review.body === '' && review.submitted_at === approvalPr.reviewedAt, 'RECEIVER_CONFIG_CUSTODIAN_APPROVAL_REQUIRED');
  const comment = await api.executor(`/issues/comments/${attestation.id}`);
  check(comment?.id === attestation.id && comment.user?.id === releaseCustodian.id && comment.user.login === releaseCustodian.login &&
    comment.issue_url === `https://api.github.com/repos/${candidate.executorRepository}/issues/${approvalPr.number}` &&
    comment.created_at === attestation.createdAt && comment.updated_at === attestation.createdAt &&
    Date.parse(attestation.createdAt) > Date.parse(approvalPr.mergedAt) &&
    comment.body === attestationText && sha256(comment.body) === attestation.bodySha256,
  'RECEIVER_CONFIG_CUSTODIAN_ATTESTATION_REQUIRED');

  const repo = await api.executor('');
  const desc = validateArtifact(await api.executor(`/actions/artifacts/${observed.auditId}`), receiverConfigFailureRunId, producer,
    `production-release-audit-${receiverConfigFailureRunId}-1`, repo.id);
  check(desc.id === observed.auditId && desc.digest === `sha256:${observed.archiveSha256}`, 'RECEIVER_CONFIG_AUDIT_MISMATCH');
  const bytes = await readGitHubArtifact(api, 'executor', desc, 'release-report.jsonl');
  check(sha256(bytes) === observed.auditSha256, 'RECEIVER_CONFIG_AUDIT_MISMATCH');
  const [request, failed, extra] = bytes.toString('utf8').trim().split('\n').map(line => JSON.parse(line));
  check(!extra && request?.phase === 'receiver-configuration-requesting' && failed?.phase === 'failed' &&
    failed.code === 'PROVIDER_POST_REJECTED_INSPECT_BEFORE_RETRY' &&
    [request, failed].every(r => r.releaseRunId === receiverConfigFailureRunId && r.releaseRunAttempt === 1 &&
      r.executorSha === producer && r.sha === failedSource && r.renderServiceId === service && r.renderDeployId === undefined) &&
    request.incumbentRenderDeployId === observed.incumbent && request.incumbentRevision === observed.revision &&
    request.incumbentDatabaseResourceId === database &&
    objectDigest(request.settings) === objectDigest({ ...receiverSettings, [receiverAbsentKey]: '' }),
  'RECEIVER_CONFIG_AUDIT_MISMATCH');
  for (const [path, expected] of Object.entries(producerDigests)) {
    const file = await api.executor(`/contents/${path}?ref=${producer}`);
    check(file?.type === 'file' && file.path === path && file.encoding === 'base64' &&
      typeof file.content === 'string' && file.content.length < 400_000, 'RECEIVER_CONFIG_PRODUCER_MISMATCH');
    const bytes = Buffer.from(file.content, 'base64');
    check(bytes.length === file.size && sha256(bytes) === expected, 'RECEIVER_CONFIG_PRODUCER_MISMATCH');
  }
  return Object.freeze({ ...observed, custodianReviewId: review.id, custodianAttestationId: comment.id,
    reconciliationSha256: proofDigest });
}

const rejectedOperatorWrite = Object.freeze({
  runId: receiverOperatorFailureRunId, runAttempt: 1, originalConclusion: 'failure',
  executorSha: '3bfaa0ec7e1d50ca60aaa8bfbc393bf3bdf90b2e', service, database,
  incumbent: receiverIncumbent.renderDeployId, revision: receiverIncumbent.revision,
  auditId: '15629121462', archiveSha256: '176cb0cbe313abeaa01aa3e963844b77f60b336886619a6909892dc9e69d4e44',
  auditSha256: 'c33190b274b33599cd530fd46b89109a243b675fbc5605568defc1a40214fb0a',
  recoverySha256: '083297f48426527ad00601a22b44df5dc7f45a4d4951353557733f99f526a492',
  custodianAttestationId: 7351773308, historicalUnprovenEffects: 'UNKNOWN',
  acknowledgedKeys: Object.freeze(['AQUA_API_ARTIFACT', 'App__YocoCutover__Enabled']),
  rejectedKey: receiverAbsentKey, rejectedStatus: 400, deploymentRequested: false,
  // The recovery readback matched this same signed baseline with the original URL.
  recoveredBaselineSha256: proofDigest
});

export async function reconcileReceiverOperatorRejection(api, candidate, run, attempt, job) {
  validateReceiverPurpose(candidate);
  const proof = rejectedOperatorWrite;
  check(candidate.renderServiceId === service && candidate.releaseRunAttempt === 1 && String(run.id) === proof.runId &&
    attempt === 1 && run.run_number === 96 && run.run_attempt === 1 && run.head_sha === proof.executorSha &&
    run.created_at === '2026-12-02T15:59:28Z' && run.status === 'completed' && run.conclusion === 'failure' &&
    job.id === 143605809182 && job.run_id === run.id && job.run_attempt === 1 && job.name === 'Unattended recovery release' &&
    job.status === 'completed' && job.conclusion === 'failure' && job.steps?.filter(s => s.conclusion === 'failure').length === 1 &&
    job.steps.some(s => s.conclusion === 'failure' && s.name === 'Revalidate policy, provenance, providers and recovery before automatic deployment'),
  'RECEIVER_OPERATOR_HISTORY_SCOPE_MISMATCH');
  const [pr, comment, repo, metadata] = await Promise.all([
    api.executor('/pulls/92'), api.executor(`/issues/comments/${proof.custodianAttestationId}`),
    api.executor(''), api.executor(`/actions/artifacts/${proof.auditId}`)
  ]);
  check(pr?.number === 92 && pr.merged === true && pr.merge_commit_sha === proof.executorSha &&
    pr.base?.ref === 'main' && pr.base.repo?.full_name === candidate.executorRepository &&
    comment?.id === proof.custodianAttestationId && comment.user?.id === releaseCustodian.id &&
    comment.user.login === releaseCustodian.login &&
    comment.issue_url === `https://api.github.com/repos/${candidate.executorRepository}/issues/92` &&
    comment.created_at === '2026-12-02T16:19:28Z' && comment.updated_at === comment.created_at &&
    typeof comment.body === 'string' && sha256(comment.body) === 'aab81cf5109af63462b6779910d080f7978a17489f5247796002924b0ff0c952',
  'RECEIVER_OPERATOR_RECOVERY_ATTESTATION_REQUIRED');
  const desc = validateArtifact(metadata, proof.runId, proof.executorSha, `production-release-audit-${proof.runId}-1`, repo.id);
  check(desc.id === proof.auditId && desc.digest === `sha256:${proof.archiveSha256}`, 'RECEIVER_OPERATOR_RECOVERY_AUDIT_MISMATCH');
  const bytes = await readGitHubArtifact(api, 'executor', desc, 'release-report.jsonl');
  check(sha256(bytes) === proof.auditSha256, 'RECEIVER_OPERATOR_RECOVERY_AUDIT_MISMATCH');
  const rows = bytes.toString('utf8').trim().split('\n').map(JSON.parse);
  const shape = rows.map(({ phase, key, operation, payloadShape, requestOutcome, requestHttpStatus, httpStatus, comparison, code }) =>
    [phase, key, operation, payloadShape, requestOutcome, requestHttpStatus, httpStatus, comparison, code]);
  const expected = [ ['receiver-configuration-requesting'], ...proof.acknowledgedKeys.flatMap(key => [
    ['receiver-configuration-key-requesting', key, 'PUT', 'value-only'],
    ['receiver-configuration-key-result', key, undefined, undefined, 'ACKNOWLEDGED', 200],
    ['receiver-configuration-readback-requesting', key, 'GET'],
    ['receiver-configuration-readback-result', key, undefined, undefined, undefined, undefined, 200, 'MATCH']
  ]), ['receiver-configuration-key-requesting', receiverAbsentKey, 'PUT', 'value-only'],
  ['receiver-configuration-key-result', receiverAbsentKey, undefined, undefined, 'REJECTED', 400],
  ['failed', undefined, undefined, undefined, undefined, undefined, undefined, undefined, 'PROVIDER_POST_REJECTED_INSPECT_BEFORE_RETRY'] ];
  // Trim unused columns without collapsing unknown fields within an operation.
  for (const row of shape) while (row.length && row.at(-1) === undefined) row.pop();
  check(objectDigest(shape) === objectDigest(expected) && objectDigest(rows[0].keys) === objectDigest(observed.affectedKeys) &&
    rows[0].incumbentRenderDeployId === proof.incumbent && rows[0].incumbentRevision === proof.revision &&
    rows[0].incumbentDatabaseResourceId === database && rows.every(row => row.releaseRunId === proof.runId &&
      row.releaseRunAttempt === 1 && row.executorSha === proof.executorSha && row.renderServiceId === service &&
      row.sha === candidate.sha && row.renderDeployId === undefined), 'RECEIVER_OPERATOR_RECOVERY_AUDIT_MISMATCH');
  return proof;
}

const healthFailure = Object.freeze({
  runId: receiverHealthFailureRunId, runAttempt: 1, originalConclusion: 'failure', historicalUnprovenEffects: 'UNKNOWN',
  executorSha: '4396a5882cad296bf5a40c02b0da9938a1fbf940', service, database,
  renderDeployId: 'dep-dc8867qjnfac73e4a97g', incumbent: receiverIncumbent.renderDeployId,
  deploymentStatus: 'update_failed', healthException: 'D10_EVIDENCE_CONFIGURED_WITHOUT_EXPLICIT_SELECTION',
  replacementLoginVerified: false,
  auditId: '15654029865', archiveSha256: '2b16ce03de48be83e81f9fcaaecb71d8e445739d05c03b93c57daa42d60a4ae6',
  auditSha256: '4807041419b7eb52cab291eec29827255243da4132b59d5c0ea76e3b99c0723a',
  readbackSha256: '91a361b901918f4ec04d81d0f14a5c8997ccd8d732a2652c64dd6be73333c8e6',
  diagnosisSha256: 'be754812f81509cdb400d46724bb071e67e6a67b2117f90314ba9336a47551c3',
  saveOnlySha256: 'e7c4ef3607b5851d03c8b704aed1aab6f30a4f4c6699c40052841385b9ccfc40',
  historySha256: 'a1a841db8ce59802bacf15603a6de0ef6a2b65f81003e7d8975cbf05abbb9706',
  custodianAttestationId: 7360034117
});

export async function reconcileReceiverHealthFailure(api, candidate, run, attempt, job) {
  validateReceiverPurpose(candidate);
  const proof = healthFailure;
  check(candidate.renderServiceId === service && candidate.releaseRunAttempt === 1 && String(run.id) === proof.runId &&
    attempt === 1 && run.run_number === 98 && run.run_attempt === 1 && run.head_sha === proof.executorSha &&
    run.created_at === '2026-12-02T20:34:58Z' && run.status === 'completed' && run.conclusion === 'failure' &&
    job.id === 143766247855 && job.run_id === run.id && job.run_attempt === 1 && job.name === 'Unattended recovery release' &&
    job.status === 'completed' && job.conclusion === 'failure' && job.steps?.filter(s => s.conclusion === 'failure').length === 1 &&
    job.steps.some(s => s.conclusion === 'failure' && s.name === 'Revalidate policy, provenance, providers and recovery before automatic deployment'),
  'RECEIVER_HEALTH_HISTORY_SCOPE_MISMATCH');
  const [pr, comment, repo, metadata] = await Promise.all([
    api.executor('/pulls/93'), api.executor(`/issues/comments/${proof.custodianAttestationId}`),
    api.executor(''), api.executor(`/actions/artifacts/${proof.auditId}`)
  ]);
  check(pr?.number === 93 && pr.merged === true && pr.merge_commit_sha === proof.executorSha &&
    pr.base?.ref === 'main' && pr.base.repo?.full_name === candidate.executorRepository &&
    comment?.id === proof.custodianAttestationId && comment.user?.id === releaseCustodian.id && comment.user.login === releaseCustodian.login &&
    comment.issue_url === `https://api.github.com/repos/${candidate.executorRepository}/issues/93` &&
    comment.created_at === '2026-12-02T21:57:56Z' && comment.updated_at === comment.created_at &&
    typeof comment.body === 'string' && sha256(comment.body) === '406708a7e7902df4e943a30960657247755723ba0c5f817684d9b9b0d713bba7',
  'RECEIVER_HEALTH_RECOVERY_ATTESTATION_REQUIRED');
  const desc = validateArtifact(metadata, proof.runId, proof.executorSha, `production-release-audit-${proof.runId}-1`, repo.id);
  check(desc.id === proof.auditId && desc.digest === `sha256:${proof.archiveSha256}`, 'RECEIVER_HEALTH_RECOVERY_AUDIT_MISMATCH');
  const bytes = await readGitHubArtifact(api, 'executor', desc, 'release-report.jsonl');
  check(sha256(bytes) === proof.auditSha256, 'RECEIVER_HEALTH_RECOVERY_AUDIT_MISMATCH');
  const rows = bytes.toString('utf8').trim().split('\n').map(JSON.parse);
  const phases = ['receiver-configuration-requesting', ...observed.affectedKeys.flatMap(() => [
    'receiver-configuration-key-requesting', 'receiver-configuration-key-result',
    'receiver-configuration-readback-requesting', 'receiver-configuration-readback-result']),
  'receiver-configuration-staged', 'receiver-render-requesting', 'receiver-render-requested', 'failed'];
  check(objectDigest(rows.map(x => x.phase)) === objectDigest(phases) &&
    rows.every(r => r.releaseRunId === proof.runId && r.releaseRunAttempt === 1 && r.executorSha === proof.executorSha &&
      r.renderServiceId === service && r.sha === candidate.sha) &&
    rows[0].incumbentRenderDeployId === proof.incumbent && rows[0].incumbentDatabaseResourceId === database &&
    objectDigest(rows[0].keys) === objectDigest(observed.affectedKeys) &&
    rows.at(-2).renderDeployId === proof.renderDeployId && rows.at(-2).sourceSha === candidate.sha &&
    rows.at(-1).renderDeployId === proof.renderDeployId && rows.at(-1).code === 'PROVIDER_DEPLOYMENT_FAILED_INSPECT_RELEASE_REPORT',
  'RECEIVER_HEALTH_RECOVERY_AUDIT_MISMATCH');
  observed.affectedKeys.forEach((key, index) => {
    const [request, result, inspection, readback] = rows.slice(1 + index * 4, 5 + index * 4);
    const absent = key === receiverAbsentKey;
    check([request, result, inspection, readback].every(r => r.key === key) &&
      request.operation === (absent ? 'DELETE' : 'PUT') && result.requestOutcome === 'ACKNOWLEDGED' &&
      result.requestHttpStatus === (absent ? 204 : 200) && inspection.operation === 'GET' &&
      readback.httpStatus === (absent ? 404 : 200) && readback.comparison === (absent ? 'ABSENT' : 'MATCH'),
    'RECEIVER_HEALTH_RECOVERY_AUDIT_MISMATCH');
  });
  return proof;
}

// Only the receiver-mode client calls this using fixed, read-only paths. The
// connection strings are compared in memory and never returned to the executor.
export async function readReceiverConfigurationBindings(read) {
  const [conn, roles, bp, staged, override] = await Promise.all([
    read(`/postgres/${database}/connection-info`), read(`/postgres/${database}/credentials`), read(`/blueprints/${blueprint}`),
    read(`/services/${service}/env-vars/DATABASE_URL`), read(`/services/${service}/env-vars/ConnectionStrings__Default`, true)
  ]);
  check(bp?.id === blueprint && bp.status === 'paused' && bp.autoSync === false &&
    bp.resources?.some(x => x.id === service) && bp.resources?.some(x => x.id === database) &&
    Array.isArray(roles) && roles.length === 2 && roles.some(x => x.username === original && x.default === false) &&
    roles.some(x => x.username === replacement && x.default === true) && override === null &&
    staged?.key === 'DATABASE_URL' && typeof staged.value === 'string' && staged.value === conn?.internalConnectionString,
  'RECEIVER_CONFIG_DATABASE_BINDINGS_DRIFT');
  let url;
  try { url = new URL(staged.value); } catch { /* keep error redacted */ }
  check(url && ['postgres:', 'postgresql:'].includes(url.protocol) && url.hostname === database &&
    url.pathname === '/aqualifestyle' && url.username === replacement && !!url.password &&
    ['', '5432'].includes(url.port) && !url.search && !url.hash, 'RECEIVER_CONFIG_DATABASE_BINDINGS_DRIFT');
  return true;
}

export async function verifyReconciledReceiverState(api, candidate, fact, deploymentHistory, recovery) {
  validateReceiverPurpose(candidate);
  const { custodianReviewId, custodianAttestationId, reconciliationSha256, ...record } = fact ?? {};
  check(candidate.renderServiceId === service && custodianReviewId === approvalPr.reviewId && custodianAttestationId === attestation.id &&
    reconciliationSha256 === proofDigest && objectDigest(record) === proofDigest, 'RECEIVER_CONFIG_RECONCILIATION_REQUIRED');
  check(recovery === undefined || objectDigest(recovery) === objectDigest(healthFailure), 'RECEIVER_HEALTH_RECOVERY_PROOF_REQUIRED');
  const verifyHistory = async () => {
    const rows = await deploymentHistory(api, 'render');
    check(rows.every(row => Number.isFinite(Date.parse(row.createdAt))) &&
      new Set(rows.map(row => row.id)).size === rows.length && rows.filter(row => row.status === 'live').length === 1 &&
      !rows.some(row => ['created', 'queued', 'build_in_progress', 'pre_deploy_in_progress', 'update_in_progress'].includes(row.status)),
    'RECEIVER_CONFIG_DEPLOYMENT_HISTORY_DRIFT');
    const recent = rows.filter(row => Date.parse(row.createdAt) >= Date.parse(observed.historySince)).map(row =>
      ({ id: row.id, status: row.status, revision: row.commit?.id, createdAt: row.createdAt }));
    check(objectDigest(recent) === (recovery?.historySha256 ?? observed.historySha256), 'RECEIVER_CONFIG_DEPLOYMENT_HISTORY_DRIFT');
  };
  await verifyHistory();
  const settings = {};
  for (const key of observed.affectedKeys) {
    if (recovery && key === receiverAbsentKey) {
      check(await api.receiverRecoverySettingAbsent(key) === true, 'RECEIVER_CONFIG_SETTING_DRIFT');
      settings[key] = null;
      continue;
    }
    const row = await api.renderReceiverOutcome(`/services/${service}/env-vars/${key}`);
    check(row?.httpStatus === 200 && row.body?.key === key && typeof row.body.value === 'string',
      'RECEIVER_CONFIG_SETTING_UNVERIFIED');
    settings[key] = row.body.value;
  }
  check(objectDigest(settings) === (recovery ? objectDigest(receiverSettings) : observed.settingsSha256), 'RECEIVER_CONFIG_SETTING_DRIFT');
  if (recovery) {
    check(await api.receiverOperatorFallbackAbsent() === true, 'RECEIVER_CLEAN_START_FALLBACK_UNVERIFIED');
    for (const key of receiverRecoveryAbsentKeys)
      check(await api.receiverRecoverySettingAbsent(key) === true, 'RECEIVER_CLEAN_START_EVIDENCE_PRESENT');
  }
  check(await api.receiverConfigurationBindings() === true, 'RECEIVER_CONFIG_DATABASE_BINDINGS_DRIFT');
  await verifyHistory();
}
