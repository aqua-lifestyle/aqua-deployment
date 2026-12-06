import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { clients, deploy, deploymentHistory, freezeCandidate, releaseKey, standingPolicy, targets, validateAdmissionJob, validatePolicy,
  validateDispatchInputs, validateRender, waitFor } from './release-control.mjs';
import { createGitHubAdmission, validateGitHubAdmission } from './github-evidence.mjs';
import { fullV2Mode, deployFullV2, validateFullV2Build, verifyFullV2RunAuthority } from './fullv2-release.mjs';
import { fullV2AliasStop, fullV2TimestampStop, readFullV2HistoryCheckpoint, readFullV2ReceiverFailure,
  validateFullV2AliasStop, validateFullV2TimestampStop } from './fullv2-execution-evidence.mjs';
import { fullV2Source, fullV2Backend, m60ReceiverDeployId } from './m60-fullv2-preflight.mjs';
import { heldSettings, m60Handoff } from './m60-fullv2-handoff.mjs';
import { receiverSourceSha, receiverAssemblySha256 } from './receiver-release.mjs';

const executorRepository = 'aqua-lifestyle/aqua-deployment', releaseRunId = '999', executorSha = 'a'.repeat(40);
const env = { GITHUB_REPOSITORY: executorRepository, GITHUB_RUN_ID: releaseRunId, GITHUB_RUN_ATTEMPT: '1',
  GITHUB_REF: 'refs/heads/main', GITHUB_REF_PROTECTED: 'true', GITHUB_SHA: executorSha, GITHUB_WORKFLOW_SHA: executorSha,
  GITHUB_WORKFLOW_REF: `${executorRepository}/.github/workflows/deploy.yml@refs/heads/main` };
const source = { repository: 'aqua-lifestyle/aqua-lifestyle', sha: fullV2Source, ciRunId: '47223512921', ciRunAttempt: 2 };
const qualified = freezeCandidate(source, env, undefined, false, fullV2Mode);
const custodian = { login: 'aqualifestyleclub', id: 307076734 }, operator = { login: 'Xolani-M', id: 86495928 };
const { serviceId, databaseId, projectId, teamId, productionId, productionHost, catalogSha256 } = m60Handoff;
const desired = fullV2Backend.webHostAssemblySha256;
const buildIdentity = { sourceSha: fullV2Source, artifact: 'FullV2', assemblySha256: desired };
const target = 'dep-syntheticfullv2';
const root = `/services/${serviceId}`, service = { id: serviceId, ownerId: 'tea-d9f04nrtqb8s73bbhj90', name: targets.render.name,
  repo: 'https://github.com/aqua-lifestyle/aqua-lifestyle', branch: 'main', suspended: 'not_suspended', autoDeploy: 'no',
  autoDeployTrigger: 'off', serviceDetails: { runtime: 'docker', healthCheckPath: '/api/health', envSpecificDetails: {
    dockerContext: '.', dockerfilePath: './docker/api/Dockerfile', preDeployCommand: '', dockerCommand: '' } } };
const at = second => new Date(Date.UTC(2026, 11, 5, 15, 0, second)).toISOString();

