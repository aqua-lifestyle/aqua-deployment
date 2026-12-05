import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { receiverSourceSha, receiverAssemblySha256 } from './receiver-release.mjs';
import { liveReceiverVerificationMode as mode, verifyLiveReceiver } from './verify-live-receiver.mjs';
import { fullV2Source } from './m60-fullv2-preflight.mjs';
import { requiredJobs } from './release-control.mjs';

const oidcUrl = 'https://pipelines.actions.githubusercontent.com/issue';
const readinessUrl = 'https://aqualifestyle-api.onrender.com/api/deployment-readiness';
const sourceRepo = 'https://api.github.com/repos/aqua-lifestyle/aqua-lifestyle';
const evidenceToken = 'evidence-token-canary', requestToken = 'request-token-canary', oidcToken = 'oidc-token-canary';
const executor = 'aqua-lifestyle/aqua-deployment';
const env = { GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: executor, GITHUB_REPOSITORY_ID: '1423239668',
  GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', GITHUB_REF_PROTECTED: 'true',
  GITHUB_WORKFLOW_REF: `${executor}/.github/workflows/deploy.yml@refs/heads/main`, GITHUB_SHA: 'a'.repeat(40),
  GITHUB_WORKFLOW_SHA: 'a'.repeat(40), GITHUB_RUN_ID: '200', GITHUB_RUN_ATTEMPT: '1',
  AQGREEN_RELEASE_MODE: mode, AQGREEN_QUALIFICATION_ONLY: 'true', AQGREEN_PROSPECTIVE_MODE: 'none',
  SOURCE_SHA: receiverSourceSha, SOURCE_CI_RUN: '46833011083', SOURCE_CI_ATTEMPT: '1',
  AQGREEN_EVIDENCE_READ_TOKEN: evidenceToken, ACTIONS_ID_TOKEN_REQUEST_URL: oidcUrl, ACTIONS_ID_TOKEN_REQUEST_TOKEN: requestToken };
const creator = { id: 307076734, login: 'aqualifestyleclub' };
const environment = 'main - aqualifestyle-api';
const renderDeployId = 'dep-dc8e6vk9v7es738tjs4g';
const deploy = { id: 8245736389, sha: receiverSourceSha, ref: 'main', task: 'deploy', environment,
  original_environment: environment, production_environment: true, transient_environment: false,
  created_at: '2026-12-03T03:35:26Z', performed_via_github_app: { id: 14658, slug: 'render' }, creator };
const status = { id: 23800854157, state: 'success', environment, creator, created_at: '2026-12-03T03:36:13Z',
  target_url: `https://dashboard.render.com/web/srv-d9f0k8e1a83c73d8n1b0/deploys/${renderDeployId}` };
const readiness = { contract: 'aqua.yoco-receipt-readiness', version: 1, status: 'Ready', buildId: receiverSourceSha,
  mode: 'M57-M60', receiverAssemblySha256, appliedMigrationCount: 57, receiptStore: 'ReadVerifiedAndWritable',
  restrictedOperations: 'ReceiptOnly' };

