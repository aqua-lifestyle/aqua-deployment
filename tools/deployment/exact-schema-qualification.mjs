import { readFileSync } from 'node:fs';
import { GitHubEvidenceDenied, objectDigest, sha256, validateArtifact, readGitHubArtifact, readGitHubArtifactFiles, readGitBlob } from './github-evidence.mjs';
import { receiverReleaseMode, validateReceiverPurpose } from './receiver-release.mjs';
import { interruptedSuccessorRunId, failedSuccessorRenderRunId, validateSuccessorEffectContext,
  validateInterruptedSuccessorRecord, validateFailedSuccessorRenderRecord } from './historical-release-reconciliation.mjs';

export const exactSchemaMode = 'aqgreen-m58-m60-qualification-v1';
export const exactSchemaSha = 'd732f1c4e05cf34780aebafa4347ae887bfbfbe5';
export const exactSchemaCiRun = '46193211676';
export const releaseCustodian = Object.freeze({ login: 'aqualifestyleclub', id: 307076734 });
const failedRunId = '45373150714';
const failedSource = '58b18b2f5a76769a660c2ae834bd6e0c02263ebf';
const failedExecutor = 'd86ae6d326d5f3b4070b70140e216d6eb5b73f9c';
const failedJob = 'job-dc2maq3rjlhs73d5jo60';
const migratorSources = Object.freeze({
  'Program.cs': 'e0669432fc13dee5625fb35521a634292092875ec169622f7b944b8c6e4df402',
  'MultiTenantMigrateExecuter.cs': 'd4d80a17e8642fe4319a756e35cc66aa044e1087ab1ada5d313c21a6b93497c8',
  'AqualLifeStyleMigratorModule.cs': '0a6cd22b966eb99328f85968ddc41a7447f61c3866b072a05375943cc064d992'
});
const incident = Object.freeze({ recordId: 'AQG-REC-45373150714-1', conclusion: 'failure', terminalJobStatus: 'failed',
  renderDeployId: 'dep-dc2mac6c6qcc73ff3ij0', auditId: '14910512012',
  archiveDigest: 'sha256:b8aa760b8d4f9f36c341bfd25150cdc1eba75aab4a8f8de58b50ec0b3a7f2c9d',
  auditDigest: '3d1824828fc8ee4ab2f9bb487affa59a72a8bf2a7001e52d8b2613ee7eb68103',
  logObservationDigest: 'f9745d9e3bc27e5ce4ec4581505fd48170332f9499f030a14c17620db28bb22f',
  canceledAt: '2026-11-24T10:22:39.829473727Z',
  acknowledgementId: 7253417051, acknowledgedAt: '2026-11-29T08:55:12Z',
  acknowledgementDigest: '23687818ae56f98bc47449b0e31b08e79d52cce3a9025471eafb55694144ef15' });
const check = (ok, code) => { if (!ok) throw new GitHubEvidenceDenied(code); };
const exact = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(key => Object.hasOwn(o, key));
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const id = value => Number.isSafeInteger(value) && value > 0;
const time = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value) ?
  Date.parse(value) : NaN;

export function validateExactSchemaPurpose(q) {
  check(q.exactSchemaQualification === exactSchemaMode && q.qualificationOnly === true && q.sha === exactSchemaSha &&
    q.ciRunId === exactSchemaCiRun && q.releaseRunAttempt === 1 &&
    ['backendSuccessor', 'combinedRelease', 'frontendRelease', 'memberRelease', 'prospectiveMode', 'prospectiveRecovery']
      .every(key => q[key] === undefined), 'EXACT_SCHEMA_QUALIFICATION_SCOPE_REQUIRED');
}

export const isExactSchemaIncident = (q, runId) => q.exactSchemaQualification === exactSchemaMode && String(runId) === failedRunId;
const predecessorIds = Object.freeze([interruptedSuccessorRunId, failedSuccessorRenderRunId]);
export const exactSchemaHistoryRunIds = Object.freeze([...predecessorIds, failedRunId]);

