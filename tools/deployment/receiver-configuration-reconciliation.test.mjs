import assert from 'node:assert/strict';
import { test } from 'node:test';
import { objectDigest } from './github-evidence.mjs';
import { clients } from './release-control.mjs';
import { receiverReleaseMode, receiverSourceSha, receiverSettings } from './receiver-release.mjs';
import { readReceiverConfigurationBindings, reconcileReceiverConfiguration, receiverConfigApprovalText,
  receiverConfigurationObservation as observation, verifyReconciledReceiverState } from './receiver-configuration-reconciliation.mjs';

const candidate = { receiverDeployment: receiverReleaseMode, qualificationOnly: false, sha: receiverSourceSha,
  executorSha: 'a'.repeat(40), renderServiceId: observation.service, releaseRunAttempt: 1 };
const run = { id: Number(observation.runId), run_number: 94, run_attempt: 1, head_sha: observation.producer,
  created_at: '2026-12-01T11:46:03Z', status: 'completed', conclusion: 'failure' };
const job = { id: 142617078798, run_id: run.id, run_attempt: 1, name: 'Unattended recovery release',
  status: 'completed', conclusion: 'failure', steps: [{ conclusion: 'failure',
    name: 'Revalidate policy, provenance, providers and recovery before automatic deployment' }] };
const pr = { number: 901, head: { sha: 'b'.repeat(40) }, merged: true, merge_commit_sha: candidate.executorSha,
  user: { id: 86495928 }, merged_at: '2026-12-02T15:10:00Z' };
const review = { id: 42, commit_id: pr.head.sha, state: 'APPROVED', body: receiverConfigApprovalText,
  submitted_at: '2026-12-02T15:00:00Z', user: { login: 'aqualifestyleclub', id: 307076734 } };

test('an unrelated run, later attempt, or changed target cannot invoke this reconciliation', async () => {
  const api = { executor: () => assert.fail('cannot read evidence for another scope') };
  for (const input of [[candidate, { ...run, id: run.id + 1 }, 1, job], [candidate, run, 2, job],
    [{ ...candidate, renderServiceId: 'srv-unrelated' }, run, 1, job], [candidate, run, 1, { ...job, id: 41 }]]) {
    await assert.rejects(reconcileReceiverConfiguration(api, ...input, pr), /RECEIVER_CONFIG_HISTORY_SCOPE_MISMATCH/);
  }
});

test('missing, substituted, stale-head, and dismissed custodian review cannot acknowledge the incident', async () => {
  for (const reviews of [[], [{ ...review, commit_id: 'c'.repeat(40) }], [{ ...review, body: 'LGTM' }],
    [{ ...review, user: { login: 'other', id: 1 } }], [review, { ...review, id: 43, state: 'DISMISSED' }]]) {
    const api = { executor: async path => {
      assert.equal(path, `/pulls/${pr.number}/reviews?per_page=100`);
      return reviews;
    } };
    await assert.rejects(reconcileReceiverConfiguration(api, candidate, run, 1, job, pr), /RECEIVER_CONFIG_CUSTODIAN_APPROVAL_REQUIRED/);
  }
});

test('an exact custodian review still cannot substitute the original audit archive', async () => {
  const repoId = 1423239668;
  const api = { executor: async path => {
    if (path.includes('/reviews?')) return [review];
    if (!path) return { id: repoId };
    assert.equal(path, `/actions/artifacts/${observation.auditId}`);
    return { id: Number(observation.auditId), digest: 'sha256:' + '0'.repeat(64), expired: false, size_in_bytes: 1,
      name: `production-release-audit-${run.id}-1`, workflow_run: { id: run.id, head_sha: run.head_sha,
        head_branch: 'main', repository_id: repoId, head_repository_id: repoId } };
  } };
  await assert.rejects(reconcileReceiverConfiguration(api, candidate, run, 1, job, pr), /RECEIVER_CONFIG_AUDIT_MISMATCH/);
});

const binding = observation.databaseBindings;
const url = `postgresql://${binding.replacement}:disposable@${binding.host}/${binding.database}`;
const routes = new Map([
  [`/postgres/${observation.database}/connection-info`, { internalConnectionString: url }],
  [`/postgres/${observation.database}/credentials`, [{ username: binding.original, default: false }, { username: binding.replacement, default: true }]],
  [`/blueprints/${observation.blueprint}`, { id: observation.blueprint, status: 'paused', autoSync: false,
    resources: [{ id: observation.service }, { id: observation.database }] }],
  [`/services/${observation.service}/env-vars/DATABASE_URL`, { key: 'DATABASE_URL', value: url }],
  [`/services/${observation.service}/env-vars/ConnectionStrings__Default`, null]
]);

