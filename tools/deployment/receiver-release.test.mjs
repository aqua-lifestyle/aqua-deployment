import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { clients, freezeCandidate, standingPolicy, validateAdmissionJob, validateDispatchInputs, validateHealth,
  validatePolicy, validateReceiverAdmissionPlan } from './release-control.mjs';
import { receiverAssemblySha256, receiverIncumbent, receiverReleaseMode, receiverSettings, receiverSourceSha, validateReceiverBuild,
  receiverHistoricalReconciliationSha256, receiverHistoricalSuccessfulRelease,
  validateReceiverBaselineHealth, validateReceiverHealth, validateReceiverIncumbentDeployment,
  validateReceiverReadiness, validateReceiverReceipt, deployReceiver } from './receiver-release.mjs';
import { targets } from './release-control.mjs';
import { createGitHubAdmission } from './github-evidence.mjs';
import { runnerEnv } from './fixtures/provider.mjs';
import { authenticatedReceiverHistory } from './fixtures/receiver-reconciliation.mjs';

const digest = receiverAssemblySha256;
const fullReleaseReceipt = Object.freeze({ ...receiverHistoricalSuccessfulRelease,
  sourceSha: 'b8d86e5e60997483423b273d5f426c08b411f573', ciRunId: '43191377577', ciRunAttempt: 3 });
const identity = () => ({ receiverDeployment: receiverReleaseMode, qualificationOnly: false,
  sha: receiverSourceSha, releaseRunAttempt: 1 });
const build = () => ({ sourceSha: receiverSourceSha, artifact: 'M57-M60', assemblySha256: digest });
const planFor = async candidate => ({ policySha256: candidate.policySha256,
  verifiedReleases: [fullReleaseReceipt], baseline: receiverHistoricalSuccessfulRelease,
  resume: null, resumeChain: [], firstReleaseRecoveryEvidenceSha256: null,
  receiverHistoricalReconciliation: await authenticatedReceiverHistory(candidate) });
const historicalAuditEvidence = Object.freeze({ successfulFullRelease: receiverHistoricalSuccessfulRelease,
  reconciledFailedRelease: Object.freeze({ runId: '45373150714', runAttempt: 1,
    recordId: 'AQG-REC-45373150714-1', sha256: receiverHistoricalReconciliationSha256 }) });
const readiness = (edit = {}) => ({ status: 200, body: { contract: 'aqua.yoco-receipt-readiness', version: 1,
  status: 'Ready', buildId: receiverSourceSha, mode: 'M57-M60', receiverAssemblySha256: digest,
  appliedMigrationCount: 57, receiptStore: 'ReadVerifiedAndWritable', restrictedOperations: 'ReceiptOnly', ...edit } });
const health = (receiver = 'M57-M60', edit = {}, revision = receiverSourceSha) => ({ status: 200, receiver, body: { status: 'Healthy',
  buildId: revision, environment: 'Production', databaseStatus: 'Healthy', redisStatus: 'Healthy',
  dataProtectionKeyStoreStatus: 'Healthy', paymentAvailability: 'Held', ...edit }, recovery: null });