// The already-authenticated admission of run 90 retained these exact historical
// observations. Carry them as facts only, never as continuation or live state.
export function validateExactSchemaPriorEffects(plan, executions) {
  const staged = validateInterruptedSuccessorRecord(), failed = validateFailedSuccessorRenderRecord();
  check(Array.isArray(executions) && executions.length === predecessorIds.length &&
    executions.every((execution, index) => String(execution?.run?.id) === predecessorIds[index]),
  'EXACT_HISTORY_PRIOR_EXECUTIONS_REQUIRED');
  const [stageRun, failedRun] = executions.map(({ run, attempt, production }) => validateSuccessorEffectContext(run, attempt, production));
  const rows = plan?.historicalReconciliations;
  check(Array.isArray(rows), 'EXACT_HISTORY_PRIOR_EFFECTS_REQUIRED');
  const facts = [stageRun, failedRun].map((run, index) => {
    const matches = rows.filter(row => row?.runId === run.id);
    const row = matches[0], audit = index === 0 ? staged.originalAudit : failed.audit;
    check(matches.length === 1 && row.runAttempt === 1 && row.executorSha === run.executorSha &&
      ['artifactId', 'archiveSha256', 'rowsSha256'].every(k => row[k] === audit[k]) &&
      row.originalConclusion === 'failure' && row.terminalFailureCode === run.terminalCode &&
      ['successfulFullReleasePredecessor', 'automaticResumeAuthorized', 'replayAuthority', 'deploymentAuthority',
        'migrationAuthority', 'financialAuthority', 'configurationTriggeredRestartAbsenceEstablished'].every(k => row[k] === false),
    'EXACT_HISTORY_PRIOR_EFFECTS_MISMATCH');
    return Object.freeze(row);
  });
  const [stagedFact, failedFact] = facts;
  check(stagedFact.outcome === staged.scope.outcome && stagedFact.payload === 'MATCH' && stagedFact.pin === 'UNVERIFIED' &&
    stagedFact.renderHistorySha256 === staged.diagnostic.renderHistorySha256 &&
    failedFact.outcome === failed.scope.outcome && failedFact.renderStatus === 'update_failed' &&
    failedFact.renderDeployId === failed.renderObservation.targetDeployId && failedFact.sourceSha === failed.source.sha &&
    failedFact.priorHistorySha256 === stagedFact.renderHistorySha256 &&
    failedFact.expectedHistorySha256 === failed.renderObservation.expectedFullHistoryAfterTargetSha256 &&
    failedFact.currentStagedConfiguration === 'UNVERIFIED' && failedFact.providerIssuedFailureReason === 'UNKNOWN' &&
    failedFact.noMigratorRequestByThisRun === true && failedFact.noVercelRequestByThisRun === true,
  'EXACT_HISTORY_PRIOR_EFFECTS_MISMATCH');
  return Object.freeze(facts);
}

async function readExactIncidentPlan(api, q, run, admissionId, repositoryId) {
  const artifact = validateArtifact(await api.executor(`/actions/artifacts/${admissionId}`), failedRunId, failedExecutor,
    `verified-admission-${failedRunId}-1`, repositoryId);
  check(artifact.id === admissionId && artifact.digest === 'sha256:71db9ed31f22be78fe19e284a1b5c29b8ef56673b12040362f7c0c56c88cbab2',
    'EXACT_HISTORY_ADMISSION_ARTIFACT_MISMATCH');
  const files = await readGitHubArtifactFiles(api, 'executor', artifact, ['admission-receipt.json', 'evidence-plan.json']);
  check(sha256(files['admission-receipt.json']) === '59d7ea8ac65391d71b652cca7f752f88ce8903b4ccc136c4518e6ddde3671f88' &&
    sha256(files['evidence-plan.json']) === 'e9f50f57dfd04803cc9f4063b9e7d03ff9858352141ac74d37ddf13d34da7caf',
  'EXACT_HISTORY_ADMISSION_CONTENT_MISMATCH');
  const receipt = JSON.parse(files['admission-receipt.json']), plan = JSON.parse(files['evidence-plan.json']);
  check(receipt.releaseRunId === failedRunId && receipt.releaseRunAttempt === run.run_attempt && receipt.executorSha === failedExecutor &&
    receipt.sha === failedSource && receipt.qualificationOnly === false && receipt.repository === q.repository &&
    receipt.executorRepository === q.executorRepository &&
    ['renderServiceId', 'vercelProjectId', 'vercelTeamId'].every(k => receipt[k] === q[k]) &&
    receipt.policySha256 === plan.policySha256, 'EXACT_HISTORY_ADMISSION_SCOPE_MISMATCH');
  return plan;
}