function fixture({ deployment = deploy, secondDeployment = deployment, renderStatus = status, runtime = readiness,
  readinessStatus = 200, paymentAvailability = 'Held' } = {}) {
  const calls = [];
  let lists = 0;
  const fetcher = async (url, opts) => {
    const u = new URL(url);
    checkRequest(opts);
    calls.push(u.pathname);
    if (url.startsWith(`${sourceRepo}/deployments`)) {
      assert.equal(opts.headers.Authorization, `Bearer ${evidenceToken}`);
      assert.equal(u.searchParams.get('per_page'), '1');
      if (u.pathname.endsWith('/statuses')) {
        assert.equal(u.pathname, `/repos/aqua-lifestyle/aqua-lifestyle/deployments/${deploy.id}/statuses`);
        return Response.json([renderStatus]);
      }
      assert.equal(u.pathname, '/repos/aqua-lifestyle/aqua-lifestyle/deployments');
      assert.equal(u.searchParams.get('environment'), environment);
      return Response.json([lists++ === 0 ? deployment : secondDeployment]);
    }
    if (url.startsWith(oidcUrl + '?')) {
      assert.equal(u.searchParams.get('audience'), readinessUrl);
      assert.equal(opts.headers.Authorization, `Bearer ${requestToken}`);
      return Response.json({ value: oidcToken });
    }
    if (url.startsWith(readinessUrl + '?')) {
      assert.equal(opts.headers.Authorization, `Bearer ${oidcToken}`);
      assert.equal(u.searchParams.get('expectedRevision'), receiverSourceSha);
      assert.equal(u.searchParams.get('expectedReceiverSha256'), receiverAssemblySha256);
      return Response.json(runtime, { status: readinessStatus });
    }
    assert.equal(url, 'https://aqualifestyle-api.onrender.com/api/health');
    assert.equal(opts.headers.Authorization, undefined);
    return Response.json({ result: { status: 'Healthy', environment: 'Production', buildId: receiverSourceSha,
      databaseStatus: 'Healthy', redisStatus: 'Healthy', dataProtectionKeyStoreStatus: 'Healthy', paymentAvailability } },
    { headers: { 'x-aqua-yoco-receiver': 'M57-M60' } });
  };
  return { fetcher, calls };
}

function checkRequest(opts) {
  assert.equal(opts.method, 'GET');
  assert.equal(opts.body, undefined);
  assert.equal(opts.redirect, 'error');
}

const m60Runtime = { ...readiness, appliedMigrationCount: 60 };
const fullV2Env = { ...env, SOURCE_SHA: fullV2Source, SOURCE_CI_RUN: '47223512921', GH_TOKEN: 'executor-token-canary' };
const appRepo = { full_name: 'aqua-lifestyle/aqua-lifestyle' };
const executorRepo = { full_name: executor };
const approvedHead = '192cfce58ad14dc3bfeb24e66a56f3c14886bae1';
const m60Report = '{"mode":"after","observedAt":"2026-12-03T12:50:01.691825+00:00","migrationCount":60,"latest":"20261128175927_BindVerifiedAQGreenHistoricalCounts","tailPresent":["20261128123707_AddAQGreenAdministratorAdmission","20261128142657_GuardAQGreenHistoricalReviewCancellation","20261128175927_BindVerifiedAQGreenHistoricalCounts"],"catalogSha256":"ab55e2b96d575ad3b7526f46b25d4d6d3957a053abf2d14a360169e36a28bb68","originalLoginRetained":true,"exactM60History":true,"exactM60Catalog":true,"unchangedReceiptsPaymentsInbox":true,"unchangedCutoverControl":true}\r\n';