function rehearsal(fault, build = buildIdentity) {
  const mutations = [], audit = [];
  let tick = 30, artifact = 'M57-M60', selected = false, active = false;
  const before = { id: m60ReceiverDeployId, commit: { id: receiverSourceSha }, status: 'live',
    createdAt: at(0), startedAt: at(2), finishedAt: at(10) };
  const after = { id: target, commit: { id: fullV2Source }, trigger: 'api', status: 'live',
    createdAt: fault === 'render start before create' ? at(41) : at(40),
    startedAt: fault === 'render start before create' ? at(40) : at(41), finishedAt: at(49) };
  const response = async (url, opts) => {
    const u = new URL(url), path = u.pathname;
    if (opts.method === 'PUT' || opts.method === 'POST') {
      mutations.push({ origin: u.origin, path, method: opts.method, payload: JSON.parse(opts.body) });
      if (opts.method === 'PUT') {
        if (fault === 'selector network loss') throw Error('transport interruption');
        selected = true;
        return Response.json({ key: 'AQUA_API_ARTIFACT', value: 'FullV2' });
      }
      active = true;
      artifact = 'FullV2';
      tick = 50;
      return Response.json({ ...after, status: 'created', ...(fault === 'wrong acknowledged revision' ? { commit: { id: receiverSourceSha } } : {}) });
    }
    if (u.origin === 'https://api.render.com') {
      if (path === `/v1${root}`) return Response.json(service);
      if (path === `/v1${root}/instances`) return Response.json([{ id: `${serviceId}-${active ? fault === 'instance drift' && tick > 51 ? 'xxxxx' : 'fghij' : 'abcde'}`,
        createdAt: at(active ? 45 : 5) }]);
      if (path === `/v1${root}/deploys`) return Response.json((active ? [{ ...after,
        createdAt: fault === 'inventory rollout drift' ? at(39) : after.createdAt }, { ...before, status: 'deactivated' }] : [before]).map(deploy => ({ deploy })));
      if (path === `/v1${root}/deploys/${target}`) return Response.json({ ...after,
        trigger: fault === 'missing provider provenance' ? undefined : fault === 'manual deployment' ? 'manual' : 'api',
        commit: fault === 'missing live source' ? undefined : after.commit,
        status: fault === 'provider deploy failed' ? 'update_failed' : 'live' });
      if (path === '/v1/env-groups') return Response.json([]);
      if (path.startsWith('/v1/blueprints/')) return Response.json({ id: path.split('/').at(-1), status: 'paused', autoSync: false,
        resources: [serviceId, databaseId].map(id => ({ id })) });
      const key = path.split('/').at(-1);
      const value = key === 'DATABASE_URL' ? `postgresql://${databaseId}:5432/aqualifestyle` : key === 'AQUA_API_ARTIFACT'
        ? selected && fault !== 'selector drift' ? 'FullV2' : 'M57-M60' : heldSettings[key];
      const drift = fault === key || active && fault === `after:${key}`;
      return !drift && value == null ? new Response(null, { status: 404 }) : Response.json({ key, value: drift ? 'true' : value });
    }
    if (u.origin === 'https://api.vercel.com') {
      if (path.startsWith('/v4/aliases/')) return Response.json({ alias: productionHost, projectId,
        deploymentId: fault === 'wrong canonical alias' ? 'dpl_foreign' : productionId, redirect: null });
      if (path.endsWith('/rolling-release')) return Response.json(fault === 'missing rolling evidence' ? {} :
        { rollingRelease: fault === 'active rolling release' ? { state: 'ACTIVE' } : null });
      if (path === '/v6/deployments') {
        const incumbent = { uid: productionId, projectId, ownerId: teamId, target: 'production', created: 100,
          readyState: 'READY', readySubstate: 'PROMOTED' };
        const conflicting = { ...incumbent, uid: 'dpl_foreign', created: 101 };
        const rows = [incumbent];
        if (fault === 'conflicting production deployment') rows.unshift(conflicting);
        if (fault === 'queued production deployment') rows.unshift({ ...conflicting, readyState: 'QUEUED' });
        if (fault === 'rolling inventory deployment') rows.unshift({ ...conflicting, readySubstate: 'ROLLING' });
        return Response.json({ deployments: rows, pagination: { count: rows.length,
          next: fault === 'incomplete inventory' ? 100 : null } });
      }
      if (path.endsWith('/aliases')) return Response.json({ aliases: [{ alias: productionHost, deploymentId: productionId }] });
      if (path.endsWith(productionHost)) return Response.json({ name: productionHost, projectId, verified: true });
      if (path.endsWith(`/projects/${projectId}`)) return Response.json({ id: projectId, accountId: teamId,
        targets: { production: { id: fault === 'alias drift' && active ? 'dpl_foreign' : productionId } } });
      if (path.endsWith(productionId)) return Response.json({ id: productionId, projectId, ownerId: teamId, target: 'production',
        readyState: 'READY', readySubstate: fault === 'staged deployment' ? 'STAGED' : 'PROMOTED',
        aliasAssigned: true, aliasError: null, createdAt: 100,
        ...(fault === 'pending alias job' ? { lastAliasRequest: { jobStatus: 'pending' } } : {}) });
    }
    assert.fail(`Unexpected route: ${u.origin}${path}`);
  };
  const scoped = clients({ AQGREEN_FULLV2_MODE: fullV2Mode, RENDER_API_KEY: 'test-only', VERCEL_TOKEN: 'test-only' }, response);
  const api = {
    ...scoped,
    executor: async () => {
      const waiting = audit.findLast(r => r.phase === `fullv2-waiting-${active ? 'after' : 'before'}`);
      const { deployId, instanceId, serviceId, sourceSha, readinessSha256 } = waiting;
      const phase = active ? 'after' : 'before';
      if (tick <= (active ? 50 : 30)) return [];
      if (tick === (active ? 51 : 31)) tick++;
      const own = { releaseRunId, releaseRunAttempt: 1, executorSha, phase, sourceSha, deployId, instanceId, serviceId,
        observedAt: at(active ? 51 : 31), readinessSha256 };
      const comment = (user, fields) => ({ id: active ? 13 : 11,
        user, issue_url: `https://api.github.com/repos/${executorRepository}/issues/96`, created_at: own.observedAt,
        updated_at: own.observedAt, body: JSON.stringify({ contract: 'aqua.fullv2-sql-observation-v1', ...own, ...fields }) });
      const sql = comment(fault === 'untrusted SQL' ? operator : custodian, { databaseId, catalogSha256, migrationCount: fault === 'not M60' ? 59 : 60,
        ...(fault === 'wrong SQL deployment' && active ? { deployId: 'dep-unrelated' } : {}),
        readOnlyTransaction: true, receiptIntegrityVerified: true, receiptsSha256: '1'.repeat(64), heldInboxSha256: '2'.repeat(64),
        paymentsSha256: active && fault === 'payment drift' ? 'b'.repeat(64) : '3'.repeat(64), cutoverSha256: '4'.repeat(64),
        ...(active ? { beforeObservationSha256: waiting.beforeObservationSha256, existingReceiptRowsUnchanged: true,
          existingHeldInboxRowsUnchanged: fault !== 'held inbox rows changed', interveningActivity: 'VERIFIED_HELD_RECEIPT_APPEND_ONLY',
          interveningActivitySha256: '5'.repeat(64) } : {}) });
      if (fault === 'missing after SQL' && active || fault === 'missing before SQL' && !active) return [];
      return [sql];
    },
    health: async () => ({ status: 200, receiver: artifact, recovery: null, body: { status: 'Healthy', environment: 'Production',
      buildId: active ? fullV2Source : receiverSourceSha, databaseStatus: 'Healthy', redisStatus: 'Healthy',
      dataProtectionKeyStoreStatus: 'Healthy', paymentAvailability: active && fault === 'payment not held' ? 'Available' : 'Held',
      aqGreenOperationalReadiness: 'NotCommissioned', contractCapabilities: [] } }),
    receiverReadiness: async () => ({ status: 200, body: { contract: 'aqua.yoco-receipt-readiness', version: 1,
      status: 'Ready', mode: 'M57-M60', buildId: receiverSourceSha, receiverAssemblySha256, appliedMigrationCount: 60,
      receiptStore: 'ReadVerifiedAndWritable', restrictedOperations: fault === 'not receipt-only' ? 'Normal' : 'ReceiptOnly' } }),
    readiness: async () => ({ status: 200, body: { contract: 'aqua.production-readiness', version: 1, status: 'Ready',
      buildId: fullV2Source, birdConfiguration: 'StartupValidated', yocoConfiguration: 'StartupValidated',
      profile: 'normal-integrated', restrictedOperations: fault === 'not configuration held' ? 'Normal' : 'ConfigurationHeld' } })
  };
  return { audit, mutations, run: () => deployFullV2(api, qualified, row => audit.push(row), {
    guard: async () => {}, fullV2Build: build, waitFor, deploymentHistory, validateRender, now: () => Date.parse(at(tick)),
    pause: async () => { tick++; }, attempts: 3
  }) };
}