export async function reconcileExactSchemaHistory(api, q, readExecution, getAudit) {
  validateExactSchemaPurpose(q);
  return reconcilePinnedHistory(api, q, readExecution, getAudit, exactSchemaMode);
}

// Receiver admission must account for the same authenticated historical effects
// as schema qualification. This records facts only; current provider state stays
// unverified and ordinary receiver baseline checks remain mandatory.
export async function reconcileReceiverPriorHistory(api, q, readExecution, getAudit) {
  validateReceiverPurpose(q);
  check(q.releaseRunAttempt === 1 && q.exactSchemaQualification === undefined &&
    q.prospectiveMode === undefined, 'RECEIVER_HISTORY_SCOPE_REQUIRED');
  return reconcilePinnedHistory(api, q, readExecution, getAudit, receiverReleaseMode);
}

async function reconcilePinnedHistory(api, q, readExecution, getAudit, purpose) {
  const executions = await Promise.all(exactSchemaHistoryRunIds.map(readExecution));
  check(executions.every(Boolean), 'EXACT_HISTORY_PRIOR_EXECUTIONS_REQUIRED');
  const { run, attempt, production } = executions.at(-1);
  const proof = await reconcilePinnedIncident(api, q, run, attempt, production, () => getAudit(run, attempt), purpose);
  const repository = await api.executor('');
  const artifactId = '14909133666';
  const plan = await readExactIncidentPlan(api, q, run, artifactId, repository.id);
  return Object.freeze({ ...proof, predecessorAdmissionArtifactId: artifactId,
    priorEffects: validateExactSchemaPriorEffects(plan, executions.slice(0, -1)), currentProviderState: 'UNVERIFIED' });
}

// The protected merge pins the sanitized provider finding; no mutable dashboard
// result or free-form comment alone is a substitute for the immutable audit.
export async function reconcileExactSchemaIncident(api, q, run, attempt, production, getAudit) {
  validateExactSchemaPurpose(q);
  return reconcilePinnedIncident(api, q, run, attempt, production, getAudit, exactSchemaMode);
}