function fullV2Fixture({ runtime = m60Runtime, mutate = () => {} } = {}) {
  const f = fixture({ runtime });
  const runId = Number(fullV2Env.SOURCE_CI_RUN);
  const runPath = `/actions/runs/${runId}`;
  const commit = { sha: fullV2Source, tree: { sha: '5e6acdaa967595d6803e3abc9a2548266ebdd2c9' },
    parents: [{ sha: receiverSourceSha }, { sha: approvedHead }] };
  const ciRun = { id: runId, run_attempt: 1, repository: appRepo, head_repository: appRepo, event: 'push', head_branch: 'main',
    path: '.github/workflows/ci.yml', name: 'Continuous integration', status: 'completed', conclusion: 'success', head_sha: fullV2Source };
  const app = {
    [runPath]: ciRun,
    [`${runPath}/attempts/1/jobs?per_page=100`]: { total_count: requiredJobs.length,
      jobs: requiredJobs.map((name, i) => ({ id: i + 1, name, run_id: runId, run_attempt: 1,
        status: 'completed', conclusion: 'success', check_run_url: `${sourceRepo}/check-runs/${i + 1}` })) },
    '/git/ref/heads/main': { object: { sha: fullV2Source } }, [`/git/commits/${fullV2Source}`]: commit,
    '/pulls/142': { merged: true, merge_commit_sha: fullV2Source, head: { sha: approvedHead }, base: { ref: 'main', repo: appRepo } },
    '/pulls/142/reviews?per_page=100': [{ id: 6180154027, state: 'APPROVED', commit_id: approvedHead, user: { ...creator } }]
  };
  const execution = {
    '/issues/96/comments?per_page=100': [],
    '/issues/comments/7378917417': { id: 7378917417, user: { ...creator }, body: m60Report,
      created_at: '2026-12-03T12:50:28Z', updated_at: '2026-12-03T12:50:28Z',
      issue_url: `https://api.github.com/repos/${executor}/issues/95` },
    '/actions/runs/47027739582': { id: 47027739582, run_attempt: 1, head_sha: '4908733c6aa6249aab9b0eedd5771fcb2255f4d8',
      repository: executorRepo, head_repository: executorRepo, event: 'workflow_dispatch', head_branch: 'main',
      path: '.github/workflows/deploy.yml', status: 'completed', conclusion: 'failure' }
  };
  mutate(app, execution);
  const executorApi = `https://api.github.com/repos/${executor}`;
  return async (url, opts) => {
    checkRequest(opts);
    for (const [root, map, token] of [[sourceRepo, app, evidenceToken], [executorApi, execution, fullV2Env.GH_TOKEN]]) {
      if (url.startsWith(root) && Object.hasOwn(map, url.slice(root.length))) {
        assert.equal(opts.headers.Authorization, `Bearer ${token}`);
        return Response.json(map[url.slice(root.length)]);
      }
    }
    assert.ok(!url.startsWith(executorApi), 'No unplanned executor reads');
    return f.fetcher(url, opts);
  };
}

test('exact merged FullV2 preflight checks independent M60 evidence and a fresh live receipt-only observation without any write', async () => {
  const result = await verifyLiveReceiver(fullV2Env, fullV2Fixture());
  assert.equal(result.source.sha, fullV2Source);
  assert.equal(result.receiver.readiness.appliedMigrationCount, 60);
  assert.equal(result.receiverWorkflow.conclusion, 'failure');
  assert.equal(result.backend.selector, 'AQUA_API_ARTIFACT');
  assert.equal(result.backend.value, 'FullV2');
  assert.equal(result.status, 'BLOCKED');
  assert.equal(result.deploymentAuthorized, false);
  assert.equal(result.frontendPromotionAuthorized, false);
  assert.deepEqual(result.providerWitnesses.missing, ['FULLV2_PREVIEW_COMPILED_INPUTS_UNVERIFIED']);
  assert.deepEqual(result.missing, ['VERCEL_CANDIDATE_PROVENANCE']);
  assert.equal(result.recovery.status, 'OWNER_ACCEPTED_NATIVE_RECOVERY_LIMITATION');
  assert.equal(result.recovery.rollbackVerified, false);
  assert.equal(result.runtimeAssurance.exactServingInstanceDllChecksum, 'NOT_VERIFIED');
  assert.equal(result.runtimeAssurance.cryptographicProofOfRunningBytes, false);
  assert.deepEqual(result.postDeploymentGates.map(gate => gate.code),
    ['FULLV2_AUTHENTICATED_ROLLOUT_AND_HELD_RUNTIME', 'FULLV2_INDEPENDENT_M60_RECEIPT_CONTINUITY']);
  assert.ok(!JSON.stringify(result).includes('token-canary'));
});

