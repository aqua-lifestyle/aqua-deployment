import { createHash } from 'node:crypto';
import { objectDigest } from './github-evidence.mjs';

export const receiverReleaseMode = 'aqgreen-m57-m60-receiver-v1';
export const receiverSourceSha = 'a52af868e11e46e32fda4df5936e9f76682a1625';
export const receiverAssemblySha256 = '9a27b24803ec77894848d9733c113a9882bd4c6328256d4c29e81b57ec19df67';
// This is the authenticated successful full-release history descriptor. It is
// not the Render deployment serving when this receiver starts; that live
// baseline is independently pinned below and re-read from Render at execution.
export const receiverHistoricalSuccessfulRelease = Object.freeze({ runId: '43429695806',
  runAttempt: 1, sha: 'e42e5288502085368eb1c7c9017643f63f9d2b19', artifactId: '14040001166' });
export const receiverHistoricalReconciliationSha256 = '1e8f1f85a5a6d36f80027f0bf8ebf5f0495a9a31bdde238376f6c860633312bb';
export const receiverIncumbent = Object.freeze({
  renderDeployId: 'dep-dc3skenf3r2c739j7f00',
  revision: '3de9821abed8bc57d8f86401f123f911641b734a',
  githubDeploymentId: 8077727073,
  githubDeploymentStatusId: 23198523948,
  githubDeploymentCreatedAt: '2026-11-26T05:57:15Z',
  githubDeploymentSucceededAt: '2026-11-26T05:58:49Z',
  githubDeploymentTargetUrl: 'https://dashboard.render.com/web/srv-d9f0k8e1a83c73d8n1b0/deploys/dep-dc3skenf3r2c739j7f00',
  databaseResourceId: 'dpg-d9f0jne1a83c73d8m780-a',
  m57Readback: Object.freeze({
    record: 'AQG-REC-45373150714-1',
    observedAt: '2026-11-29T19:35:37.218891Z',
    migrationCount: 57,
    readbackSha256: '1a3b50f0672f7fd3d46bb4cc03b132a284f49094372f671a4d297b6a6b7b0a67',
    databaseIdentitySha256: '1be505af7b4ba8efd991448f8ab301c771deb4c962c5eb02c459b14bd6f0c6fe',
    migrationHistorySha256: '047279252e2f35e84038dba4a8405430b60f4741e85c95cd9198e2406fe8e782',
    d10SchemaSha256: '27c55cd3dfbb93319aeeb17b463912fc7c366367a056aee7d0fc7aa629ad3664'
  })
});
export const receiverAbsentKey = 'App__YocoCutover__OperatorUserId';
export const receiverSettings = Object.freeze({
  AQUA_API_ARTIFACT: 'M57-M60',
  'App__YocoCutover__Enabled': 'true',
  [receiverAbsentKey]: null,
  'App__BackgroundJobs__Enabled': 'false',
  'App__WeeklyCommissions__Enabled': 'false',
  'App__EntryMonthlyObligations__Enabled': 'false',
  'App__AutomaticPayouts__Enabled': 'false',
  'App__FinancialOperations__Enabled': 'false',
  'AQGreenV2Demo__Enabled': 'false',
  'AQGreenV2Pilot__Enabled': 'false',
  'App__AQGreenV2__Commissioning__Enabled': 'false',
  'App__AQGreenV2__VerificationEmail__Enabled': 'false',
  'App__Recovery__Enabled': 'false'
});
export const receiverWriteKeys = Object.freeze(Object.keys(receiverSettings));
export class ReceiverReleaseDenied extends Error {}
const check = (ok, code) => { if (!ok) throw new ReceiverReleaseDenied(code); };
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const exact = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).sort().join(',') === [...keys].sort().join(',');
const objectEquals = (left, right) => left && typeof left === 'object' && !Array.isArray(left) &&
  JSON.stringify(Object.fromEntries(Object.entries(left).sort(([a], [b]) => a.localeCompare(b)))) ===
  JSON.stringify(Object.fromEntries(Object.entries(right).sort(([a], [b]) => a.localeCompare(b))));