function fixture({ failHealth = false, failReadiness = false, failConfiguration = false,
  rejectWriteAt, uncertainWriteAt, rejectReadbackAt, fallbackAbsent = true, keepDeletedKey = false,
  failDeployment = false, preDeployCommand = '', baselineEdit = {} } = {}) {
  const baseline = { id: receiverIncumbent.renderDeployId, status: 'live', commit: { id: receiverIncumbent.revision } };
  const next = { id: 'dep-receiver', status: 'live', commit: { id: receiverSourceSha } };
  const vars = new Map(Object.entries(receiverSettings).map(([key, value]) => [key, 'old']));
  const calls = [], audit = [];
  let effectiveVars = new Map(vars);
  let healthCalls = 0;
  const api = {
    gh: async route => {
      calls.push(['gh', route]);
      if (route === `/deployments/${receiverIncumbent.githubDeploymentId}`) return {
        id: receiverIncumbent.githubDeploymentId, sha: receiverIncumbent.revision, ref: 'main',
        environment: 'main - aqualifestyle-api', original_environment: 'main - aqualifestyle-api',
        production_environment: true, created_at: receiverIncumbent.githubDeploymentCreatedAt,
        creator: { login: 'aqualifestyleclub' }, performed_via_github_app: { slug: 'render' } };
      if (route === `/deployments/${receiverIncumbent.githubDeploymentId}/statuses`) return [{
        id: receiverIncumbent.githubDeploymentStatusId, state: 'success',
        environment: 'main - aqualifestyle-api', created_at: receiverIncumbent.githubDeploymentSucceededAt,
        creator: { login: 'aqualifestyleclub' }, target_url: receiverIncumbent.githubDeploymentTargetUrl }];
      throw Error('unexpected GitHub route');
    },
    render: async (route, body) => {
      calls.push(['render', route, body]);
      if (route === `/services/${targets.render.id}`) return { id: targets.render.id, name: targets.render.name,
        repo: `https://github.com/${targets.repository}.git`, branch: 'main', suspended: 'not_suspended',
        autoDeployTrigger: 'off', autoDeploy: 'no',
        serviceDetails: { runtime: 'docker', healthCheckPath: '/api/health', envSpecificDetails: {
          dockerContext: '.', dockerfilePath: './docker/api/Dockerfile', preDeployCommand, dockerCommand: '' } } };
      const envPrefix = `/services/${targets.render.id}/env-vars/`;
      if (route.startsWith(envPrefix)) {
        const key = route.slice(envPrefix.length);
        if (body) {
          vars.set(key, body.value);
          return { key, value: failConfiguration && key === 'App__FinancialOperations__Enabled' ? 'true' : body.value };
        }
        return { key, value: failConfiguration && key === 'App__FinancialOperations__Enabled' ? 'true' : vars.get(key) };
      }
      if (route.endsWith('/deploys') && body) {
        calls.push(['deploy']);
        effectiveVars = new Map(vars);
        return failDeployment ? { id: 'dep-failed', status: 'update_failed', commit: { id: receiverSourceSha } } : next;
      }
      if (failDeployment && route.endsWith('/deploys/dep-failed'))
        return { id: 'dep-failed', status: 'update_failed', commit: { id: receiverSourceSha } };
      if (route.endsWith('/deploys/dep-receiver')) return next;
      if (route.includes('/jobs')) throw Error('migration endpoint forbidden');
      throw Error('unexpected Render route');
    },
    receiverOperatorFallbackAbsent: async () => fallbackAbsent,
    receiverRecoverySettingAbsent: async key => !vars.has(key),
    renderReceiverOutcome: async (route, body, operation) => {
      calls.push(['render', route, body, operation]);
      const key = route.slice(route.lastIndexOf('/') + 1);
      if (body || operation === 'DELETE') {
        if (key === rejectWriteAt) {
          const error = new Error('PROVIDER_POST_REJECTED_INSPECT_BEFORE_RETRY');
          error.providerOutcome = { outcome: 'REJECTED', httpStatus: 400 };
          throw error;
        }
        if (operation === 'DELETE') { if (!keepDeletedKey) vars.delete(key); }
        else vars.set(key, body.value);
        if (key === uncertainWriteAt) {
          const error = new Error('AMBIGUOUS_PROVIDER_POST_INSPECT_BEFORE_RETRY');
          error.providerOutcome = { outcome: 'UNCERTAIN' };
          throw error;
        }
        return operation === 'DELETE' ? { httpStatus: 204 } : { httpStatus: 200, body: { key, value: body.value } };
      }
      if (key === rejectReadbackAt) {
        const error = new Error('PROVIDER_READ_REJECTED');
        error.providerOutcome = { outcome: 'REJECTED', httpStatus: 503 };
        throw error;
      }
      if (!vars.has(key)) {
        const error = new Error('PROVIDER_READ_REJECTED');
        error.providerOutcome = { outcome: 'REJECTED', httpStatus: 404 };
        throw error;
      }
      return { httpStatus: 200, body: { key, value: failConfiguration && key === 'App__FinancialOperations__Enabled' ?
        'true' : vars.get(key) } };
    },
    health: async () => {
      if (++healthCalls === 1) return { ...health('FullV2', { paymentAvailability: 'Unavailable', ...baselineEdit },
        baseline.commit.id), body: { ...health('FullV2', { paymentAvailability: 'Unavailable', ...baselineEdit },
          baseline.commit.id).body, ...(baselineEdit.status ? { status: baselineEdit.status } : {}) } };
      const holdsEffective = Object.entries(receiverSettings).every(([key, value]) => value === null ? !effectiveVars.has(key) : effectiveVars.get(key) === value);
      return failHealth || !holdsEffective ? health('FullV2', { paymentAvailability: 'Available' }) : health();
    },
    receiverReadiness: async () => failReadiness ? readiness({ appliedMigrationCount: 58 }) : readiness()
  };
  const history = async () => calls.some(([kind]) => kind === 'deploy') ? [next,
    { ...baseline, status: failDeployment ? 'live' : 'deactivated' }] : [baseline];
  return { api, calls, audit, vars, options: { targets, guard: async () => {}, deploymentHistory: history,
    waitFor: async (read, select, good) => { const row = await read(); assert.equal(select(row), good); return row; },
    validateHealth, evidencePlan: { verifiedReleases: [fullReleaseReceipt],
      baseline: receiverHistoricalSuccessfulRelease, resume: null, resumeChain: [],
      firstReleaseRecoveryEvidenceSha256: null }, now: () => Date.now() } };
}

test('receiver admission accepts only the approved application source and explicit artifact pin', () => {
  const inputs = validateDispatchInputs({ sha: receiverSourceSha, ci_run_id: '46193211676',
    ci_run_attempt: '1', release_mode: receiverReleaseMode, qualification_only: false });
  assert.equal(inputs.releaseMode, receiverReleaseMode);
  assert.throws(() => validateDispatchInputs({ ...inputs, sha: '0'.repeat(40) }));
  assert.throws(() => validateDispatchInputs({ ...inputs, release_mode: receiverReleaseMode, sha: '0'.repeat(40) }));
  assert.throws(() => validateReceiverBuild({ ...build(), sourceSha: '0'.repeat(40) }, identity()));
  assert.throws(() => validateReceiverBuild({ ...build(), artifact: 'FullV2' }, identity()));
  assert.throws(() => validateReceiverBuild({ ...build(), assemblySha256: 'not-a-hash' }, identity()));
});