test('write-blocked release accepts a proven stable alias without legacy job metadata and verifies rollout and SQL continuity', async () => {
  const r = rehearsal();
  await r.run();
  assert.deepEqual(r.mutations, [
    { origin: 'https://api.render.com', method: 'PUT', path: `/v1${root}/env-vars/AQUA_API_ARTIFACT`, payload: { value: 'FullV2' } },
    { origin: 'https://api.render.com', method: 'POST', path: `/v1${root}/deploys`, payload: { commitId: fullV2Source, clearCache: 'do_not_clear' } }
  ]);
  assert.deepEqual(r.audit.map(row => row.phase), ['fullv2-waiting-before', 'fullv2-observed-before', 'fullv2-selector-requesting',
    'fullv2-render-requesting', 'fullv2-render-requested', 'fullv2-waiting-after', 'fullv2-observed-after', 'fullv2-backend-verified']);
  const last = r.audit.at(-1);
  assert.equal(last.renderDeployId, target);
  assert.equal(last.renderTrigger, 'api');
  assert.equal(last.buildWebHostAssemblySha256, desired);
  assert.equal(last.exactServingInstanceDllChecksum, 'NOT_VERIFIED');
  assert.equal(last.cryptographicProofOfRunningBytes, false);
  assert.equal(last.rollbackVerified, false);
  assert.equal(Object.hasOwn(last, 'webHostAssemblySha256'), false);
  assert.equal(last.frontendPromotionAuthorized, false);
});