test('an authenticated prebuilt Preview receipt and scoped recovery acceptance complete pre-deployment admission', async () => {
  const observedAt = new Date(Date.now() - 60_000).toISOString();
  const createdAt = new Date().toISOString();
  const receipt = {
    contract: 'aqua.vercel-prebuilt-preview-receipt-v1', version: 1,
    deploymentId: 'dpl_AvmR1ugdtadDsDmwoV5CnwkPurNx',
    deploymentHost: 'aqua-lifestyle-gy2okof4j-aqua-lifestyle-club.vercel.app',
    project: 'prj_6qL1e43KhsWrRshY5GxdmGl3HGMz', teamId: 'team_Hc3BWfhTLfwLzwbgbtaasBUY',
    productionId: 'dpl_7Wu6TQsJNWQkG3HF11TKinwEff9G', target: 'preview', status: 'READY',
    sourceSha: fullV2Source, sourceTree: '5e6acdaa967595d6803e3abc9a2548266ebdd2c9',
    frontendSourceManifestSha256: 'dec9c2c219294cb46ed927575b3efecef2eb87ac074f329e3f1225fa399c5fa5',
    manifestSha256: '2ab73ef259b6ee6bbf3414b235afae3bab3aa641ccd56e0075a6014b2bc5e730',
    outputSha256: '5ede484ec4edb39cbda68e1cf7dc175bb9e385708ff2cd4180210e2fafa50eed',
    uploadSha256: '8d53f480279771831b2a226b4d1e8bf9ef41d5799a640efb2393370919eff2d7',
    compiledInputsSha256: '12c8f6889f1c92e1adb4d08a4256603d2ca24d972a4c57da328b3526dedf86f8',
    compiledAssets: [{ path: '/_next/static/chunks/2m5hsb_21t5-_.js',
      sha256: '5ff5d02c83f28d2670067e39042401674f127029eeee226d80214a2cf826f199', bytes: 21705 }],
    requestSha256: '1fad24a64878b2a1c16764e533bea2b312ce9645cfc0901946b686bb49847d0d',
    transportSha256: 'ee4735e0e0b5bc2d49165a3b11afb9ea5d04e0401ff559f5922a2d54c4a1d5b8',
    acknowledgedUploads: 1255, submittedFiles: 1674,
    configurationEvidence: 'sealed-prebuilt-compiled-literals-bound-to-authenticated-create', observedAt
  };
  const row = { id: 3, issue_url: `https://api.github.com/repos/${executor}/issues/96`,
    user: { ...creator }, created_at: createdAt, updated_at: createdAt, body: JSON.stringify(receipt) };
  const result = await verifyLiveReceiver(fullV2Env,
    fullV2Fixture({ mutate: (_, execution) => { execution['/issues/96/comments?per_page=100'] = [row]; } }));
  assert.equal(result.providerWitnesses.prebuiltPreview.deploymentId, receipt.deploymentId);
  assert.deepEqual(result.providerWitnesses.missing, []);
  assert.deepEqual(result.missing, []);
  assert.equal(result.status, 'PRE-DEPLOYMENT READY');
  assert.equal(result.deploymentAuthorized, false);
  assert.equal(result.frontendPromotionAuthorized, false);
  assert.equal(result.recovery.status, 'OWNER_ACCEPTED_NATIVE_RECOVERY_LIMITATION');
  assert.equal(result.recovery.rollbackVerified, false);
  assert.deepEqual(result.recovery.acceptedLimitations, {
    exactBuildRetention: 'NOT_VERIFIED', cachedArtifactEligibility: 'NOT_VERIFIED',
    rebuildReproducibility: 'UNKNOWN', recoveryTime: 'UNKNOWN'
  });
  assert.equal(result.runtimeAssurance.exactServingInstanceDllChecksum, 'NOT_VERIFIED');
  assert.equal(result.runtimeAssurance.cryptographicProofOfRunningBytes, false);
  assert.equal(result.postDeploymentGates.length, 2);
  assert.ok(result.postDeploymentGates.every(gate => gate.required && gate.authenticated &&
    gate.stage === 'after-fullv2-backend-deployment-before-frontend-promotion'));
  assert.deepEqual(result.requiredOwnerAuthorisation, { required: true,
    scope: ['production-deployment', 'fullv2-selector-and-provider-writes', 'recovery-rehearsal', 'frontend-promotion'] });
  assert.ok(!JSON.stringify(result).includes('token-canary'));
});

