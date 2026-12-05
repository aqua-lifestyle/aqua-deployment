import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const fullV2Source = '103d9602fd92894ce805a879a3b8c4ed8f7be33a';
const approvedHead = '192cfce58ad14dc3bfeb24e66a56f3c14886bae1';
const sourceTree = '5e6acdaa967595d6803e3abc9a2548266ebdd2c9';
export const m60ReceiverDeployId = 'dep-dc8e6vk9v7es738tjs4g';
export const fullV2Backend = Object.freeze({
  source: fullV2Source, selector: 'AQUA_API_ARTIFACT', value: 'FullV2',
  localImageId: 'sha256:adee543944c884795a96b586711b59abd4638a459825ec98eadbfd60e88fcfa4',
  webHostAssemblySha256: '3aca003471e5c746b4f31cb9e2b724c6eaf455d9df83c07b0ed09be16e08fffc'
});
const frontendSource = Object.freeze({
  source: fullV2Source, tree: '28aff6741978206bdadf9b0ec18d9c6e236eabc1',
  manifestSha256: 'dec9c2c219294cb46ed927575b3efecef2eb87ac074f329e3f1225fa399c5fa5',
  publicBuildInputsSha256: '12c8f6889f1c92e1adb4d08a4256603d2ca24d972a4c57da328b3526dedf86f8'
});
const attestationId = 7378917417;
const attestationTimestamp = '2026-12-03T12:50:28Z';
const attestationBodySha256 = 'af7d3b43dadc8c79a3b323d4153250841ebb8e9487d17c3682a67eea45771531';
const custodian = x => x?.login === 'aqualifestyleclub' && x.id === 307076734;
const check = (ok, code) => { if (!ok) throw Error(code); };

export function m60FullV2RuntimeAssurance() {
  const path = 'governance/m60-fullv2-runtime-assurance-authority-20261205.json';
  const sha256 = '6f2bf75f9cb125e42e63a1021177c3c3ab2d3fb241ca5dec85fb236c9da7e110';
  const bytes = readFileSync(new URL(`../../${path}`, import.meta.url));
  check(createHash('sha256').update(bytes).digest('hex') === sha256, 'FULLV2_RUNTIME_ASSURANCE_AUTHORITY_MISMATCH');
  const { scope, assurance } = JSON.parse(bytes);
  check(scope.applicationSha === fullV2Source && scope.sourceTree === sourceTree && scope.m60ReceiverDeployId === m60ReceiverDeployId &&
    scope.buildWebHostAssemblySha256 === fullV2Backend.webHostAssemblySha256, 'FULLV2_RUNTIME_ASSURANCE_AUTHORITY_MISMATCH');
  return Object.freeze({ authority: Object.freeze({ path, sha256 }), scope: Object.freeze(scope), ...assurance });
}