async function reconcilePinnedIncident(api, q, run, attempt, production, getAudit, purpose) {
  if (purpose === exactSchemaMode) validateExactSchemaPurpose(q);
  else {
    validateReceiverPurpose(q);
    check(q.releaseRunAttempt === 1 && q.exactSchemaQualification === undefined &&
      q.prospectiveMode === undefined, 'RECEIVER_HISTORY_SCOPE_REQUIRED');
  }
  check(String(run.id) === failedRunId && attempt === 1 && run.run_attempt === 1 && run.run_number === 90 &&
    (purpose === exactSchemaMode ? isExactSchemaIncident(q, run.id) : q.receiverDeployment === receiverReleaseMode) &&
    run.head_sha === failedExecutor && run.status === 'completed' && run.conclusion === incident.conclusion &&
    run.created_at === '2026-11-24T10:16:08Z' && production.id === 138373327199 &&
    production.run_id === run.id && production.run_attempt === 1 && production.status === 'completed' &&
    production.name === 'Unattended recovery release' && production.conclusion === 'failure' &&
    production.steps?.filter(s => s.conclusion === 'failure').length === 1 && production.steps.some(s =>
      s.name === 'Revalidate policy, provenance, providers and recovery before automatic deployment' && s.conclusion === 'failure'),
  'EXACT_HISTORY_RUN_MISMATCH');
  const { artifactId, runId, sha } = await getAudit();
  check(artifactId === incident.auditId && runId === failedRunId && sha === failedExecutor, 'EXACT_HISTORY_ARTIFACT_MISMATCH');
  const repository = await api.executor('');
  const descriptor = validateArtifact(await api.executor(`/actions/artifacts/${artifactId}`), runId, sha,
    `production-release-audit-${failedRunId}-1`, repository.id);
  check(descriptor.id === incident.auditId && descriptor.digest === incident.archiveDigest, 'EXACT_HISTORY_ARTIFACT_MISMATCH');
  const bytes = await readGitHubArtifact(api, 'executor', descriptor, 'release-report.jsonl');
  check(sha256(bytes) === incident.auditDigest, 'EXACT_HISTORY_AUDIT_MISMATCH');
  const rows = bytes.toString('utf8').trim().split('\n').map(line => JSON.parse(line));
  const phases = ['evidence-selected', 'backend-baseline-selected', 'backend-decision-verified', 'backend-classified',
    'backend-successor-staging', 'backend-successor-staged', 'backend-render-requesting', 'backend-render-requested',
    'backend-render-ready', 'backend-schema-job-requesting', 'backend-schema-job-created', 'failed'];
  check(objectDigest(rows.map(r => r.phase)) === objectDigest(phases) && rows.every(r =>
    r.releaseRunId === failedRunId && r.releaseRunAttempt === 1 && r.sha === failedSource && r.executorSha === failedExecutor &&
    r.repository === q.repository && r.renderServiceId === q.renderServiceId && r.vercelProjectId === q.vercelProjectId &&
    r.vercelTeamId === q.vercelTeamId && r.ciRunId === '44236824305' && r.ciRunAttempt === 4) &&
    rows[8].renderDeployId === incident.renderDeployId && rows[8].renderSha === failedSource &&
    rows[9].startCommand === 'dotnet migrator/AqualLifeStyle.Migrator.dll' && rows[10].jobId === failedJob &&
    rows[11].code === 'PROVIDER_DEPLOYMENT_FAILED_INSPECT_RELEASE_REPORT', 'EXACT_HISTORY_AUDIT_SCOPE_MISMATCH');
  const comment = await api.gh(`/issues/comments/${incident.acknowledgementId}`);
  check(comment?.id === incident.acknowledgementId && comment.user?.login === releaseCustodian.login &&
    comment.user?.id === releaseCustodian.id && comment.created_at === incident.acknowledgedAt &&
    comment.updated_at === incident.acknowledgedAt &&
    comment.issue_url === `https://api.github.com/repos/${q.repository}/issues/139` &&
    typeof comment.body === 'string' && sha256(comment.body) === incident.acknowledgementDigest,
  'EXACT_HISTORY_CUSTODIAN_ACCEPTANCE_REQUIRED');
  for (const [name, expected] of Object.entries(migratorSources)) {
    const path = `AqualLifeStyle/9.4.2/aspnet-core/src/AqualLifeStyle.Migrator/${name}`;
    const source = await api.gh(`/contents/${path}?ref=${failedSource}`);
    check(source?.type === 'file' && source.path === path && source.encoding === 'base64' &&
      Number.isSafeInteger(source.size) && source.size > 0 && source.size <= 32768 &&
      typeof source.content === 'string' && source.content.length < 48000, 'EXACT_HISTORY_MIGRATOR_SOURCE_MISMATCH');
    const content = Buffer.from(source.content, 'base64');
    check(content.length === source.size && sha256(content) === expected, 'EXACT_HISTORY_MIGRATOR_SOURCE_MISMATCH');
  }
  return Object.freeze({ ...incident, runId, runAttempt: 1, sourceSha: failedSource, jobId: failedJob,
    purpose, staged: true, renderWentLive: true, jobCreated: true,
    canceledAtPromptBeforeMigration: true, migrationAttributedToJob: false, restartRequestedByRun: false,
    frontendRequestedByRun: false, currentDatabaseVerified: false, deploymentAuthority: false });
}