test('Render may acknowledge start before creation without rejecting the rollout bracket', async () => {
  const r = rehearsal('render start before create');
  await r.run();
  assert.equal(r.audit.at(-1).phase, 'fullv2-backend-verified');
  assert.equal(r.mutations.length, 2);
});

test('rejected, ambiguous or unverified operations never retry, repair or touch a frontend alias', async () => {
  for (const [fault, writes, code] of [
    ...['wrong canonical alias', 'missing rolling evidence', 'active rolling release', 'conflicting production deployment',
      'queued production deployment', 'rolling inventory deployment', 'incomplete inventory', 'staged deployment',
      'pending alias job'].map(fault => [fault, 0, 'FULLV2_VERCEL_ALIAS_DRIFT']),
    ['not M60', 0, 'FULLV2_SQL_M60_AND_RECEIPT_INTEGRITY_REQUIRED'],
    ['untrusted SQL', 0, 'FULLV2_WITNESS_TIMEOUT'],
    ['missing before SQL', 0, 'FULLV2_WITNESS_TIMEOUT'],
    ['not receipt-only', 0, 'RECEIVER_READINESS_FAILED'],
    ['App__AQGreenV2__Commissioning__Enabled', 0, 'NORMAL_RUNTIME_CONFIGURATION_UNVERIFIED'],
    ['App__WeeklyCommissions__Enabled', 0, 'NORMAL_RUNTIME_CONFIGURATION_UNVERIFIED'],
    ['App__AutomaticPayouts__Enabled', 0, 'NORMAL_RUNTIME_CONFIGURATION_UNVERIFIED'],
    ['after:App__FinancialOperations__Enabled', 2, 'NORMAL_RUNTIME_CONFIGURATION_UNVERIFIED'],
    ['selector drift', 1, 'NORMAL_RUNTIME_CONFIGURATION_UNVERIFIED'],
    ['selector network loss', 1, 'AMBIGUOUS_PROVIDER_POST'],
    ['wrong acknowledged revision', 2, 'FULLV2_DEPLOYMENT_ACKNOWLEDGEMENT_MISMATCH'],
    ['missing provider provenance', 2, 'FULLV2_RENDER_ROLLOUT_PROVENANCE_MISMATCH'],
    ['manual deployment', 2, 'FULLV2_RENDER_ROLLOUT_PROVENANCE_MISMATCH'],
    ['inventory rollout drift', 2, 'FULLV2_RENDER_ROLLOUT_PROVENANCE_MISMATCH'],
    ['missing live source', 2, 'FULLV2_DEPLOYMENT_IDENTITY_DRIFT'],
    ['provider deploy failed', 2, 'PROVIDER_DEPLOYMENT_FAILED'],
    ['payment not held', 2, 'FULLV2_HELD_RUNTIME_UNVERIFIED'],
    ['alias drift', 2, 'FULLV2_VERCEL_ALIAS_DRIFT'],
    ['instance drift', 2, 'FULLV2_SERVING_INSTANCE_CHANGED'],
    ['missing after SQL', 2, 'FULLV2_WITNESS_TIMEOUT'],
    ['wrong SQL deployment', 2, 'FULLV2_WITNESS_IDENTITY_MISMATCH'],
    ['not configuration held', 2, 'PROTECTED_RUNTIME_READINESS_FAILED'],
    ['payment drift', 2, 'FULLV2_SQL_RECEIPT_CONTINUITY_MISMATCH'],
    ['held inbox rows changed', 2, 'FULLV2_SQL_RECEIPT_CONTINUITY_MISMATCH']
  ]) {
    const r = rehearsal(fault);
    await assert.rejects(r.run(), new RegExp(code), fault);
    assert.equal(r.mutations.length, writes, fault);
    assert.ok(r.mutations.every(write => write.origin === 'https://api.render.com'), fault);
    assert.equal(r.audit.some(row => row.phase === 'fullv2-backend-verified'), false, fault);
  }
  for (const build of [null, { ...buildIdentity, sourceSha: receiverSourceSha }]) {
    const r = rehearsal(undefined, build);
    await assert.rejects(r.run(), /FULLV2_BUILD_IDENTITY_MISMATCH/);
    assert.deepEqual(r.mutations, []);
  }
});

