import { createHash } from 'node:crypto';

export const receiverReleaseMode = 'aqgreen-m57-m60-receiver-v1';
export const receiverSourceSha = '7b1884822d7fbef20f7c958ac06dfab9a149cc29';
export const receiverSettings = Object.freeze({
  AQUA_API_ARTIFACT: 'M57-M60',
  'App__YocoCutover__Enabled': 'true',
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
    build.sourceSha === identity.sha && build.artifact === 'M57-M60' && hash(build.assemblySha256),
  'RECEIVER_BUILD_IDENTITY_MISMATCH');
  return build;
}

export function validateReceiverReceipt(rows, descriptor, identityFields) {
  const phases = ['receiver-configuration-requesting', 'receiver-configuration-staged',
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
  check(hash(first.receiverAssemblySha256) && objectEquals(rows[0].settings, receiverSettings) &&
    rows[1].artifact === 'M57-M60' && rows[2].sourceSha === receiverSourceSha &&
    /^dep-[a-z0-9]+$/.test(rows[3].renderDeployId ?? '') &&
    rows[4].renderDeployId === rows[3].renderDeployId && rows[4].sourceSha === receiverSourceSha &&
    rows[4].appliedMigrationCount === 57 && rows[4].restrictedOperations === 'ReceiptOnly' &&
    rows[4].healthStatus === 'Healthy' && rows[4].paymentAvailability === 'Held' &&
    rows[4].readinessContract === 'aqua.yoco-receipt-readiness' &&
    rows[4].receiptStore === 'ReadVerifiedAndWritable' && rows[4].oldDeploymentStatus === 'deactivated' &&
    /^dep-[a-z0-9]+$/.test(rows[4].drainedRenderDeployId ?? ''),
  'RECEIVER_AUDIT_UNVERIFIABLE');
  return Object.freeze({ sourceSha: first.sha, assemblySha256: first.receiverAssemblySha256,
    renderDeployId: rows[4].renderDeployId });
}

export function validateReceiverReadiness(response, revision, assemblySha256) {
  const body = response?.body;
  check(exact(body, ['contract', 'version', 'status', 'buildId', 'mode', 'receiverAssemblySha256',
    'appliedMigrationCount', 'receiptStore', 'restrictedOperations']) && response.status === 200 &&
    body.contract === 'aqua.yoco-receipt-readiness' && body.version === 1 && body.status === 'Ready' &&
    body.buildId === revision && body.mode === 'M57-M60' && body.receiverAssemblySha256 === assemblySha256 &&
    body.appliedMigrationCount === 57 && body.receiptStore === 'ReadVerifiedAndWritable' &&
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
  check(identity.releaseRunAttempt === 1 && !options.evidencePlan?.resume &&
    !options.receiptRows && !options.evidencePlan?.baseline && !options.evidencePlan?.partialRenderContinuation,
  'RECEIVER_RELEASE_NO_RESUME');
  const { targets, guard, deploymentHistory, waitFor, validateHealth } = options;
  const servicePath = `/services/${targets.render.id}`;
  const deadline = (options.now ?? Date.now)() + 40 * 60 * 1000;
  const clock = () => check((options.now ?? Date.now)() < deadline, 'RECEIVER_EXECUTION_WINDOW_EXPIRED');
  const audit = row => report({ ...row, receiverMode: receiverReleaseMode,
    sourceSha: identity.sha, receiverAssemblySha256: build.assemblySha256 });
  await guard(); clock();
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
  check(live.length === 1 && live[0].commit?.id !== identity.sha, 'RECEIVER_RENDER_BASELINE_UNVERIFIED');
  const health = await api.health();
  const current = health?.body?.result ?? health?.body;
  validateHealth(health, live[0].commit.id);
  check(health.status === 200 && current?.paymentAvailability === 'Held', 'RECEIVER_BASELINE_NOT_HELD');
  const read = async key => {
    const row = await api.render(`${servicePath}/env-vars/${key}`);
    check(row?.key === key && typeof row.value === 'string', 'RECEIVER_CONFIGURATION_UNVERIFIED');
    return row.value;
  };
  await guard(); clock();
  audit({ phase: 'receiver-configuration-requesting', settings: receiverSettings });
  for (const [key, value] of Object.entries(receiverSettings)) {
    await api.render(`${servicePath}/env-vars/${key}`, { value });
    const actual = await read(key);
    check(actual === value, 'RECEIVER_CONFIGURATION_READBACK_FAILED');
  }
  audit({ phase: 'receiver-configuration-staged', artifact: 'M57-M60' });
  await guard(); clock();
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