export function validateReceiverPurpose(identity) {
  check(identity?.receiverDeployment === receiverReleaseMode && identity.qualificationOnly === false &&
    identity.sha === receiverSourceSha && identity.prospectiveMode === undefined &&
    identity.backendSuccessor === undefined && identity.combinedRelease === undefined &&
    identity.frontendRelease === undefined && identity.memberRelease === undefined,
  'RECEIVER_RELEASE_SCOPE_REQUIRED');
}

export function validateReceiverBuild(build, identity) {
  validateReceiverPurpose(identity);
  check(exact(build, ['sourceSha', 'artifact', 'assemblySha256']) && build.sourceSha === receiverSourceSha &&
    build.sourceSha === identity.sha && build.artifact === 'M57-M60' &&
    build.assemblySha256 === receiverAssemblySha256,
  'RECEIVER_BUILD_IDENTITY_MISMATCH');
  return build;
}

export function validateReceiverHistoricalPlan(identity, plan, requireReconciliation = true) {
  const baseline = plan?.baseline;
  const verifiedBaseline = plan?.verifiedReleases?.find(row => row.runId === receiverHistoricalSuccessfulRelease.runId &&
    row.runAttempt === receiverHistoricalSuccessfulRelease.runAttempt);
  const reconciliation = plan?.receiverHistoricalReconciliation;
  check(plan?.policySha256 === identity.policySha256 && exact(baseline,
    ['artifactId', 'runId', 'runAttempt', 'sha']) &&
    objectEquals(baseline, receiverHistoricalSuccessfulRelease) && verifiedBaseline &&
    verifiedBaseline.sha === receiverHistoricalSuccessfulRelease.sha &&
    verifiedBaseline.artifactId === receiverHistoricalSuccessfulRelease.artifactId &&
    (!requireReconciliation || reconciliation?.runId === '45373150714' && reconciliation.runAttempt === 1 &&
      reconciliation.recordId === 'AQG-REC-45373150714-1' &&
      reconciliation.purpose === receiverReleaseMode && reconciliation.currentProviderState === 'UNVERIFIED' &&
      objectDigest(reconciliation) === receiverHistoricalReconciliationSha256) &&
    plan.resume === null && Array.isArray(plan.resumeChain) && plan.resumeChain.length === 0 &&
    plan.firstReleaseRecoveryEvidenceSha256 === null,
  'RECEIVER_ADMISSION_EVIDENCE_PLAN_INVALID');
  return Object.freeze({ successfulFullRelease: receiverHistoricalSuccessfulRelease,
    reconciledFailedRelease: Object.freeze({ runId: '45373150714',
      runAttempt: 1, recordId: 'AQG-REC-45373150714-1',
      sha256: receiverHistoricalReconciliationSha256 }) });
}

export function validateReceiverIncumbentDeployment(deployment, statuses) {
  const record = receiverIncumbent;
  check(deployment?.id === record.githubDeploymentId && deployment.sha === record.revision &&
    deployment.ref === 'main' && deployment.environment === 'main - aqualifestyle-api' &&
    deployment.original_environment === 'main - aqualifestyle-api' && deployment.production_environment === true &&
    deployment.created_at === record.githubDeploymentCreatedAt && deployment.creator?.login === 'aqualifestyleclub' &&
    deployment.performed_via_github_app?.slug === 'render', 'RECEIVER_INCUMBENT_DEPLOYMENT_UNVERIFIED');
  check(Array.isArray(statuses) && statuses.some(status => status?.id === record.githubDeploymentStatusId &&
    status.state === 'success' && status.environment === 'main - aqualifestyle-api' &&
    status.created_at === record.githubDeploymentSucceededAt && status.creator?.login === 'aqualifestyleclub' &&
    status.target_url === record.githubDeploymentTargetUrl), 'RECEIVER_INCUMBENT_DEPLOYMENT_UNVERIFIED');
  return record;
}

