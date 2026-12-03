import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { receiverSourceSha, receiverAssemblySha256 } from './receiver-release.mjs';
import { liveReceiverVerificationMode as mode, verifyLiveReceiver } from './verify-live-receiver.mjs';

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
