import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { fullV2Mode, verifyFullV2Admission } from '../fullv2-release.mjs';
import { fullV2Backend, fullV2Source, m60ReceiverDeployId } from '../m60-fullv2-preflight.mjs';
import { m60Handoff } from '../m60-fullv2-handoff.mjs';

// Stand in for the CLI while its top-level await is still pending. Importing
// the CLI back from the preflight would stall this exact admission call.
registerHooks({ resolve(specifier, context, nextResolve) {
  if (context.parentURL?.endsWith('/m60-fullv2-preflight.mjs') && specifier === './release-control.mjs') {
    return { url: import.meta.url, shortCircuit: true };
  }
  return nextResolve(specifier, context);
} });
const q = { fullV2Deployment: fullV2Mode, sha: fullV2Source, qualificationOnly: true, releaseRunId: '123',
  releaseRunAttempt: 1, executorSha: 'a'.repeat(40), ciRunId: '47223512921', ciRunAttempt: 2,
  renderServiceId: m60Handoff.serviceId, vercelProjectId: m60Handoff.projectId, vercelTeamId: m60Handoff.teamId };
const actor = { login: 'Xolani-M', id: 86495928 };
const api = { executor: async route => {
  assert.equal(route, '/actions/runs/123');
  return { id: 123, head_sha: q.executorSha, run_attempt: 1, status: 'in_progress', actor, triggering_actor: actor };
} };
const qualifierReached = Error('QUALIFIER_REACHED');
await assert.rejects(verifyFullV2Admission(api, q, {
  sourceSha: q.sha, artifact: 'FullV2', assemblySha256: fullV2Backend.webHostAssemblySha256
}, { fullV2History: { renderDeployId: m60ReceiverDeployId, originalConclusion: 'failure' }, resume: null, resumeChain: [] },
(client, runId) => {
  assert.equal(client, api);
  assert.equal(runId, q.ciRunId);
  throw qualifierReached;
}), error => error === qualifierReached);