test('purpose and build are pinned, and only a fresh owner dispatch can request the FullV2 operation', async () => {
  const dispatch = { release_mode: fullV2Mode, ci_run_id: source.ciRunId, ci_run_attempt: '2', sha: fullV2Source };
  assert.equal(validateDispatchInputs(dispatch).releaseMode, fullV2Mode);
  for (const drift of [{ sha: receiverSourceSha }, { prospective_mode: 'capture-baseline' }])
    assert.throws(() => validateDispatchInputs({ ...dispatch, ...drift }), /FULLV2_RELEASE_SCOPE_REQUIRED/);
  assert.throws(() => freezeCandidate(source, { ...env, GITHUB_RUN_ATTEMPT: '2' }, undefined, false, fullV2Mode), /FULLV2_RELEASE_SCOPE_REQUIRED/);
  assert.notEqual(releaseKey(qualified), releaseKey(freezeCandidate(source, env)));
  validateFullV2Build(buildIdentity, qualified);
  assert.throws(() => validateFullV2Build({ ...buildIdentity, assemblySha256: receiverAssemblySha256 }, qualified), /FULLV2_BUILD_IDENTITY_MISMATCH/);
  const run = { id: Number(releaseRunId), run_attempt: 1, status: 'in_progress', head_sha: executorSha, actor: custodian, triggering_actor: custodian };
  await verifyFullV2RunAuthority({ executor: async () => run }, qualified);
  await assert.rejects(verifyFullV2RunAuthority({ executor: async () => ({ ...run, triggering_actor: operator }) }, qualified), /FULLV2_OWNER_DISPATCH_REQUIRED/);
  await assert.rejects(verifyFullV2RunAuthority({ executor: async () => ({ ...run, actor: operator, triggering_actor: operator }) },
    qualified), /FULLV2_OWNER_DISPATCH_REQUIRED/);
});