export async function verifyReceiverIncumbentDeployment(api) {
  const record = receiverIncumbent;
  const deployment = await api.gh(`/deployments/${record.githubDeploymentId}`);
  const statuses = await api.gh(`/deployments/${record.githubDeploymentId}/statuses`);
  return validateReceiverIncumbentDeployment(deployment, statuses);
}

export function validateReceiverBaselineHealth(response) {
  const body = response?.body?.result ?? response?.body;
  check(response?.status === 200 && body?.status === 'Healthy' &&
    body?.buildId === receiverIncumbent.revision && body?.environment === 'Production' &&
    body?.databaseStatus === 'Healthy' && body?.redisStatus === 'Healthy' &&
    body?.dataProtectionKeyStoreStatus === 'Healthy' && body?.paymentAvailability === 'Unavailable' &&
    response?.receiver === 'FullV2' && response?.recovery === null,
  'RECEIVER_BASELINE_UNVERIFIED');
  return body;
}

export function validateReceiverReceipt(rows, descriptor, identityFields) {
  const phases = ['receiver-configuration-requesting', ...receiverWriteKeys.flatMap(() => [
    'receiver-configuration-key-requesting', 'receiver-configuration-key-result',
    'receiver-configuration-readback-requesting', 'receiver-configuration-readback-result']),
    'receiver-configuration-staged',
    'receiver-render-requesting', 'receiver-render-requested', 'receiver-verified'];
  check(Array.isArray(rows) && rows.length === phases.length, 'RECEIVER_AUDIT_UNVERIFIABLE');
  const first = rows[0];
  validateReceiverPurpose(first);
  check(first.releaseRunId === descriptor.runId && first.releaseRunAttempt === descriptor.runAttempt &&
    first.executorSha === descriptor.sha &&
    identityFields.every(key => rows.every(row => row[key] === first[key])), 'RECEIVER_AUDIT_PROVENANCE_MISMATCH');
  for (const [index, row] of rows.entries()) {
    check(row.phase === phases[index] && row.receiverDeployment === receiverReleaseMode &&
      row.receiverAssemblySha256 === first.receiverAssemblySha256 &&
      !('vercelDeployId' in row) && !('frontendRelease' in row) && !('backendSuccessor' in row),
    'RECEIVER_AUDIT_UNVERIFIABLE');
  }
  check(Array.isArray(rows[0].keys) && JSON.stringify(rows[0].keys) === JSON.stringify(receiverWriteKeys) &&
    !Object.hasOwn(rows[0], 'settings'),
    'RECEIVER_AUDIT_UNVERIFIABLE');
  let offset = 1;
  for (const key of receiverWriteKeys) {
    const [request, result, readbackRequest, readback] = rows.slice(offset, offset + 4);
    const absent = receiverSettings[key] === null;
    const verifiedAbsence = absent && request.operation === 'VERIFY_ABSENCE';
    check(request.key === key && request.operation === (verifiedAbsence ? 'VERIFY_ABSENCE' : absent ? 'DELETE' : 'PUT') &&
      request.payloadShape === (absent ? 'none' : 'value-only') &&
      request.valueRecorded === false && result.key === key && result.requestOutcome === (verifiedAbsence ? 'ABSENT_NO_WRITE' : 'ACKNOWLEDGED') &&
      result.requestHttpStatus === (verifiedAbsence ? 404 : absent ? 204 : 200) && readbackRequest.key === key && readbackRequest.operation === 'GET' &&
      readback.key === key && readback.configurationSource === 'SERVICE_LEVEL' && readback.httpStatus === (absent ? 404 : 200) &&
      readback.comparison === (absent ? 'ABSENT' : 'MATCH') && [request, result, readbackRequest, readback].every(row => !('value' in row)),
    'RECEIVER_AUDIT_UNVERIFIABLE');
    offset += 4;
  }
  const stagedIndex = 1 + receiverWriteKeys.length * 4;
  check(hash(first.receiverAssemblySha256) && rows.every(row =>
    objectEquals(row.receiverHistoricalEvidence, { successfulFullRelease: receiverHistoricalSuccessfulRelease,
      reconciledFailedRelease: { runId: '45373150714', runAttempt: 1,
        recordId: 'AQG-REC-45373150714-1', sha256: receiverHistoricalReconciliationSha256 } }) &&
    row.incumbentRenderDeployId === receiverIncumbent.renderDeployId &&
    row.incumbentRevision === receiverIncumbent.revision &&
    row.incumbentDatabaseResourceId === receiverIncumbent.databaseResourceId &&
    row.m57EvidenceRecord === receiverIncumbent.m57Readback.record &&
    row.m57EvidenceObservedAt === receiverIncumbent.m57Readback.observedAt &&
    row.m57MigrationCount === receiverIncumbent.m57Readback.migrationCount &&
    row.m57EvidenceSha256 === receiverIncumbent.m57Readback.readbackSha256 &&
    row.m57DatabaseIdentitySha256 === receiverIncumbent.m57Readback.databaseIdentitySha256 &&
    row.m57MigrationHistorySha256 === receiverIncumbent.m57Readback.migrationHistorySha256 &&
    row.m57D10SchemaSha256 === receiverIncumbent.m57Readback.d10SchemaSha256) &&
    rows[stagedIndex].artifact === 'M57-M60' &&
    rows[stagedIndex].configurationEffective === 'pending_until_receiver_deployed' &&
    rows[stagedIndex + 1].sourceSha === receiverSourceSha &&
    /^dep-[a-z0-9]+$/.test(rows[stagedIndex + 2].renderDeployId ?? '') &&
    rows[stagedIndex + 3].renderDeployId === rows[stagedIndex + 2].renderDeployId &&
    rows[stagedIndex + 3].sourceSha === receiverSourceSha &&
    rows[stagedIndex + 3].appliedMigrationCount === 57 && rows[stagedIndex + 3].restrictedOperations === 'ReceiptOnly' &&
    rows[stagedIndex + 3].healthStatus === 'Healthy' && rows[stagedIndex + 3].paymentAvailability === 'Held' &&
    rows[stagedIndex + 3].readinessContract === 'aqua.yoco-receipt-readiness' &&
    rows[stagedIndex + 3].receiptStore === 'ReadVerifiedAndWritable' &&
    rows[stagedIndex + 3].oldDeploymentStatus === 'deactivated' &&
    /^dep-[a-z0-9]+$/.test(rows[stagedIndex + 3].drainedRenderDeployId ?? ''),
  'RECEIVER_AUDIT_UNVERIFIABLE');
  return Object.freeze({ sourceSha: first.sha, assemblySha256: first.receiverAssemblySha256,
    renderDeployId: rows[stagedIndex + 3].renderDeployId });
}