test('receiver admission accepts only the authenticated M57 reconciliation, receiver source and published assembly', async () => {
  const candidate = freezeCandidate({ repository: targets.repository, sha: receiverSourceSha,
    ciRunId: '46193211676', ciRunAttempt: 1 }, runnerEnv(), standingPolicy, false, receiverReleaseMode);
  const plan = await planFor(candidate);
  assert.doesNotThrow(() => validateReceiverAdmissionPlan(candidate, plan, build()));
  assert.throws(() => validateReceiverAdmissionPlan({ ...candidate, sha: '0'.repeat(40) }, plan, build()),
    /RECEIVER_RELEASE_SCOPE_REQUIRED/);
  assert.throws(() => validateReceiverAdmissionPlan(candidate, { ...plan,
    receiverHistoricalReconciliation: { ...plan.receiverHistoricalReconciliation, recordId: 'unreconciled' } }, build()),
  /RECEIVER_ADMISSION_EVIDENCE_PLAN_INVALID/);
  for (const altered of [
    { ...plan, baseline: null },
    { ...plan, baseline: { ...plan.baseline, runId: '45373150714' } },
    { ...plan, baseline: { ...plan.baseline, artifactId: '14910512012' } },
    { ...plan, baseline: { ...plan.baseline, sha: '0'.repeat(40) } },
    { ...plan, verifiedReleases: [] },
    { ...plan, policySha256: 'f'.repeat(64) },
    { ...plan, receiverHistoricalReconciliation: undefined },
    { ...plan, receiverHistoricalReconciliation: { ...plan.receiverHistoricalReconciliation,
      priorEffects: [] } }
  ]) assert.throws(() => validateReceiverAdmissionPlan(candidate, altered, build()),
    /RECEIVER_ADMISSION_EVIDENCE_PLAN_INVALID/);
  assert.throws(() => validateReceiverAdmissionPlan(candidate, plan,
    { ...build(), assemblySha256: 'a'.repeat(64) }), /RECEIVER_BUILD_IDENTITY_MISMATCH/);
  assert.throws(() => validateReceiverAdmissionPlan(candidate, { ...plan,
    firstReleaseRecoveryEvidenceSha256: 'f'.repeat(64) }, build()), /RECEIVER_ADMISSION_EVIDENCE_PLAN_INVALID/);
});

test('receiver policy needs Render only while existing full release still requires Vercel', () => {
  const env = runnerEnv(); delete env.VERCEL_TOKEN;
  const receiver = freezeCandidate({ repository: targets.repository, sha: receiverSourceSha,
    ciRunId: '46193211676', ciRunAttempt: 1 }, env, standingPolicy, false, receiverReleaseMode);
  assert.doesNotThrow(() => validatePolicy(receiver, env, standingPolicy));
  const full = freezeCandidate({ repository: targets.repository, sha: 'a'.repeat(40),
    ciRunId: '123', ciRunAttempt: 1 }, env, standingPolicy);
  assert.throws(() => validatePolicy(full, env, standingPolicy), /DEPLOYMENT_CREDENTIALS_REQUIRED/);
  env.VERCEL_TOKEN = 'test-vercel-token';
  assert.doesNotThrow(() => validatePolicy(full, env, standingPolicy));
});

test('the purpose-bound admission receipt includes the receiver-only mode', () => {
  const q = { ...identity(), repository: targets.repository, ciRunId: '123', ciRunAttempt: 1,
    executorRepository: 'aqua-lifestyle/aqua-deployment', executorSha: '2'.repeat(40),
    releaseRunId: '456', releaseRunAttempt: 1, policySha256: '3'.repeat(64),
    environment: targets.environment, profile: targets.profile, renderServiceId: targets.render.id,
    vercelProjectId: targets.vercel.id, vercelTeamId: targets.vercel.teamId };
  const policy = { authorization: { inventorySha256: '4'.repeat(64), maxAdmissionAgeSeconds: 3600,
    maxCiAgeSeconds: 86400 } };
  const evidence = { mode: 'github-evidence-v1', inventorySha256: policy.authorization.inventorySha256,
    repository: q.repository, sha: q.sha, ciRunId: q.ciRunId, ciRunAttempt: q.ciRunAttempt,
    policySha256: q.policySha256, completedAt: new Date(Date.now() - 1000).toISOString() };
  const receipt = createGitHubAdmission(q, policy, evidence);
  assert.equal(receipt.receiverDeployment, receiverReleaseMode);
});

test('admission requires the exact receiver build job and accepts the skipped job for existing releases', async () => {
  const make = (receiver = true) => ['Qualify immutable source candidate', 'Capture prospective provider baseline',
    'Verify approved GitHub evidence before provider access', 'Build pinned M57-M60 receiver assembly',
    'Unattended recovery release'].map((name, index) => ({ name,
    run_id: 456, run_attempt: 1, status: index === 4 ? 'in_progress' : 'completed',
    conclusion: index === 0 || index === 2 ? 'success' : index === 1 ? 'skipped' :
      index === 3 ? receiver ? 'success' : 'skipped' : null }));
  const check = (jobs, receiverMode) => validateAdmissionJob({ executor: async () => ({ total_count: jobs.length, jobs }) },
    { releaseRunId: '456', releaseRunAttempt: 1, ...(receiverMode ? { receiverDeployment: receiverReleaseMode } : {}) });
  await check(make(true), true);
  await assert.rejects(check(make(false), true), /ADMISSION_JOB_NOT_SUCCESSFUL/);
  await check(make(false), false);
});