test('FullV2 qualification binds the pinned build and operator to a nondeployable receipt', async () => {
  const dispatch = { release_mode: fullV2Mode, ci_run_id: source.ciRunId, ci_run_attempt: '2', sha: fullV2Source };
  assert.equal(validateDispatchInputs({ ...dispatch, qualification_only: 'true' }).qualificationOnly, true);
  assert.equal(validateDispatchInputs({ ...dispatch, qualification_only: 'false' }).qualificationOnly, false);
  assert.throws(() => validateDispatchInputs({ ...dispatch, qualification_only: true, sha: receiverSourceSha }), /FULLV2_RELEASE_SCOPE_REQUIRED/);
  const q = freezeCandidate(source, env, standingPolicy, true, fullV2Mode);
  validateFullV2Build(buildIdentity, q);
  assert.throws(() => validateFullV2Build({ ...buildIdentity, sourceSha: receiverSourceSha }, q), /FULLV2_BUILD_IDENTITY_MISMATCH/);
  const run = { id: Number(releaseRunId), run_attempt: 1, status: 'in_progress', head_sha: executorSha };
  const runAs = (actor, triggering_actor) => ({ executor: async () => ({ ...run, actor, triggering_actor }) });
  for (const trusted of [custodian, operator]) await verifyFullV2RunAuthority(runAs(trusted, trusted), q);
  await assert.rejects(verifyFullV2RunAuthority(runAs(operator, custodian), q), /FULLV2_QUALIFICATION_OPERATOR_REQUIRED/);
  await assert.rejects(verifyFullV2RunAuthority(runAs({ ...operator, id: 1 }, { ...operator, id: 1 }), q), /FULLV2_QUALIFICATION_OPERATOR_REQUIRED/);

  const now = () => Date.parse(at(30));
  const evidence = { ...source, mode: 'github-evidence-v1', policySha256: q.policySha256,
    inventorySha256: standingPolicy.authorization.inventorySha256, completedAt: at(10) };
  const receipt = createGitHubAdmission(q, standingPolicy, evidence, now);
  assert.equal(receipt.fullV2Deployment, fullV2Mode);
  assert.equal(receipt.qualificationOnly, true);
  validateGitHubAdmission(receipt, q, standingPolicy, evidence, now);
  assert.throws(() => validateGitHubAdmission(receipt, qualified, standingPolicy, evidence, now), /ADMISSION_RECEIPT_MISMATCH/);
  assert.throws(() => validateGitHubAdmission({ ...receipt, qualificationOnly: false }, qualified, standingPolicy, evidence, now), /ADMISSION_RECEIPT_MISMATCH/);
  const forbidden = new Proxy({}, { get() { assert.fail('Qualification must deny before any API access'); } });
  assert.throws(() => validatePolicy(q, forbidden), /QUALIFICATION_ONLY_CANNOT_DEPLOY/);
  await assert.rejects(deploy(forbidden, q, standingPolicy, () => {}), /QUALIFICATION_ONLY_CANNOT_DEPLOY/);
  await assert.rejects(deployFullV2(forbidden, q, () => {}, forbidden), /QUALIFICATION_ONLY_CANNOT_DEPLOY/);
});

test('FullV2 CLI admission reaches the CI qualifier while the entry module is still evaluating', () => {
  const fixture = fileURLToPath(new URL('./fixtures/fullv2-admission-cli-cycle.mjs', import.meta.url));
  execFileSync(process.execPath, [fixture], { stdio: 'pipe', timeout: 5000 });
});

test('FullV2 credentials cannot be used for generic Render writes, jobs, or any Vercel mutation', async () => {
  const noNetwork = () => assert.fail('Forbidden request reached the network');
  const disabled = clients({}, noNetwork), enabled = clients({ AQGREEN_FULLV2_MODE: fullV2Mode }, noNetwork);
  await assert.rejects(disabled.fullV2.setSelector(), /FULLV2_CLIENT_MODE_MISMATCH/);
  assert.throws(() => enabled.render(`${root}/jobs`, { startCommand: 'ignored' }), /FULLV2_RENDER_CALL_FORBIDDEN/);
  assert.throws(() => enabled.render(`${root}/env-vars/App__Recovery__Enabled`, { value: 'true' }), /FULLV2_RENDER_CALL_FORBIDDEN/);
  assert.throws(() => enabled.vercel('/v13/deployments', {}), /FULLV2_VERCEL_CALL_FORBIDDEN/);
  await assert.rejects(enabled.uploadVercel(Buffer.alloc(0), ''), /FULLV2_VERCEL_CALL_FORBIDDEN/);
});