export function validateReceiverReadiness(response, revision, assemblySha256) {
  return validateReceiptStoreReadiness(response, revision, assemblySha256, 57);
}

export function validateM60ReceiptStoreReadiness(response) {
  return validateReceiptStoreReadiness(response, receiverSourceSha, receiverAssemblySha256, 60);
}

function validateReceiptStoreReadiness(response, revision, assemblySha256, migrationCount) {
  const body = response?.body;
  check(exact(body, ['contract', 'version', 'status', 'buildId', 'mode', 'receiverAssemblySha256',
    'appliedMigrationCount', 'receiptStore', 'restrictedOperations']) && response.status === 200 &&
    body.contract === 'aqua.yoco-receipt-readiness' && body.version === 1 && body.status === 'Ready' &&
    body.buildId === revision && body.mode === 'M57-M60' && body.receiverAssemblySha256 === assemblySha256 &&
    body.appliedMigrationCount === migrationCount && body.receiptStore === 'ReadVerifiedAndWritable' &&
    body.restrictedOperations === 'ReceiptOnly', 'RECEIVER_READINESS_FAILED');
  return body;
}

export function validateReceiverHealth(response, revision) {
  const body = response?.body?.result ?? response?.body;
  check(response?.status === 200 && body?.status === 'Healthy' && body?.buildId === revision &&
    body?.environment === 'Production' && body?.databaseStatus === 'Healthy' &&
    body?.redisStatus === 'Healthy' && body?.dataProtectionKeyStoreStatus === 'Healthy' &&
    body?.paymentAvailability === 'Held' && response.recovery === null && response.receiver === 'M57-M60',
  'RECEIVER_HEALTH_FAILED');
  return body;
}