test('private binding preflight is fixed-path GET only and surfaces only success, never a connection string', async () => {
  const reads = [];
  const api = clients({ RENDER_API_KEY: 'fake', AQGREEN_RECEIVER_MODE: receiverReleaseMode }, async (uri, opts) => {
    assert.equal(opts.method, 'GET');
    assert.equal(opts.body, undefined);
    const path = new URL(uri).pathname.slice(3);
    assert.ok(routes.has(path));
    reads.push(path);
    return routes.get(path) === null ? Response.json({}, { status: 404 }) : Response.json(routes.get(path));
  });
  assert.equal(await api.receiverConfigurationBindings(), true);
  assert.equal(reads.length, routes.size);
  assert.throws(() => clients({ RENDER_API_KEY: 'fake' }).receiverConfigurationBindings(), /RENDER_ENV_WRITE_FORBIDDEN/);
});

test('binding drift, missing original login, active sync, and conflicting overrides fail closed', async () => {
  for (const [route, drift] of [
    [`/services/${observation.service}/env-vars/DATABASE_URL`, { key: 'DATABASE_URL', value: url + '_other' }],
    [`/postgres/${observation.database}/credentials`, [{ username: binding.replacement, default: true }]],
    [`/blueprints/${observation.blueprint}`, { ...routes.get(`/blueprints/${observation.blueprint}`), autoSync: true }],
    [`/services/${observation.service}/env-vars/ConnectionStrings__Default`, { key: 'ConnectionStrings__Default', value: '' }]
  ]) {
    await assert.rejects(readReceiverConfigurationBindings(async path => path === route ? drift : routes.get(path)),
      /RECEIVER_CONFIG_DATABASE_BINDINGS_DRIFT/);
  }
});

test('draft reconciliation, changed deployment, missing key and changed setting cannot reach a provider write', async () => {
  const fact = { ...observation, custodianReviewId: 42, reconciliationSha256: objectDigest(observation) };
  const history = [
    ['dep-dc3skenf3r2c739j7f00', 'live', '3de9821abed8bc57d8f86401f123f911641b734a', '2026-11-26T05:57:15.012816Z'],
    ['dep-dc3jebdg1s2s73bougq0', 'deactivated', '6c8404af96931417369f6656d6dd415ad00ddd77', '2026-11-25T19:29:49.183884Z'],
    ['dep-dc3hvn95efls73buc19g', 'deactivated', 'b1d7ddbef0a550c8dff30aeb3fb557d322fbc8c0', '2026-11-25T17:50:21.228067Z']
  ].map(([id, status, revision, createdAt]) => ({ id, status, commit: { id: revision }, createdAt }));
  const makeApi = missing => ({ renderReceiverOutcome: async (path, body) => {
    assert.equal(body, undefined);
    const key = path.split('/').at(-1);
    return missing === key ? { httpStatus: 404 } : { httpStatus: 200, body: { key, value: receiverSettings[key] } };
  }, receiverConfigurationBindings: () => assert.fail('no binding validation before non-secret state matches'),
  render: () => assert.fail('no provider writes allowed') });
  await assert.rejects(verifyReconciledReceiverState(makeApi(), candidate, { ...fact, historicalWriteOutcomes: 'NONE' }, async () => history),
    /RECEIVER_CONFIG_RECONCILIATION_REQUIRED/);
  await assert.rejects(verifyReconciledReceiverState(makeApi(), candidate, fact, async () => [...history, { ...history[0], id: 'dep-other', status: 'queued' }]),
    /RECEIVER_CONFIG_DEPLOYMENT_HISTORY_DRIFT/);
  await assert.rejects(verifyReconciledReceiverState(makeApi('AQUA_API_ARTIFACT'), candidate, fact, async () => history),
    /RECEIVER_CONFIG_SETTING_UNVERIFIED/);
  await assert.rejects(verifyReconciledReceiverState(makeApi(), candidate, fact, async () => history), /RECEIVER_CONFIG_SETTING_DRIFT/);
});