// Authentication of completed facts, not a new source of deployment authority.
// All routes are invoked through the caller's GET-only clients. The M60 proof
// does not turn the failed receiver workflow into a successful release receipt.
// The entry point supplies the real CI qualifier so this check never awaits
// importing release-control while its CLI is still evaluating.
export async function verifyFullV2Inputs(api, runId, qualify) {
  const [ci, commit, pr, reviews, m60, prior] = await Promise.all([
    qualify(api, runId), api.gh(`/git/commits/${fullV2Source}`), api.gh('/pulls/142'),
    api.gh('/pulls/142/reviews?per_page=100'), api.executor(`/issues/comments/${attestationId}`),
    api.executor('/actions/runs/47027739582')
  ]);
  check(ci.sha === fullV2Source && commit?.sha === fullV2Source && commit.tree?.sha === sourceTree &&
    commit.parents?.length === 2 && commit.parents[0]?.sha === 'a52af868e11e46e32fda4df5936e9f76682a1625' &&
    commit.parents[1]?.sha === approvedHead && pr?.merged === true && pr.merge_commit_sha === fullV2Source &&
    pr.head?.sha === approvedHead && pr.base?.ref === 'main' && pr.base.repo?.full_name === ci.repository &&
    Array.isArray(reviews) && reviews.length < 100 && reviews.filter(r => custodian(r.user)).at(-1)?.id === 6180154027 &&
    reviews.some(r => r.id === 6180154027 && custodian(r.user) && r.state === 'APPROVED' && r.commit_id === approvedHead),
  'FULLV2_EXACT_SOURCE_APPROVAL_REQUIRED');
  check(m60?.id === attestationId && custodian(m60.user) && m60.created_at === attestationTimestamp &&
    m60.updated_at === attestationTimestamp && m60.issue_url === 'https://api.github.com/repos/aqua-lifestyle/aqua-deployment/issues/95' &&
    typeof m60.body === 'string' && createHash('sha256').update(m60.body).digest('hex') === attestationBodySha256,
  'FULLV2_M60_CUSTODIAN_ATTESTATION_REQUIRED');
  check(prior?.id === 47027739582 && prior.run_attempt === 1 && prior.status === 'completed' &&
    prior.conclusion === 'failure' && prior.event === 'workflow_dispatch' && prior.head_branch === 'main' &&
    prior.path === '.github/workflows/deploy.yml' && prior.head_sha === '4908733c6aa6249aab9b0eedd5771fcb2255f4d8' &&
    prior.repository?.full_name === 'aqua-lifestyle/aqua-deployment' &&
    prior.head_repository?.full_name === prior.repository.full_name, 'FULLV2_RECEIVER_HISTORY_DRIFT');
  return { source: ci, sourceTree, m60AttestationId: attestationId, m60AttestationSha256: attestationBodySha256,
    m60CatalogSha256: 'ab55e2b96d575ad3b7526f46b25d4d6d3957a053abf2d14a360169e36a28bb68',
    receiverWorkflow: { runId: prior.id, attempt: 1, conclusion: 'failure' }, backend: fullV2Backend, frontendSource };
}

export function fullV2PreflightRecord(inputs, receiver, providerWitnesses) {
  check(receiver?.renderDeployId === m60ReceiverDeployId && receiver.readiness?.appliedMigrationCount === 60,
    'FULLV2_LIVE_M60_RECEIVER_REQUIRED');
  const missing = ['RENDER_EXACT_ROLLBACK_BUILD_AND_CONFIGURATION', 'VERCEL_CANDIDATE_PROVENANCE'];
  if (providerWitnesses?.prebuiltPreview) missing.splice(missing.indexOf('VERCEL_CANDIDATE_PROVENANCE'), 1);
  const recovery = providerWitnesses?.rollbackReadbackId
    ? { status: 'RETAINED_PAIR_READBACK_PRESENT', rollbackReadbackId: providerWitnesses.rollbackReadbackId }
    : providerWitnesses?.recoveryAcceptance;
  if (recovery) missing.splice(missing.indexOf('RENDER_EXACT_ROLLBACK_BUILD_AND_CONFIGURATION'), 1);
  return {
    contract: 'aqua.m60-fullv2-preflight', version: 1, ...inputs, receiver,
    status: missing.length === 0 && (providerWitnesses?.missing ?? []).length === 0 ? 'PRE-DEPLOYMENT READY' : 'BLOCKED',
    providerWrites: false, deploymentAuthorized: false, frontendPromotionAuthorized: false, missing,
    runtimeAssurance: m60FullV2RuntimeAssurance(),
    postDeploymentGates: ['FULLV2_AUTHENTICATED_ROLLOUT_AND_HELD_RUNTIME', 'FULLV2_INDEPENDENT_M60_RECEIPT_CONTINUITY'].map(code => ({
      code, required: true, authenticated: true, stage: 'after-fullv2-backend-deployment-before-frontend-promotion'
    })),
    ...(recovery ? { recovery } : {}),
    requiredOwnerAuthorisation: {
      required: true,
      scope: ['production-deployment', 'fullv2-selector-and-provider-writes', 'recovery-rehearsal', 'frontend-promotion']
    }
  };
}