// All provider writes are fixed-key updates through the existing Render env-var
// API. The Yoco signing keys, webhook secret, database and durable receipt store
// are never read or written. An uncertain write stops for provider reconciliation.
export async function deployReceiver(api, identity, build, report, options) {
  validateReceiverBuild(build, identity);
  // release-control reauthenticates and fully validates this exact plan before
  // entering the controller. The controller still requires the pinned
  // successful-history descriptor, but never treats it as the live Render
  // baseline, which it reads and checks independently below.
  validateReceiverHistoricalPlan(identity, options.evidencePlan, false);
  const historicalEvidence = Object.freeze({ successfulFullRelease: receiverHistoricalSuccessfulRelease,
    reconciledFailedRelease: Object.freeze({ runId: '45373150714', runAttempt: 1,
      recordId: 'AQG-REC-45373150714-1', sha256: receiverHistoricalReconciliationSha256 }) });
  check(identity.releaseRunAttempt === 1 && !options.evidencePlan?.resume &&
    !options.receiptRows && !options.evidencePlan?.partialRenderContinuation,
  'RECEIVER_RELEASE_NO_RESUME');
  const { targets, guard, deploymentHistory, waitFor } = options;
  const servicePath = `/services/${targets.render.id}`;
  const deadline = (options.now ?? Date.now)() + 40 * 60 * 1000;
  const clock = () => check((options.now ?? Date.now)() < deadline, 'RECEIVER_EXECUTION_WINDOW_EXPIRED');
  const audit = row => report({ ...row, receiverMode: receiverReleaseMode,
    sourceSha: identity.sha, receiverAssemblySha256: build.assemblySha256,
    receiverHistoricalEvidence: historicalEvidence,
    incumbentRenderDeployId: receiverIncumbent.renderDeployId, incumbentRevision: receiverIncumbent.revision,
    incumbentDatabaseResourceId: receiverIncumbent.databaseResourceId,
    m57EvidenceRecord: receiverIncumbent.m57Readback.record,
    m57EvidenceObservedAt: receiverIncumbent.m57Readback.observedAt,
    m57MigrationCount: receiverIncumbent.m57Readback.migrationCount,
    m57EvidenceSha256: receiverIncumbent.m57Readback.readbackSha256,
    m57DatabaseIdentitySha256: receiverIncumbent.m57Readback.databaseIdentitySha256,
    m57MigrationHistorySha256: receiverIncumbent.m57Readback.migrationHistorySha256,
    m57D10SchemaSha256: receiverIncumbent.m57Readback.d10SchemaSha256 });
  await guard(); clock();
  await verifyReceiverIncumbentDeployment(api);
  const service = await api.render(servicePath);
  check(service?.id === targets.render.id && service.name === targets.render.name &&
    service.repo?.replace(/\.git$/, '') === `https://github.com/${targets.repository}` &&
    service.branch === 'main' && service.suspended === 'not_suspended' && service.autoDeployTrigger === 'off' &&
    service.autoDeploy === 'no' && !service.rootDir &&
    service.serviceDetails?.runtime === 'docker' && service.serviceDetails?.healthCheckPath === '/api/health' &&
    service.serviceDetails?.envSpecificDetails?.dockerContext === '.' &&
    service.serviceDetails?.envSpecificDetails?.dockerfilePath === './docker/api/Dockerfile' &&
    service.serviceDetails?.envSpecificDetails?.preDeployCommand === '' &&
    service.serviceDetails?.envSpecificDetails?.dockerCommand === '',
  'RECEIVER_RENDER_CONFIGURATION_UNVERIFIED');
  const live = (await deploymentHistory(api, 'render')).filter(row => row.status === 'live');
  check(live.length === 1 && live[0].id === receiverIncumbent.renderDeployId &&
    live[0].commit?.id === receiverIncumbent.revision, 'RECEIVER_RENDER_BASELINE_UNVERIFIED');
  const health = await api.health();
  validateReceiverBaselineHealth(health);
  await guard(); clock();
  check(await api.receiverOperatorFallbackAbsent() === true, 'RECEIVER_OPERATOR_FALLBACK_UNVERIFIED');
  audit({ phase: 'receiver-configuration-requesting', keys: receiverWriteKeys });
  for (const [key, value] of Object.entries(receiverSettings)) {
    const path = `${servicePath}/env-vars/${key}`;
    const absent = value === null;
    const verifyAbsence = absent && options.operatorAlreadyAbsent === true;
    audit({ phase: 'receiver-configuration-key-requesting', key, operation: verifyAbsence ? 'VERIFY_ABSENCE' : absent ? 'DELETE' : 'PUT',
      payloadShape: absent ? 'none' : 'value-only', valueRecorded: false });
    let write;
    try {
      if (verifyAbsence) {
        check(await api.receiverRecoverySettingAbsent(key) === true, 'RECEIVER_OPERATOR_ALREADY_ABSENT_REQUIRED');
        write = { httpStatus: 404 };
      } else write = absent ? await api.renderReceiverOutcome(path, undefined, 'DELETE') : await api.renderReceiverOutcome(path, { value });
    }
    catch (error) {
      const outcome = error?.providerOutcome ?? { outcome: 'UNCERTAIN' };
      audit({ phase: 'receiver-configuration-key-result', key,
        requestOutcome: ['REJECTED', 'UNCERTAIN'].includes(outcome.outcome) ? outcome.outcome : 'UNCERTAIN',
        ...(Number.isInteger(outcome.httpStatus) ? { requestHttpStatus: outcome.httpStatus } : {}) });
      throw error;
    }
    if (write?.httpStatus !== (verifyAbsence ? 404 : absent ? 204 : 200)) {
      audit({ phase: 'receiver-configuration-key-result', key, requestOutcome: 'UNCERTAIN',
        ...(Number.isInteger(write?.httpStatus) ? { requestHttpStatus: write.httpStatus } : {}) });
      throw new ReceiverReleaseDenied('RECEIVER_CONFIGURATION_WRITE_UNVERIFIED');
    }
    audit({ phase: 'receiver-configuration-key-result', key, requestOutcome: verifyAbsence ? 'ABSENT_NO_WRITE' : 'ACKNOWLEDGED',
      requestHttpStatus: write.httpStatus });
    audit({ phase: 'receiver-configuration-readback-requesting', key, operation: 'GET' });
    let readback;
    try { readback = await api.renderReceiverOutcome(path); }
    catch (error) {
      const outcome = error?.providerOutcome ?? { outcome: 'UNCERTAIN' };
      if (absent && outcome.outcome === 'REJECTED' && outcome.httpStatus === 404) readback = { httpStatus: 404 };
      else {
        audit({ phase: 'receiver-configuration-readback-result', key,
          configurationSource: 'SERVICE_LEVEL',
          ...(Number.isInteger(outcome.httpStatus) ? { httpStatus: outcome.httpStatus } : {}),
          comparison: outcome.outcome === 'REJECTED' ? 'READ_REJECTED' : 'READ_UNCERTAIN' });
        throw error;
      }
    }
    const validRead = readback?.httpStatus === 200 && readback.body?.key === key &&
      typeof readback.body.value === 'string';
    const matches = absent ? readback?.httpStatus === 404 : validRead && readback.body.value === value;
    audit({ phase: 'receiver-configuration-readback-result', key,
      configurationSource: 'SERVICE_LEVEL', ...(Number.isInteger(readback?.httpStatus) ?
        { httpStatus: readback.httpStatus } : {}),
      comparison: matches ? (absent ? 'ABSENT' : 'MATCH') : validRead ? 'MISMATCH' : 'RESPONSE_UNVERIFIED' });
    check(matches, 'RECEIVER_CONFIGURATION_READBACK_FAILED');
  }
  audit({ phase: 'receiver-configuration-staged', artifact: 'M57-M60',
    configurationEffective: 'pending_until_receiver_deployed' });
  await guard(); clock();
  check(await api.receiverOperatorFallbackAbsent() === true, 'RECEIVER_OPERATOR_FALLBACK_UNVERIFIED');
  const before = await deploymentHistory(api, 'render');
  check(before.filter(row => row.status === 'live').length === 1 &&
    before.some(row => row.id === live[0].id && row.status === 'live' && row.commit?.id === live[0].commit?.id) &&
    before.every(row => !['created', 'queued', 'build_in_progress', 'pre_deploy_in_progress', 'update_in_progress'].includes(row.status)),
  'RECEIVER_RENDER_CHANGED_BEFORE_REQUEST');
  audit({ phase: 'receiver-render-requesting', sourceSha: identity.sha });
  const requested = await api.render(`${servicePath}/deploys`, { commitId: identity.sha, clearCache: 'do_not_clear' });
  check(/^dep-[a-z0-9]+$/.test(requested?.id ?? ''), 'RECEIVER_RENDER_DEPLOYMENT_UNAVAILABLE');
  audit({ phase: 'receiver-render-requested', renderDeployId: requested.id });
  clock();
  const ready = await waitFor(() => api.render(`${servicePath}/deploys/${requested.id}`),
    row => row.status, 'live', new Set(['created', 'queued', 'build_in_progress', 'pre_deploy_in_progress', 'update_in_progress']), options);
  check(ready.id === requested.id && ready.commit?.id === identity.sha, 'RECEIVER_RENDER_SOURCE_MISMATCH');
  validateReceiverHealth(await api.health(), identity.sha);
  validateReceiverReadiness(await api.receiverReadiness(identity.sha, build.assemblySha256),
    identity.sha, build.assemblySha256);
  clock();
  const after = await deploymentHistory(api, 'render');
  check(after.filter(row => row.status === 'live').length === 1 &&
    after.some(row => row.id === requested.id && row.status === 'live' && row.commit?.id === identity.sha) &&
    after.some(row => row.id === live[0].id && row.status === 'deactivated') &&
    after.every(row => !['created', 'queued', 'build_in_progress', 'pre_deploy_in_progress', 'update_in_progress'].includes(row.status)),
  'RECEIVER_OLD_DEPLOYMENT_NOT_DRAINED');
  audit({ phase: 'receiver-verified', renderDeployId: requested.id, sourceSha: identity.sha,
    receiverAssemblySha256: build.assemblySha256, appliedMigrationCount: 57, restrictedOperations: 'ReceiptOnly',
    healthStatus: 'Healthy', paymentAvailability: 'Held', readinessContract: 'aqua.yoco-receipt-readiness',
    receiptStore: 'ReadVerifiedAndWritable', oldDeploymentStatus: 'deactivated',
    drainedRenderDeployId: live[0].id });
}

export const receiverBuildSha256 = bytes => createHash('sha256').update(bytes).digest('hex');