const migrationDir = 'AqualLifeStyle/9.4.2/aspnet-core/src/AqualLifeStyle.EntityFrameworkCore/Migrations';
const artifactDir = 'tools/deployment/sql/aqgreen-m58-m60';
export const exactSchemaMigrations = Object.freeze([
  [58, '20261128123707_AddAQGreenAdministratorAdmission', 'bef29e101d3108bf8a788308e645bc4db7ca50c383585e0f6956f894a8b101b6',
    'a8551f05b2cea242ff2f04a337fd7dd2df8bac76', 'ddd221a5b33e054ad288e7c1d1364d7d8c8ba54dcc8535abfae3f8bc6bf1e252'],
  [59, '20261128142657_GuardAQGreenHistoricalReviewCancellation', '0808538b2cda1f2b37ecc47e49fa4df806e82471ab503cac491d5805428507e6',
    'c6abb9284016293e14743b391e60641a88bb246c', 'fe5aa46d588f72245055eec8de6cab3e5367a377eaff495ab33e8f212351a0ff'],
  [60, '20261128175927_BindVerifiedAQGreenHistoricalCounts', '52444d7a0960d0a36f54cb7938af244983baeea67f389c9716046cb620b9c371',
    '36fe41b12de1fcdcee279391b1bdcf2cb80f3e6f', '33aeb02b0fbdbaae09ad80a69a9449d473d5dd4009c890fc8170b335a4235418']
].map(([sequence, id, sqlSha256, artifactBlobSha, definitionSha256]) => Object.freeze({ sequence, id,
  sqlSha256, artifactBlobSha, artifactPath: `${artifactDir}/${sequence}.sql`, definitionSha256, definitionPath: `${migrationDir}/${id}.cs` })));
const verifiedSqlPlans = new WeakSet();

export function verifyExactSchemaSqlArtifacts(q, sourceDir, {
  readDefinitionDigest = (dir, sha, path) => sha256(readGitBlob(dir, sha, path).bytes), readArtifact = readGitBlob
} = {}) {
  validateExactSchemaPurpose(q);
  const migrations = exactSchemaMigrations.map(pin => {
    check(readDefinitionDigest(sourceDir, q.sha, pin.definitionPath) === pin.definitionSha256,
      'EXACT_SCHEMA_MIGRATION_DEFINITION_MISMATCH');
    const artifact = readArtifact('.', q.executorSha, pin.artifactPath);
    check(Buffer.isBuffer(artifact?.bytes), 'EXACT_SCHEMA_SQL_ARTIFACT_REQUIRED');
    const sqlSha256 = sha256(artifact.bytes);
    check(artifact.blobSha === pin.artifactBlobSha && sqlSha256 === pin.sqlSha256, 'EXACT_SCHEMA_SQL_ARTIFACT_MISMATCH');
    return Object.freeze({ ...pin, sqlSha256, artifactBlobSha: artifact.blobSha });
  });
  const plan = Object.freeze({ sourceSha: q.sha, executorSha: q.executorSha, migrations: Object.freeze(migrations) });
  verifiedSqlPlans.add(plan);
  return plan;
}
const beforeHistory = '047279252e2f35e84038dba4a8405430b60f4741e85c95cd9198e2406fe8e782';
const afterHistory = '25f1642de354629ca07950ac88a5bd8b9fafc070daeb23484b3d79495f94bdd8';
const beforeSchema = '27c55cd3dfbb93319aeeb17b463912fc7c366367a056aee7d0fc7aa629ad3664';
const afterSchema = '72d2390fbbaf8a89c1d7d674a8559775955429e14307241e7ef65e4c103ef105';
// Expected commissioned identity, not a live or historical SQL observation.
const expectedDatabase = '1be505af7b4ba8efd991448f8ab301c771deb4c962c5eb02c459b14bd6f0c6fe';