test('the FullV2 build must succeed in this workflow attempt before production', async () => {
  const names = ['Qualify immutable source candidate', 'Capture prospective provider baseline', 'Build pinned FullV2 Web Host assembly',
    'Verify approved GitHub evidence before provider access', 'Unattended recovery release'];
  const jobs = names.map((name, i) => ({ name, run_id: 999, run_attempt: 1, status: i === 4 ? 'in_progress' : 'completed',
    conclusion: i === 4 ? null : i === 1 ? 'skipped' : 'success' }));
  const api = { executor: async () => ({ total_count: jobs.length, jobs }) };
  await validateAdmissionJob(api, qualified);
  jobs[2].conclusion = 'skipped';
  await assert.rejects(validateAdmissionJob(api, qualified), /ADMISSION_JOB_NOT_SUCCESSFUL/);
  const yaml = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  assert.match(yaml, /--target runtime --build-arg AQUA_API_ARTIFACT=FullV2/);
  assert.match(yaml, /AQGREEN_FULLV2_MODE:.*aqgreen-fullv2-v1/);
});

test('repointing or rerunning the failed receiver execution cannot become an accepted historical checkpoint', async () => {
  const api = { executor: async route => {
    assert.equal(route, '/actions/runs/47027739582');
    return { id: 47027739582, run_attempt: 2, conclusion: 'failure' };
  } };
  await assert.rejects(readFullV2ReceiverFailure(api), /FULLV2_RECEIVER_HISTORY_DRIFT/);
  await assert.rejects(readFullV2HistoryCheckpoint(api, []), /FULLV2_HISTORY_CHECKPOINT_DRIFT/);
});

test('only the exact authenticated alias-guard failure is recognized as a pre-write stop', () => {
  const p = fullV2AliasStop;
  const run = { id: Number(p.runId), run_number: p.runNumber, run_attempt: 1, head_sha: p.executorSha, status: 'completed',
    conclusion: 'failure', event: 'workflow_dispatch', head_branch: 'main', path: '.github/workflows/deploy.yml',
    repository: { full_name: executorRepository }, head_repository: { full_name: executorRepository },
    actor: custodian, triggering_actor: custodian };
  const job = { id: p.productionJobId, run_id: run.id, run_attempt: 1, status: 'completed',
    name: 'Unattended recovery release', conclusion: 'failure', steps: [
      { name: 'Revalidate policy, provenance, providers and recovery before automatic deployment', conclusion: 'failure' }
    ] };
  const descriptor = { runId: p.runId, runAttempt: p.attempt, sha: p.executorSha, artifactId: p.artifactId };
  const artifact = { id: p.artifactId, digest: p.archiveDigest };
  const bytes = Buffer.from(JSON.stringify({ phase: 'failed', code: p.terminalFailureCode, version: 4,
    repository: qualified.repository, sha: fullV2Source, ciRunId: '47223512921', ciRunAttempt: 2,
    releaseRunId: p.runId, releaseRunAttempt: 1, policySha256: qualified.policySha256, environment: qualified.environment,
    profile: qualified.profile, renderServiceId: serviceId, vercelProjectId: projectId, vercelTeamId: teamId,
    executorRepository, executorSha: p.executorSha, fullV2Deployment: fullV2Mode, qualificationOnly: false }) + '\n');
  const validate = (d = {}) => validateFullV2AliasStop(d.candidate ?? qualified, d.run ?? run, d.attempt ?? 1,
    d.job ?? job, d.descriptor ?? descriptor, d.artifact ?? artifact, d.bytes ?? bytes);
  const proof = validate();
  assert.equal(proof.outcome, 'FAILED_PRE_WRITE_STOP');
  assert.equal(proof.originalConclusion, 'failure');
  assert.equal(proof.providerWriteInitiated, false);
  assert.equal(proof.successfulPredecessor, false);
  assert.equal(proof.continuationAuthorized, false);
  for (const drift of [{ run: { ...run, id: run.id + 1 } }, { run: { ...run, run_attempt: 2 } }, { attempt: 2 },
    { candidate: { ...qualified, fullV2Deployment: undefined } }, { job: { ...job, id: 1 } },
    { artifact: { ...artifact, digest: 'sha256:' + 'a'.repeat(64) } },
    { bytes: Buffer.concat([Buffer.from('{"phase":"fullv2-selector-requesting"}\n'), bytes]) }])
    assert.throws(() => validate(drift), /FULLV2_ALIAS_STOP_(?:EXECUTION|JOB|AUDIT)_DRIFT/);
});