test('FullV2 refuses pre-M60 or unknown schema, edited M60 attestations, revoked approval, and rewritten failed history', async () => {
  for (const appliedMigrationCount of [57, 59, 61])
    await assert.rejects(verifyLiveReceiver(fullV2Env, fullV2Fixture({ runtime: { ...m60Runtime, appliedMigrationCount } })),
      /RECEIVER_READINESS_FAILED/);
  for (const [mutate, failure] of [
    [(_, e) => { e['/issues/comments/7378917417'].body += ' '; }, /FULLV2_M60_CUSTODIAN_ATTESTATION_REQUIRED/],
    [(a) => { a['/pulls/142/reviews?per_page=100'][0].state = 'DISMISSED'; }, /FULLV2_EXACT_SOURCE_APPROVAL_REQUIRED/],
    [(_, e) => { e['/actions/runs/47027739582'].conclusion = 'success'; }, /FULLV2_RECEIVER_HISTORY_DRIFT/]
  ])
    await assert.rejects(verifyLiveReceiver(fullV2Env, fullV2Fixture({ mutate })), failure);
  await assert.rejects(verifyLiveReceiver({ ...fullV2Env, SOURCE_CI_ATTEMPT: '2' }, fullV2Fixture()), /FULLV2_CI_ATTEMPT_MISMATCH/);
  await assert.rejects(verifyLiveReceiver({ ...fullV2Env, AQGREEN_QUALIFICATION_ONLY: 'false' }, () => assert.fail('network')),
    /LIVE_RECEIVER_VERIFICATION_CONTEXT_DENIED/);
});

test('the protected read-only mode authenticates the Render record twice and retains only readiness evidence', async () => {
  const f = fixture();
  const result = await verifyLiveReceiver(env, f.fetcher);
  assert.equal(result.contract, 'aqua.live-receiver-verification');
  assert.equal(result.renderDeployId, renderDeployId);
  assert.equal(result.deploymentEvidence, 'MATCHED_RENDER_GITHUB_APP_RECORD');
  assert.deepEqual(result.readiness, readiness);
  assert.equal(result.health.paymentAvailability, 'Held');
  assert.equal(f.calls.length, 7);
  assert.ok(!JSON.stringify(result).includes('token-canary'));
});

test('unprotected, ordinary-release, conflicting, wrong-source and rerun contexts cannot request evidence', async () => {
  for (const drift of [{ GITHUB_REF_PROTECTED: 'false' }, { GITHUB_REPOSITORY_ID: '1' },
    { GITHUB_WORKFLOW_REF: `${executor}/.github/workflows/other.yml@refs/heads/main` }, { GITHUB_RUN_ATTEMPT: '2' },
    { AQGREEN_RELEASE_MODE: 'aqgreen-m57-m60-receiver-v1' }, { AQGREEN_QUALIFICATION_ONLY: 'false' },
    { AQGREEN_PROSPECTIVE_MODE: 'capture-baseline' }, { SOURCE_SHA: 'f'.repeat(40) }, { SOURCE_CI_ATTEMPT: '2' }]) {
    await assert.rejects(verifyLiveReceiver({ ...env, ...drift }, () => assert.fail('unexpected network access')),
      /LIVE_RECEIVER_VERIFICATION_CONTEXT_DENIED/);
  }
  await assert.rejects(verifyLiveReceiver({ ...env, RENDER_API_KEY: 'forbidden' }, () => assert.fail('unexpected network access')),
    /LIVE_RECEIVER_VERIFICATION_CREDENTIAL_SCOPE_INVALID/);
});

test('a GitHub environment deployment record, wrong Render target, or newer deployment cannot prove the receiver', async () => {
  for (const options of [
    { deployment: { ...deploy, performed_via_github_app: { id: 15368, slug: 'github-actions' } } },
    { deployment: { ...deploy, environment: 'production-release' } },
    { renderStatus: { ...status, target_url: status.target_url.replace(renderDeployId, 'dep-other') } },
    { secondDeployment: { ...deploy, id: deploy.id + 1 } }
  ]) {
    const f = fixture(options);
    await assert.rejects(verifyLiveReceiver(env, f.fetcher), /LIVE_RECEIVER_RENDER_EVIDENCE_MISMATCH/);
  }
});