test('successful receiver history is a distinct authenticated API-only receipt', () => {
  const common = { ...identity(), executorSha: '2'.repeat(40), releaseRunId: '456', releaseRunAttempt: 1,
    policySha256: '3'.repeat(64), receiverAssemblySha256: digest,
    receiverHistoricalEvidence: historicalAuditEvidence,
    incumbentRenderDeployId: receiverIncumbent.renderDeployId, incumbentRevision: receiverIncumbent.revision,
    incumbentDatabaseResourceId: receiverIncumbent.databaseResourceId,
    m57EvidenceRecord: receiverIncumbent.m57Readback.record,
    m57EvidenceObservedAt: receiverIncumbent.m57Readback.observedAt,
    m57MigrationCount: receiverIncumbent.m57Readback.migrationCount,
    m57EvidenceSha256: receiverIncumbent.m57Readback.readbackSha256,
    m57DatabaseIdentitySha256: receiverIncumbent.m57Readback.databaseIdentitySha256,
    m57MigrationHistorySha256: receiverIncumbent.m57Readback.migrationHistorySha256,
    m57D10SchemaSha256: receiverIncumbent.m57Readback.d10SchemaSha256 };
  const rows = [
    { ...common, phase: 'receiver-configuration-requesting', keys: Object.keys(receiverSettings) },
    ...Object.entries(receiverSettings).flatMap(([key, value]) => [
      { ...common, phase: 'receiver-configuration-key-requesting', key, operation: value === null ? 'DELETE' : 'PUT',
        payloadShape: value === null ? 'none' : 'value-only', valueRecorded: false },
      { ...common, phase: 'receiver-configuration-key-result', key, requestOutcome: 'ACKNOWLEDGED', requestHttpStatus: value === null ? 204 : 200 },
      { ...common, phase: 'receiver-configuration-readback-requesting', key, operation: 'GET' },
      { ...common, phase: 'receiver-configuration-readback-result', key, configurationSource: 'SERVICE_LEVEL',
        httpStatus: value === null ? 404 : 200, comparison: value === null ? 'ABSENT' : 'MATCH' }
    ]),
    { ...common, phase: 'receiver-configuration-staged', artifact: 'M57-M60',
      configurationEffective: 'pending_until_receiver_deployed' },
    { ...common, phase: 'receiver-render-requesting', sourceSha: receiverSourceSha },
    { ...common, phase: 'receiver-render-requested', renderDeployId: 'dep-receiver' },
    { ...common, phase: 'receiver-verified', renderDeployId: 'dep-receiver', sourceSha: receiverSourceSha,
      appliedMigrationCount: 57, restrictedOperations: 'ReceiptOnly', healthStatus: 'Healthy',
      paymentAvailability: 'Held', readinessContract: 'aqua.yoco-receipt-readiness',
      receiptStore: 'ReadVerifiedAndWritable', oldDeploymentStatus: 'deactivated',
      drainedRenderDeployId: 'dep-old' }
  ];
  const descriptor = { runId: '456', runAttempt: 1, sha: common.executorSha };
  assert.deepEqual(validateReceiverReceipt(rows, descriptor,
    ['sha', 'releaseRunId', 'releaseRunAttempt', 'executorSha', 'policySha256']), {
    sourceSha: receiverSourceSha, assemblySha256: digest, renderDeployId: 'dep-receiver' });
  assert.throws(() => validateReceiverReceipt(rows.map((row, index) => index === rows.length - 1 ?
    { ...row, appliedMigrationCount: 58 } : row), descriptor,
  ['sha', 'releaseRunId', 'releaseRunAttempt', 'executorSha', 'policySha256']), /RECEIVER_AUDIT_UNVERIFIABLE/);
  for (const receiverHistoricalEvidence of [undefined,
    { ...historicalAuditEvidence, successfulFullRelease: { ...fullReleaseReceipt, runId: '45373150714' } },
    { ...historicalAuditEvidence, reconciledFailedRelease: { ...historicalAuditEvidence.reconciledFailedRelease,
      runId: '43429695806' } }]) {
    const altered = rows.map(row => ({ ...row, receiverHistoricalEvidence }));
    assert.throws(() => validateReceiverReceipt(altered, descriptor,
      ['sha', 'releaseRunId', 'releaseRunAttempt', 'executorSha', 'policySha256']), /RECEIVER_AUDIT_UNVERIFIABLE/);
  }
});

test('unsupported provider configuration writes are rejected before any request', async () => {
  let requests = 0;
  const api = clients({ RENDER_API_KEY: 'test' }, async () => { requests++; throw Error('unexpected'); });
  assert.throws(() => api.render(`/services/${targets.render.id}/env-vars/Yoco__WebhookSecret`, { value: 'x' }),
    /RENDER_ENV_WRITE_FORBIDDEN/);
  assert.equal(requests, 0);
});

test('receiver Render access is mode-gated and stays on the fixed non-secret key allowlist', async () => {
  const calls = [];
  const api = clients({ RENDER_API_KEY: 'test', AQGREEN_RECEIVER_MODE: receiverReleaseMode },
    async (url, options) => { calls.push([url, options]); return new Response(JSON.stringify({ key: 'AQUA_API_ARTIFACT', value: 'M57-M60' })); });
  await api.render(`/services/${targets.render.id}/env-vars/AQUA_API_ARTIFACT`, { value: 'M57-M60' });
  assert.equal(calls[0][1].method, 'PUT');
  assert.equal(new URL(calls[0][0]).pathname, `/v1/services/${targets.render.id}/env-vars/AQUA_API_ARTIFACT`);
  assert.throws(() => api.render(`/services/${targets.render.id}/env-vars/Yoco__WebhookSecret`, { value: 'x' }),
    /RENDER_ENV_WRITE_FORBIDDEN/);
  assert.equal(calls.length, 1);
});

