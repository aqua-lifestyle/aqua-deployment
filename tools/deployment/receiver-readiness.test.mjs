import assert from 'node:assert/strict';
import { test } from 'node:test';
import { protectedReceiverReadiness } from './runtime-readiness.mjs';

const revision = 'a52af868e11e46e32fda4df5936e9f76682a1625';
const assembly = 'a'.repeat(64);
const env = { GITHUB_REPOSITORY: 'aqua-lifestyle/aqua-deployment', GITHUB_REF: 'refs/heads/main',
  GITHUB_EVENT_NAME: 'workflow_dispatch', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'short-lived-request-token',
  ACTIONS_ID_TOKEN_REQUEST_URL: 'https://token.actions.githubusercontent.com/id?x=y' };
const response = body => ({ ok: true, status: 200, json: async () => body });

test('receiver readiness reuses the production OIDC audience and binds revision plus published assembly digest', async () => {
  const calls = [];
  const result = await protectedReceiverReadiness(env, revision, assembly, async (url, options) => {
    calls.push([url, options]);
    if (calls.length === 1) return response({ value: 'runtime-oidc-token' });
    return response({ contract: 'aqua.yoco-receipt-readiness', version: 1, status: 'Ready', buildId: revision,
      mode: 'M57-M60', receiverAssemblySha256: assembly, appliedMigrationCount: 57,
      receiptStore: 'ReadVerifiedAndWritable', restrictedOperations: 'ReceiptOnly' });
  });
  assert.equal(calls.length, 2);
  const oidc = new URL(calls[0][0]);
  assert.equal(oidc.searchParams.get('audience'), 'https://aqualifestyle-api.onrender.com/api/deployment-readiness');
  const runtime = new URL(calls[1][0]);
  assert.equal(runtime.searchParams.get('expectedRevision'), revision);
  assert.equal(runtime.searchParams.get('expectedReceiverSha256'), assembly);
  assert.equal(calls[1][1].headers.Authorization, 'Bearer runtime-oidc-token');
  assert.equal(calls[0][1].redirect, 'error');
  assert.equal(calls[1][1].redirect, 'error');
  assert.equal(result.body.receiverAssemblySha256, assembly);
});

test('receiver readiness fails closed when the GitHub OIDC context or protected API is unavailable', async () => {
  await assert.rejects(protectedReceiverReadiness({ ...env, GITHUB_REF: 'refs/heads/feature/test' }, revision, assembly,
    async () => { throw new Error('must not request token'); }), /PROTECTED_RUNTIME_READINESS_FAILED/);
  const unavailable = await protectedReceiverReadiness(env, revision, assembly, async (url, options) => {
    if (options.headers.Authorization.includes('short-lived')) return response({ value: 'token' });
    return { ok: false, status: 503, json: async () => ({ status: 'Unavailable' }) };
  });
  assert.equal(unavailable.status, 503);
});