export function readExactSchemaReadback() {
  // Only the exact, owner-approved protected checkout can supply this file.
  // No file is shipped in this PR and there is no dispatch/environment input.
  try {
    const bytes = readFileSync(new URL('../../governance/aqgreen-m58-m60-readback.json', import.meta.url));
    check(bytes.length <= 32768, 'EXACT_SCHEMA_READBACK_INVALID');
    return JSON.parse(bytes);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new GitHubEvidenceDenied('EXACT_SCHEMA_READBACK_INVALID');
  }
}

export function validateExactSchemaReadback(bundle, q, history, sqlPlan, now = Date.now) {
  validateExactSchemaPurpose(q);
  check(history?.recordId === incident.recordId && history.runId === failedRunId && history.auditDigest === incident.auditDigest &&
    history.purpose === exactSchemaMode && history.currentProviderState === 'UNVERIFIED' &&
    objectDigest(history.priorEffects?.map(row => row.runId) ?? []) === objectDigest(predecessorIds),
  'EXACT_SCHEMA_RECONCILED_HISTORY_REQUIRED');
  check(exact(bundle, ['contract', 'sourceSha', 'renderServiceId', 'vercelProjectId', 'vercelTeamId',
    'migrations', 'before', 'compatibility', 'recovery', 'authorization', 'operation', 'after']), 'EXACT_SCHEMA_READBACK_REQUIRED');
  check(verifiedSqlPlans.has(sqlPlan) && sqlPlan.sourceSha === q.sha && sqlPlan.executorSha === q.executorSha,
    'EXACT_SCHEMA_VERIFIED_SQL_REQUIRED');
  const migrationPlanSha256 = objectDigest(sqlPlan.migrations);
  check(bundle.contract === 'aqua.exact-schema-first-readback-v1' && bundle.sourceSha === q.sha &&
    ['renderServiceId', 'vercelProjectId', 'vercelTeamId'].every(k => bundle[k] === q[k]) &&
    objectDigest(bundle.migrations) === migrationPlanSha256, 'EXACT_SCHEMA_SOURCE_OR_SQL_MISMATCH');
  const { before, after, compatibility, recovery, authorization, operation } = bundle;
  for (const [row, count, historyDigest, schema] of [[before, 57, beforeHistory, beforeSchema], [after, 60, afterHistory, afterSchema]]) {
    check(exact(row, ['databaseIdentitySha256', 'apiMappingEvidenceSha256', 'observedAt', 'observerId',
      'history', 'schemaSha256', 'catalogEvidenceSha256', ...(count === 60 ? ['operationSha256'] : [])]) &&
      row.databaseIdentitySha256 === expectedDatabase &&
      digest(row.apiMappingEvidenceSha256) && digest(row.catalogEvidenceSha256) && id(row.observerId) &&
      Array.isArray(row.history) && row.history.length === count && row.history.every(x => typeof x === 'string') &&
      objectDigest(row.history) === historyDigest && row.schemaSha256 === schema, 'EXACT_SCHEMA_DATABASE_STATE_MISMATCH');
  }
  const beforeSha256 = objectDigest(before);
  check(exact(compatibility, ['beforeSha256', 'reviewedAt', 'evidenceSha256', 'constraintsAndDataCompatible',
    'receiveOnlyFenceVerified', 'concurrentWritersExcluded', 'd10AndCleanStartBindingsVerified']) && compatibility.beforeSha256 === beforeSha256 &&
    digest(compatibility.evidenceSha256) && compatibility.constraintsAndDataCompatible === true &&
    compatibility.receiveOnlyFenceVerified === true && compatibility.concurrentWritersExcluded === true &&
    compatibility.d10AndCleanStartBindingsVerified === true,
  'EXACT_SCHEMA_COMPATIBILITY_REQUIRED');
  check(exact(recovery, ['mode', 'rehearsedAt', 'sourceSha', 'migrationPlanSha256', 'startingHistorySha256',
    'startingSchemaSha256', 'targetHistorySha256', 'targetSchemaSha256', 'restoreProvenanceSha256', 'evidenceSha256',
    'isolatedRestore', 'heldRecoveryVerified', 'auditAndPaymentEvidencePreserved']) &&
    recovery.mode === 'hold-preserving-forward-recovery' && recovery.sourceSha === q.sha &&
    recovery.migrationPlanSha256 === migrationPlanSha256 && recovery.startingHistorySha256 === beforeHistory &&
    recovery.startingSchemaSha256 === beforeSchema && recovery.targetHistorySha256 === afterHistory &&
    recovery.targetSchemaSha256 === afterSchema && digest(recovery.restoreProvenanceSha256) && digest(recovery.evidenceSha256) &&
    recovery.isolatedRestore === true && recovery.heldRecoveryVerified === true && recovery.auditAndPaymentEvidencePreserved === true,
  'EXACT_SCHEMA_REHEARSED_RECOVERY_REQUIRED');
  check(exact(authorization, ['authorizedAt', 'expiresAt', 'ownerId', 'scope', 'beforeSha256', 'compatibilitySha256',
    'recoverySha256', 'migrationPlanSha256', 'operatorId', 'reviewerId']) && authorization.ownerId === releaseCustodian.id &&
    authorization.scope === 'one-database-reviewed-sql-only' && authorization.beforeSha256 === beforeSha256 &&
    authorization.compatibilitySha256 === objectDigest(compatibility) && authorization.recoverySha256 === objectDigest(recovery) &&
    authorization.migrationPlanSha256 === migrationPlanSha256 && id(authorization.operatorId) &&
    authorization.reviewerId === after.observerId && authorization.operatorId !== after.observerId,
  'EXACT_SCHEMA_OPERATION_AUTHORIZATION_REQUIRED');
  check(exact(operation, ['authorizationSha256', 'operatorId', 'databaseIdentitySha256', 'migrations', 'outcome',
    'startedAt', 'completedAt', 'evidenceSha256', 'databaseCount', 'mode', 'seeded', 'enumeratedTenants']) &&
    operation.authorizationSha256 === objectDigest(authorization) && operation.operatorId === authorization.operatorId &&
    operation.databaseIdentitySha256 === expectedDatabase && objectDigest(operation.migrations) === migrationPlanSha256 &&
    operation.outcome === 'completed' && operation.databaseCount === 1 && operation.mode === 'reviewed-sql-only' &&
    operation.seeded === false && operation.enumeratedTenants === false && digest(operation.evidenceSha256) &&
    after.operationSha256 === objectDigest(operation),
  'EXACT_SCHEMA_MIGRATION_COMPLETION_REQUIRED');
  const current = now();
  const [pre, compat, rehearsal, approved, start, complete, post, expires] = [before.observedAt, compatibility.reviewedAt,
    recovery.rehearsedAt, authorization.authorizedAt, operation.startedAt, operation.completedAt, after.observedAt,
    authorization.expiresAt].map(time);
  check([current, pre, compat, rehearsal, approved, start, complete, post, expires].every(Number.isFinite) &&
    current - pre <= 86400000 && current - rehearsal <= 86400000 && expires > current && expires - approved <= 86400000 &&
    pre <= compat && compat <= approved && rehearsal <= approved && approved < start && start <= complete &&
    complete < post && post <= current && before.apiMappingEvidenceSha256 === after.apiMappingEvidenceSha256,
  'EXACT_SCHEMA_EVIDENCE_ORDER_OR_FRESHNESS_INVALID');
  return Object.freeze({ mode: exactSchemaMode, readbackSha256: objectDigest(bundle), historySha256: objectDigest(history),
    migrationPlanSha256, sqlArtifacts: sqlPlan.migrations, outcome: 'SCHEMA_FIRST_EVIDENCE_VERIFIED_FOR_QUALIFICATION_ONLY' });
}