test('receiver outcome client sends the documented single-key PUT and preserves only safe HTTP outcome metadata', async () => {
  const calls = [];
  const api = clients({ RENDER_API_KEY: 'test', AQGREEN_RECEIVER_MODE: receiverReleaseMode }, async (url, options) => {
    calls.push([url, options]); return Response.json({ key: 'AQUA_API_ARTIFACT', value: 'M57-M60' });
  });
  const route = `/services/${targets.render.id}/env-vars/AQUA_API_ARTIFACT`;
  const result = await api.renderReceiverOutcome(route, { value: 'M57-M60' });
  assert.equal(result.httpStatus, 200);
  assert.deepEqual(JSON.parse(calls[0][1].body), { value: 'M57-M60' });
  assert.equal(calls[0][1].method, 'PUT');
  assert.equal(new URL(calls[0][0]).pathname, `/v1${route}`);
  const rejected = clients({ RENDER_API_KEY: 'test', AQGREEN_RECEIVER_MODE: receiverReleaseMode },
    async () => new Response('private error response', { status: 403 }));
  await assert.rejects(rejected.renderReceiverOutcome(route, { value: 'M57-M60' }), error => {
    assert.equal(error.message, 'PROVIDER_POST_REJECTED_INSPECT_BEFORE_RETRY');
    assert.deepEqual(error.providerOutcome, { outcome: 'REJECTED', httpStatus: 403 });
    return true;
  });
  const uncertain = clients({ RENDER_API_KEY: 'test', AQGREEN_RECEIVER_MODE: receiverReleaseMode },
    async () => { throw Error('private transport error'); });
  await assert.rejects(uncertain.renderReceiverOutcome(route, { value: 'M57-M60' }), error => {
    assert.deepEqual(error.providerOutcome, { outcome: 'UNCERTAIN' });
    assert.equal(error.message, 'AMBIGUOUS_PROVIDER_POST_INSPECT_BEFORE_RETRY');
    return true;
  });
});

test('only operator-ID may be deleted, using no request body; DELETE uncertainty is never a read failure', async () => {
  const path = `/services/${targets.render.id}/env-vars/App__YocoCutover__OperatorUserId`;
  const makeClient = reply => clients({ RENDER_API_KEY: 'test', AQGREEN_RECEIVER_MODE: receiverReleaseMode },
    async (url, options) => {
      assert.equal(new URL(url).pathname, `/v1${path}`);
      assert.equal(options.method, 'DELETE'); assert.equal(options.body, undefined);
      return reply();
    });
  const api = makeClient(() => new Response(null, { status: 204 }));
  assert.equal((await api.renderReceiverOutcome(path, undefined, 'DELETE')).httpStatus, 204);
  assert.throws(() => api.renderReceiverOutcome(path, { value: '' }), /RENDER_ENV_WRITE_FORBIDDEN/);
  assert.throws(() => api.render(path, { value: '' }), /RENDER_ENV_WRITE_FORBIDDEN/);
  assert.throws(() => api.renderReceiverOutcome(path.replace(/OperatorUserId$/, 'Enabled'), undefined, 'DELETE'), /RENDER_ENV_WRITE_FORBIDDEN/);
  const unavailable = makeClient(() => new Response(null, { status: 503 }));
  await assert.rejects(unavailable.renderReceiverOutcome(path, undefined, 'DELETE'), error => {
    assert.deepEqual(error.providerOutcome, { outcome: 'UNCERTAIN', httpStatus: 503 });
    return /AMBIGUOUS_PROVIDER_POST/.test(error.message);
  });
  const transport = makeClient(() => { throw Error('transport lost'); });
  await assert.rejects(transport.renderReceiverOutcome(path, undefined, 'DELETE'), /AMBIGUOUS_PROVIDER_POST/);
});

test('approved candidate passes authenticated M57 admission, deploys from FullV2/Unavailable, and verifies receipt readiness and drain', async () => {
  const f = fixture();
  const candidate = freezeCandidate({ repository: targets.repository, sha: receiverSourceSha,
    ciRunId: '46193211676', ciRunAttempt: 1 }, runnerEnv(), standingPolicy, false, receiverReleaseMode);
  const plan = await planFor(candidate);
  validateReceiverAdmissionPlan(candidate, plan, build());
  f.options.evidencePlan = plan;
  await deployReceiver(f.api, candidate, build(), row => f.audit.push(row), f.options);
  for (const [key, value] of Object.entries(receiverSettings)) {
    if (value === null) assert.equal(f.vars.has(key), false);
    else assert.equal(f.vars.get(key), value);
  }
  assert.equal(f.calls.filter(row => row[0] === 'deploy').length, 1);
  assert.equal(f.calls.filter(row => row[0] === 'render' && row[1].includes('/jobs')).length, 0);
  assert.equal(f.calls.some(row => row[0] === 'vercel' || row[0] === 'uploadVercel'), false);
  const writes = f.calls.filter(row => row[0] === 'render' && (row[2] || row[3] === 'DELETE') && row[1].includes('/env-vars/'))
    .map(row => row[1].split('/').at(-1));
  assert.deepEqual(writes.sort(), Object.keys(receiverSettings).sort());
  const configurationRows = f.audit.filter(row => row.phase.startsWith('receiver-configuration-'));
  assert.deepEqual(configurationRows.filter(row => row.phase === 'receiver-configuration-key-result')
    .map(row => [row.key, row.requestOutcome, row.requestHttpStatus]),
  Object.entries(receiverSettings).map(([key, value]) => [key, 'ACKNOWLEDGED', value === null ? 204 : 200]));
  assert.deepEqual(configurationRows.filter(row => row.phase === 'receiver-configuration-readback-result')
    .map(row => [row.key, row.httpStatus, row.comparison]),
  Object.entries(receiverSettings).map(([key, value]) => [key, value === null ? 404 : 200, value === null ? 'ABSENT' : 'MATCH']));
  assert.ok(configurationRows.every(row => !Object.hasOwn(row, 'value')));
  assert.equal(writes.some(key => key.startsWith('Yoco__') || key.includes('Receipt')), false);
  assert.ok(f.audit.some(row => row.phase === 'receiver-verified' && row.appliedMigrationCount === 57 &&
    row.restrictedOperations === 'ReceiptOnly'));
  assert.equal(f.audit.find(row => row.phase === 'receiver-configuration-staged').configurationEffective,
    'pending_until_receiver_deployed');
  assert.equal(f.audit.every(row => row.incumbentRenderDeployId === receiverIncumbent.renderDeployId &&
    row.incumbentDatabaseResourceId === receiverIncumbent.databaseResourceId &&
    row.m57EvidenceRecord === 'AQG-REC-45373150714-1' && row.m57MigrationCount === 57 &&
    row.m57EvidenceSha256 === receiverIncumbent.m57Readback.readbackSha256), true);
  assert.ok(f.audit.some(row => row.phase === 'receiver-verified' &&
    row.receiverAssemblySha256 === receiverAssemblySha256 && row.paymentAvailability === 'Held' &&
    row.receiptStore === 'ReadVerifiedAndWritable' && row.restrictedOperations === 'ReceiptOnly' &&
    row.appliedMigrationCount === 57));
  assert.equal(f.audit.every(row => JSON.stringify(row.receiverHistoricalEvidence) ===
    JSON.stringify(historicalAuditEvidence)), true);
  const receiptRows = f.audit.map(row => ({ ...row, ...candidate }));
  assert.equal(validateReceiverReceipt(receiptRows, { runId: candidate.releaseRunId,
    runAttempt: candidate.releaseRunAttempt, sha: candidate.executorSha },
  ['sha', 'releaseRunId', 'releaseRunAttempt', 'executorSha', 'policySha256']).renderDeployId, 'dep-receiver');
});