test('only the exact authenticated Render timestamp failure is recognized as a pre-write stop', () => {
  const p = fullV2TimestampStop;
  const run = { id: Number(p.runId), run_number: p.runNumber, run_attempt: 1, head_sha: p.executorSha, status: 'completed',
    conclusion: 'failure', event: 'workflow_dispatch', head_branch: 'main', path: '.github/workflows/deploy.yml',
    repository: { full_name: executorRepository }, head_repository: { full_name: executorRepository },
    actor: custodian, triggering_actor: custodian };
  const job = { id: p.productionJobId, run_id: run.id, run_attempt: 1, status: 'completed',
    name: 'Unattended recovery release', conclusion: 'failure', steps: [
      { name: 'Revalidate policy, provenance, providers and recovery before automatic deployment', conclusion: 'failure' }
    ] };
  const descriptor = { runId: p.runId, runAttempt: p.attempt, sha: p.executorSha, artifactId: p.artifactId };
  const artifact = { id: p.artifactId, digest: p.archiveDigest };
  const bytes = Buffer.from('{"phase":"failed","code":"FULLV2_INSTANCE_NOT_BOUND_TO_ROLLOUT","version":4,"repository":"aqua-lifestyle/aqua-lifestyle","sha":"103d9602fd92894ce805a879a3b8c4ed8f7be33a","ciRunId":"47223512921","ciRunAttempt":2,"releaseRunId":"47627022398","releaseRunAttempt":1,"policySha256":"5f21c1b047373432254f08fef94183de20c202ec56261f723f7e16009aa2e196","environment":"production-release","profile":"normal-integrated","renderServiceId":"srv-d9f0k8e1a83c73d8n1b0","vercelProjectId":"prj_6qL1e43KhsWrRshY5GxdmGl3HGMz","vercelTeamId":"team_Hc3BWfhTLfwLzwbgbtaasBUY","executorRepository":"aqua-lifestyle/aqua-deployment","executorSha":"ab202f9bd4d800c40fc97d0c05eaf73228d151e4","fullV2Deployment":"aqgreen-fullv2-v1","qualificationOnly":false}\n');
  const validate = (d = {}) => validateFullV2TimestampStop(d.candidate ?? qualified, d.run ?? run, d.attempt ?? 1,
    d.job ?? job, d.descriptor ?? descriptor, d.artifact ?? artifact, d.bytes ?? bytes);
  const proof = validate();
  assert.equal(proof.outcome, 'FAILED_PRE_WRITE_STOP');
  assert.equal(proof.originalConclusion, 'failure');
  assert.equal(proof.providerWriteInitiated, false);
  assert.equal(proof.successfulPredecessor, false);
  assert.equal(proof.continuationAuthorized, false);
  assert.equal(proof.providerReadback.liveRenderDeployId, 'dep-dc8e6vk9v7es738tjs4g');
  for (const drift of [{ run: { ...run, id: run.id + 1 } }, { run: { ...run, run_attempt: 2 } }, { attempt: 2 },
    { candidate: { ...qualified, fullV2Deployment: undefined } }, { candidate: { ...qualified, sha: receiverSourceSha } },
    { run: { ...run, actor: operator } }, { job: { ...job, id: 1 } },
    { artifact: { ...artifact, digest: 'sha256:' + 'a'.repeat(64) } },
    { bytes: Buffer.concat([bytes, bytes]) }])
    assert.throws(() => validate(drift), /FULLV2_TIMESTAMP_STOP_(?:EXECUTION|JOB|AUDIT)_DRIFT/);
});