test('missing authenticated readiness and mismatched digest, M57, receipt mode, writable store, or payment hold fail closed', async () => {
  for (const changed of [{ receiverAssemblySha256: 'b'.repeat(64) }, { appliedMigrationCount: 58 },
    { restrictedOperations: 'Normal' }, { receiptStore: 'ReadVerified' }]) {
    await assert.rejects(verifyLiveReceiver(env, fixture({ runtime: { ...readiness, ...changed } }).fetcher), /RECEIVER_READINESS_FAILED/);
  }
  await assert.rejects(verifyLiveReceiver(env, fixture({ readinessStatus: 401 }).fetcher), /RECEIVER_READINESS_FAILED/);
  await assert.rejects(verifyLiveReceiver(env, fixture({ paymentAvailability: 'Available' }).fetcher), /LIVE_RECEIVER_HEALTH_FAILED/);
});

test('verification uses the baseline job and isolates all ordinary release jobs and credential-bearing baseline steps', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  assert.deepEqual([...workflow.matchAll(/^  ([a-z-]+):\n    name:/gm)].map(match => match[1]),
    ['candidate', 'baseline', 'receiver-build', 'admission', 'production']);
  for (const job of ['candidate', 'receiver-build', 'admission', 'production']) {
    const body = workflow.split(`\n  ${job}:\n`)[1].split(/\n  [a-z-]+:\n/)[0];
    assert.ok(body.split('    steps:')[0].includes(`inputs.release_mode != '${mode}'`));
  }
  const baseline = workflow.split('\n  baseline:\n')[1].split('\n  receiver-build:\n')[0];
  assert.match(baseline, /environment: production-release[\s\S]+id-token: write/);
  assert.match(baseline, /needs\.candidate\.result == 'success' && needs\.candidate\.outputs\.prospective_mode == 'capture-baseline'/);
  const step = baseline.split('name: Verify the already-live receipt-only receiver')[1].split('      - name:')[0];
  assert.match(step, /tools\/deployment\/verify-live-receiver\.mjs/);
  assert.doesNotMatch(step, /RENDER_API_KEY|VERCEL_TOKEN|receipt\.json/);
  const old = baseline.split('name: Capture authenticated provider baseline without mutation')[1].split('      - name:')[0];
  assert.ok(old.includes(`if: inputs.release_mode != '${mode}'`));
});

test('the baseline condition accepts only explicit protected verification or the existing successful baseline candidate', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const baseline = workflow.split('\n  baseline:\n')[1].split('\n  receiver-build:\n')[0];
  const expression = baseline.match(/^    if: >-\n([\s\S]+?)\n    runs-on:/m)?.[1];
  assert.ok(expression, 'evaluate the actual folded baseline job expression');
  const eligible = ({ release_mode = mode, qualification_only = true, prospective_mode = 'none',
    protectedRef = true, attempt = '1', candidate = 'skipped', candidateMode = 'none', cancelled = false } = {}) =>
    runInNewContext(expression.trim(), { inputs: { release_mode, qualification_only, prospective_mode },
      needs: { candidate: { result: candidate, outputs: { prospective_mode: candidateMode } } },
      github: { run_attempt: attempt, ref: 'refs/heads/main', ref_protected: protectedRef, repository: executor },
      cancelled: () => cancelled }, { timeout: 100 });
  assert.equal(eligible(), true);
  for (const conflict of [{ qualification_only: false }, { prospective_mode: 'capture-baseline' },
    { protectedRef: false }, { attempt: '2' }, { candidate: 'success', candidateMode: 'capture-baseline' }, { cancelled: true }]) {
    assert.equal(eligible(conflict), false);
  }
  assert.equal(eligible({ release_mode: 'full', candidate: 'success', candidateMode: 'capture-baseline' }), true);
  assert.equal(eligible({ release_mode: 'full', candidate: 'success', candidateMode: 'none' }), false);
});