test('the incumbent admission is bound to the authenticated Render deployment and M57 evidence', () => {
  const deployment = { id: receiverIncumbent.githubDeploymentId, sha: receiverIncumbent.revision, ref: 'main',
    environment: 'main - aqualifestyle-api', original_environment: 'main - aqualifestyle-api',
    production_environment: true, created_at: receiverIncumbent.githubDeploymentCreatedAt,
    creator: { login: 'aqualifestyleclub' }, performed_via_github_app: { slug: 'render' } };
  const status = [{ id: receiverIncumbent.githubDeploymentStatusId, state: 'success',
    environment: 'main - aqualifestyle-api', created_at: receiverIncumbent.githubDeploymentSucceededAt,
    creator: { login: 'aqualifestyleclub' }, target_url: receiverIncumbent.githubDeploymentTargetUrl }];
  assert.equal(validateReceiverIncumbentDeployment(deployment, status).m57Readback.migrationCount, 57);
  assert.throws(() => validateReceiverIncumbentDeployment({ ...deployment, sha: '0'.repeat(40) }, status),
    /RECEIVER_INCUMBENT_DEPLOYMENT_UNVERIFIED/);
  assert.throws(() => validateReceiverIncumbentDeployment(deployment, [{ ...status[0], state: 'failure' }]),
    /RECEIVER_INCUMBENT_DEPLOYMENT_UNVERIFIED/);
});

test('only the pinned FullV2/Unavailable health state is accepted as the incumbent baseline', () => {
  const valid = { ...health('FullV2', { paymentAvailability: 'Unavailable' }, receiverIncumbent.revision) };
  assert.equal(validateReceiverBaselineHealth(valid).paymentAvailability, 'Unavailable');
  for (const bad of [
    { ...valid, receiver: 'Other' },
    { ...valid, body: { ...valid.body, buildId: '1'.repeat(40) } },
    { ...valid, body: { ...valid.body, paymentAvailability: 'Held' } },
    { ...valid, body: { ...valid.body, paymentAvailability: 'Available' } },
    { ...valid, body: { ...valid.body, databaseStatus: 'Unavailable' } },
    { ...valid, recovery: 'suspended' }
  ]) assert.throws(() => validateReceiverBaselineHealth(bad), /RECEIVER_BASELINE_UNVERIFIED/);
});

test('an arbitrary Render deployment or source cannot substitute for the approved incumbent', async () => {
  const f = fixture();
  f.api.gh = async route => route.endsWith('/statuses') ? [{ id: receiverIncumbent.githubDeploymentStatusId,
    state: 'success', environment: 'main - aqualifestyle-api', created_at: receiverIncumbent.githubDeploymentSucceededAt,
    creator: { login: 'aqualifestyleclub' }, target_url: receiverIncumbent.githubDeploymentTargetUrl }] : {
    id: receiverIncumbent.githubDeploymentId, sha: '1'.repeat(40), ref: 'main', environment: 'main - aqualifestyle-api',
    original_environment: 'main - aqualifestyle-api', production_environment: true,
    created_at: receiverIncumbent.githubDeploymentCreatedAt, creator: { login: 'aqualifestyleclub' },
    performed_via_github_app: { slug: 'render' } };
  await assert.rejects(deployReceiver(f.api, identity(), build(), row => f.audit.push(row), f.options),
    /RECEIVER_INCUMBENT_DEPLOYMENT_UNVERIFIED/);
  assert.equal(f.calls.some(row => row[0] === 'render' && row[2]), false);
  assert.equal(f.calls.some(row => row[0] === 'deploy'), false);
});

test('a different live Render ID is rejected before staging any setting', async () => {
  const f = fixture();
  f.options.deploymentHistory = async () => [{ id: 'dep-other', status: 'live',
    commit: { id: receiverIncumbent.revision } }];
  await assert.rejects(deployReceiver(f.api, identity(), build(), row => f.audit.push(row), f.options),
    /RECEIVER_RENDER_BASELINE_UNVERIFIED/);
  assert.equal(f.calls.some(row => row[0] === 'render' && row[2]), false);
  assert.equal(f.calls.some(row => row[0] === 'deploy'), false);
});

test('a configured pre-deploy migrator stops before config mutation or API deployment', async () => {
  const f = fixture({ preDeployCommand: 'dotnet migrator/AqualLifeStyle.Migrator.dll' });
  await assert.rejects(deployReceiver(f.api, identity(), build(), row => f.audit.push(row), f.options),
    /RECEIVER_RENDER_CONFIGURATION_UNVERIFIED/);
  assert.equal(f.calls.some(row => row[0] === 'deploy'), false);
  assert.equal(f.calls.some(row => row[0] === 'render' && row[2]), false);
});

test('failed health or authenticated readiness stops without retry, fallback, migration or frontend work', async () => {
  for (const failure of [{ failHealth: true }, { failReadiness: true }]) {
    const f = fixture(failure);
    await assert.rejects(deployReceiver(f.api, identity(), build(), row => f.audit.push(row), f.options));
    assert.equal(f.calls.filter(row => row[0] === 'deploy').length, 1);
    assert.equal(f.calls.filter(row => row[0] === 'render' && row[1].includes('/jobs')).length, 0);
    assert.equal(f.calls.some(row => row[0] === 'vercel' || row[0] === 'uploadVercel'), false);
  }
});

test('failed configuration readback stops before deployment; failed Render deployment has no fallback', async () => {
  const configuration = fixture({ failConfiguration: true });
  await assert.rejects(deployReceiver(configuration.api, identity(), build(), row => configuration.audit.push(row),
    configuration.options),
    /RECEIVER_CONFIGURATION_READBACK_FAILED/);
  assert.equal(configuration.calls.some(row => row[0] === 'deploy'), false);
  const deployment = fixture({ failDeployment: true });
  await assert.rejects(deployReceiver(deployment.api, identity(), build(), row => deployment.audit.push(row), {
    ...deployment.options, waitFor: async read => {
      const row = await read();
      if (row.status !== 'live') throw Error('RECEIVER_RENDER_DEPLOYMENT_FAILED');
      return row;
    } }), /RECEIVER_RENDER_DEPLOYMENT_FAILED/);
  assert.equal(deployment.calls.filter(row => row[0] === 'deploy').length, 1);
  assert.equal(deployment.calls.filter(row => row[0] === 'render' && row[1].includes('/jobs')).length, 0);
  assert.equal(deployment.calls.some(row => row[0] === 'vercel' || row[0] === 'uploadVercel'), false);
});

test('rejected, partially completed and uncertain configuration writes stop with every prior acknowledgement retained', async () => {
  const keys = Object.keys(receiverSettings);
  const partial = fixture({ rejectWriteAt: keys[2] });
  await assert.rejects(deployReceiver(partial.api, identity(), build(), row => partial.audit.push(row), partial.options),
    /PROVIDER_POST_REJECTED_INSPECT_BEFORE_RETRY/);
  assert.deepEqual(partial.audit.filter(row => row.phase === 'receiver-configuration-key-result')
    .map(row => [row.key, row.requestOutcome, row.requestHttpStatus]), [
      [keys[0], 'ACKNOWLEDGED', 200], [keys[1], 'ACKNOWLEDGED', 200], [keys[2], 'REJECTED', 400]
    ]);
  assert.equal(partial.calls.filter(row => row[0] === 'render' && (row[2] || row[3] === 'DELETE') && row[1].includes('/env-vars/')).length, 3);
  assert.equal(partial.calls.some(row => row[0] === 'deploy'), false);
  assert.equal(partial.vars.get(keys[0]), receiverSettings[keys[0]]);
  assert.equal(partial.vars.get(keys[1]), receiverSettings[keys[1]]);
  assert.equal(partial.vars.get(keys[2]), 'old');

  const uncertain = fixture({ uncertainWriteAt: keys[1] });
  await assert.rejects(deployReceiver(uncertain.api, identity(), build(), row => uncertain.audit.push(row), uncertain.options),
    /AMBIGUOUS_PROVIDER_POST_INSPECT_BEFORE_RETRY/);
  assert.deepEqual(uncertain.audit.filter(row => row.phase === 'receiver-configuration-key-result')
    .map(row => [row.key, row.requestOutcome, row.requestHttpStatus]), [
      [keys[0], 'ACKNOWLEDGED', 200], [keys[1], 'UNCERTAIN', undefined]
    ]);
  assert.equal(uncertain.calls.filter(row => row[0] === 'render' && row[2] && row[1].includes('/env-vars/')).length, 2);
  assert.equal(uncertain.calls.some(row => row[0] === 'deploy'), false);

  const readback = fixture({ rejectReadbackAt: keys[0] });
  await assert.rejects(deployReceiver(readback.api, identity(), build(), row => readback.audit.push(row), readback.options),
    /PROVIDER_READ_REJECTED/);
  assert.deepEqual(readback.audit.filter(row => row.phase === 'receiver-configuration-key-result')
    .map(row => [row.key, row.requestOutcome]), [[keys[0], 'ACKNOWLEDGED']]);
  assert.equal(readback.audit.find(row => row.phase === 'receiver-configuration-readback-result').comparison, 'READ_REJECTED');
  assert.equal(readback.calls.filter(row => row[0] === 'render' && row[2] && row[1].includes('/env-vars/')).length, 1);
  assert.equal(readback.calls.some(row => row[0] === 'deploy'), false);
});

test('fallback presence and a DELETE whose key still reads back present both stop before deployment', async () => {
  const fallback = fixture({ fallbackAbsent: false });
  await assert.rejects(deployReceiver(fallback.api, identity(), build(), row => fallback.audit.push(row), fallback.options),
    /RECEIVER_OPERATOR_FALLBACK_UNVERIFIED/);
  assert.equal(fallback.audit.length, 0);
  const present = fixture({ keepDeletedKey: true });
  await assert.rejects(deployReceiver(present.api, identity(), build(), row => present.audit.push(row), present.options),
    /RECEIVER_CONFIGURATION_READBACK_FAILED/);
  assert.equal(present.calls.some(row => row[0] === 'deploy'), false);
  assert.equal(present.audit.at(-1).comparison, 'MISMATCH');
});

test('the reconciled absent operator needs two absent reads and no second DELETE', async () => {
  const key = 'App__YocoCutover__OperatorUserId';
  const f = fixture();
  f.vars.delete(key);
  const q = freezeCandidate({ repository: targets.repository, sha: receiverSourceSha,
    ciRunId: '46193211676', ciRunAttempt: 1 }, runnerEnv(), standingPolicy, false, receiverReleaseMode);
  await deployReceiver(f.api, q, build(), row => f.audit.push(row),
    { ...f.options, evidencePlan: await planFor(q), operatorAlreadyAbsent: true });
  assert.ok(!f.calls.some(row => row[3] === 'DELETE'));
  assert.ok(f.audit.some(row => row.key === key && row.operation === 'VERIFY_ABSENCE'));
  assert.ok(f.audit.some(row => row.key === key && row.requestOutcome === 'ABSENT_NO_WRITE' && row.requestHttpStatus === 404));
  assert.ok(f.audit.some(row => row.key === key && row.comparison === 'ABSENT' && row.httpStatus === 404));
  const descriptor = { runId: q.releaseRunId, runAttempt: q.releaseRunAttempt, sha: q.executorSha };
  const rows = f.audit.map(row => ({ ...row, ...q }));
  assert.equal(validateReceiverReceipt(rows, descriptor, ['sha', 'executorSha', 'policySha256']).renderDeployId, 'dep-receiver');
  const altered = rows.map(row => row.key === key && row.requestOutcome === 'ABSENT_NO_WRITE' ?
    { ...row, requestHttpStatus: 204 } : row);
  assert.throws(() => validateReceiverReceipt(altered, descriptor, ['sha', 'executorSha', 'policySha256']),
    /RECEIVER_AUDIT_UNVERIFIABLE/);

  const drift = fixture();
  await assert.rejects(deployReceiver(drift.api, identity(), build(), row => drift.audit.push(row),
    { ...drift.options, operatorAlreadyAbsent: true }), /RECEIVER_OPERATOR_ALREADY_ABSENT_REQUIRED/);
  assert.ok(!drift.calls.some(row => row[3] === 'DELETE' || row[0] === 'deploy'));
});

test('receiver health and readiness reject wrong assembly, unsupported migration history and non-ReceiptOnly state', () => {
  assert.throws(() => validateReceiverHealth(health('FullV2'), receiverSourceSha));
  assert.throws(() => validateReceiverReadiness(readiness({ receiverAssemblySha256: 'b'.repeat(64) }), receiverSourceSha, digest));
  assert.throws(() => validateReceiverReadiness(readiness({ appliedMigrationCount: 60 }), receiverSourceSha, digest));
  assert.throws(() => validateReceiverReadiness(readiness({ restrictedOperations: 'Normal' }), receiverSourceSha, digest));
});

test('existing release mode defaults and existing frontend/backend modes remain accepted', () => {
  assert.equal(validateDispatchInputs({ sha: '2'.repeat(40), ci_run_id: '1', ci_run_attempt: '1' }).releaseMode, undefined);
  assert.equal(validateDispatchInputs({ sha: '2'.repeat(40), ci_run_id: '1', ci_run_attempt: '1',
    release_mode: 'post-normal-backend-v1' }).releaseMode, 'post-normal-backend-v1');
  assert.equal(validateDispatchInputs({ sha: '2'.repeat(40), ci_run_id: '1', ci_run_attempt: '1',
    release_mode: 'post-normal-backend-frontend-v1' }).releaseMode, 'post-normal-backend-frontend-v1');
});

test('workflow pins the receiver source mode to the isolated build and render-only production path', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const admission = workflow.split('  admission:')[1].split('  production:')[0];
  assert.match(workflow, /- aqgreen-m57-m60-receiver-v1/);
  assert.match(workflow, /name: \$\{\{ inputs\.release_mode == 'aqgreen-fullv2-v1' && 'Build pinned FullV2 Web Host assembly' \|\| 'Build pinned M57-M60 receiver assembly' \}\}/);
  assert.match(workflow, /--file "\$RUNNER_TEMP\/receiver-source\/docker\/api\/Dockerfile"/);
  assert.match(workflow, /--build-arg AQUA_API_ARTIFACT=M57-M60/);
  assert.match(workflow, /docker cp "\$container:\/out\/api\/AqualLifeStyle\.Web\.Host\.dll"/);
  assert.match(workflow, /\|\| 'receiver-build' \}\}-\$\{\{ needs\.candidate\.outputs\.sha \}\}/);
  assert.match(workflow, /needs\.receiver-build\.result == 'success'/);
  assert.match(workflow, /needs: \[candidate, admission\]/);
  assert.match(admission, /RECEIVER_BUILD_FILE: \$\{\{ runner\.temp \}\}\/admission\/receiver-build\.json/);
  assert.match(workflow, /RECEIVER_BUILD_FILE: \$\{\{ runner\.temp \}\}\/admission\/receiver-build\.json/);
  assert.match(workflow, /inputs\.release_mode != 'aqgreen-m57-m60-receiver-v1' && secrets\.VERCEL_TOKEN/);
  assert.match(workflow, /RECEIVER_BUILD_FILE:/);
});
