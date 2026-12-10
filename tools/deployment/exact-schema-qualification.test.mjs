import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createGitHubAdmission, objectDigest, sha256, validateGitHubAdmission } from './github-evidence.mjs';
import { deploy, freezeCandidate, standingPolicy, targets, validateDispatchInputs, validateExecutorApproval } from './release-control.mjs';
import { exactSchemaCiRun, exactSchemaHistoryRunIds, exactSchemaMigrations, exactSchemaMode, exactSchemaSha, isExactSchemaIncident,
  reconcileExactSchemaHistory, reconcileExactSchemaIncident, validateExactSchemaPriorEffects, validateExactSchemaReadback,
  reconcileReceiverPriorHistory, verifyExactSchemaSqlArtifacts, m66SchemaMode, verifyM66ReleaseArtifacts,
  readExactSchemaReadback, m66ReleaseMode, m66IncumbentSha, requireM66ReleaseHandoff } from './exact-schema-qualification.mjs';
import { deployBackendSuccessorRelease } from './backend-successor-release.mjs';
import { normalRuntimeSettings } from './runtime-readiness.mjs';
import { validateFailedSuccessorRenderRecord, validateHistoricalContext, validateInterruptedSuccessorRecord } from './historical-release-reconciliation.mjs';
import { receiverReleaseMode, receiverSourceSha } from './receiver-release.mjs';
import { runnerEnv } from './fixtures/provider.mjs';

// Source migration IDs, not a readback of a production history table.
const history = `20260622121451_InitialCreate
20260623170012_AddDomainEntities
20260629103445_MakeCustomerMembershipOptional
20260629115406_AddMembershipTypeToMembership
20260629121648_AddMembershipBenefitsTable
20260703101207_AddEnquiryFollowUpEntity
20260706141020_AddCustomerEmailUniqueIndex
20260708164157_AddOrderIntentEntity
20260711120000_AddAreaLeadersAndReferralSystem
20260711123000_AddFacilitatorTenantCustomerUniqueIndex
20260712005312_AddUserRoleToUser
20260712081004_AddCustomerUserLink
20260712102603_MakeUserIdNonNullable
20260715122455_AddCustomerAuditing
20260715143347_AddAreaLeaderApprovalState
20260715145606_AddFacilitatorApprovalState
20260715170051_AddTenantAreaLeaderAssignment
20260716151651_BackfillAdministratorManagementPermissions
20260722161500_EnableCustomerSelfRegistrationByDefault
20260723040005_PersistOnyxProgrammeParticipation
20260723043529_AddEntryMonthlyObligations
20260723044926_AddEntryCommissionLedger
20260723053219_AddOnyxLoanAgreements
20260723062814_AddOnyxCommissionLedger
20260723120617_AddOnyxTravelBenefitEntitlements
20260723182226_PersistMemberSavingsAccounts
20260726105300_AddCustomerHomeAddressToUsers
20260726105349_AddProgrammeRecruitmentInvitations
20260726145201_AddDirectOnyxCheckoutIntents
20260726162000_AddAQGreenSingleJoiningPayment
20260728110000_AddYocoWebhookReceipts
20260728140000_AddTransactionalEmailOutbox
20260729190000_HardenTransactionalEmailDelivery
20260729234500_RestrictMemberOrderAndEnquiryAccess
20260731131320_PersistDataProtectionKeys
20260731144506_RecoverTerminalEmailAlerts
20260801092352_AddAQGreenSchedulesAndOnyxGraduation
20260804040549_AddInternalAccountInvitations
20260806214214_AddProgrammeParticipationApprovalDecisions
20260809042322_EnforceSingleProgrammeParticipationDecision
20260809043240_AddAQGreenFuneralCoverEntitlements
20260809052330_EnableAQGreenFlexibleJoiningPayments
20260809054416_AddAQGreenMonthlyObligationDuePolicies
20260809081746_AddAreaActivationStateHistory
20260809114317_AddAQGreenMonthlyObligationCheckouts
20260809201814_AddCommissionTermsVersions
20260811150251_SeparateAreaFromTenantBoundary
20260821120000_WidenCommissionRulesVersions
20260825095740_AddAQGreenPlacementV2Foundation
20260826011850_AddAQGreenRecruitmentAttributionFoundation
20260828205640_AddAQGreenV2GraduationEvidence
20260830204240_AddAQGreenWeeklySalesEligibility
20260831230903_AddAQGreenV2CommissionConsumption
20261005194901_AddIsolatedAQGreenPilotEvidence
20261021051549_AddAQGreenSalesEvidenceInvalidation
20261115113914_AddAQGreenIndependentRootRequests
20261125202325_UseLiveEntryParticipationUniqueIndex`.split('\n');
const source = { repository: targets.repository, sha: exactSchemaSha, ciRunId: exactSchemaCiRun, ciRunAttempt: 1 };
const q = freezeCandidate(source, runnerEnv(), standingPolicy, true, exactSchemaMode);
const receiverCandidate = freezeCandidate({ repository: targets.repository, sha: receiverSourceSha,
  ciRunId: '46193211676', ciRunAttempt: 1 }, runnerEnv(), standingPolicy, false, receiverReleaseMode);
const syntheticHistoryProof = { runId: '45373150714', recordId: 'AQG-REC-45373150714-1', purpose: exactSchemaMode,
  auditDigest: '3d1824828fc8ee4ab2f9bb487affa59a72a8bf2a7001e52d8b2613ee7eb68103', currentProviderState: 'UNVERIFIED' };
const at = minute => `2026-11-29T10:${String(minute).padStart(2, '0')}:00Z`;
const now = () => Date.parse(at(30));
const h = char => char.repeat(64);
const artifactReadback = (_, __, path) => ({ blobSha: exactSchemaMigrations.find(pin => pin.artifactPath === path).artifactBlobSha,
  bytes: readFileSync(path) });
// External app Git and protected runner context are fixture boundaries; SQL
// bytes here are the real committed artifacts, not generated test substitutes.
const definitionDigest = (_, sha, path) => {
  assert.equal(sha, exactSchemaSha);
  return exactSchemaMigrations.find(pin => pin.definitionPath === path).definitionSha256;
};
const verifySql = (readArtifact = artifactReadback, readDefinitionDigest = definitionDigest) =>
  verifyExactSchemaSqlArtifacts(q, 'synthetic-source-git', { readArtifact, readDefinitionDigest });

function priorHistoryFixture() {
  const stage = validateInterruptedSuccessorRecord(), failed = validateFailedSuccessorRenderRecord();
  const executions = [stage.originalRun, failed.run].map(pin => {
    const id = Number(pin.id), repo = { full_name: q.executorRepository };
    return { attempt: 1, run: { id, run_number: pin.number, run_attempt: 1, head_sha: pin.executorSha,
      status: 'completed', conclusion: 'failure', created_at: pin.createdAt, actor: pin.actor,
      repository: repo, head_repository: repo, head_branch: 'main', event: 'workflow_dispatch',
      path: '.github/workflows/deploy.yml', name: 'Qualified production executor' },
    production: { id: Number(pin.productionJobId), run_id: id, run_attempt: 1, status: 'completed', conclusion: 'failure',
      name: 'Unattended recovery release', steps: [{ conclusion: 'failure',
        name: 'Revalidate policy, provenance, providers and recovery before automatic deployment' }] } };
  });
  const fact = (pin, audit) => ({ runId: pin.id, runAttempt: 1, executorSha: pin.executorSha, artifactId: audit.artifactId,
    archiveSha256: audit.archiveSha256, rowsSha256: audit.rowsSha256, originalConclusion: 'failure', terminalFailureCode: pin.terminalCode,
    successfulFullReleasePredecessor: false, automaticResumeAuthorized: false, replayAuthority: false, deploymentAuthority: false,
    migrationAuthority: false, financialAuthority: false, configurationTriggeredRestartAbsenceEstablished: false });
  const stagedFact = { ...fact(stage.originalRun, stage.originalAudit), outcome: 'ACKNOWLEDGED_PARTIAL_RENDER_CONFIGURATION_WRITE',
    payload: 'MATCH', pin: 'UNVERIFIED', renderHistorySha256: stage.diagnostic.renderHistorySha256 };
  const failureFact = { ...fact(failed.run, failed.audit), outcome: 'ACKNOWLEDGED_RENDER_UPDATE_FAILED_AFTER_SUCCESSOR_STAGING',
    renderStatus: 'update_failed', renderDeployId: failed.renderObservation.targetDeployId, sourceSha: failed.source.sha,
    priorHistorySha256: stagedFact.renderHistorySha256, expectedHistorySha256: failed.renderObservation.expectedFullHistoryAfterTargetSha256,
    currentStagedConfiguration: 'UNVERIFIED', providerIssuedFailureReason: 'UNKNOWN', noMigratorRequestByThisRun: true,
    noVercelRequestByThisRun: true };
  const plan = { historicalReconciliations: [failureFact, stagedFact] };
  return { executions, plan };
}
const historyProof = () => {
  const { executions, plan } = priorHistoryFixture();
  return { ...syntheticHistoryProof, priorEffects: validateExactSchemaPriorEffects(plan, executions) };
};

function syntheticReadback() {
  const migrations = structuredClone(exactSchemaMigrations);
  const before = { databaseIdentitySha256: '1be505af7b4ba8efd991448f8ab301c771deb4c962c5eb02c459b14bd6f0c6fe',
    apiMappingEvidenceSha256: h('a'), observedAt: at(10), observerId: 1, history: [...history],
    schemaSha256: '27c55cd3dfbb93319aeeb17b463912fc7c366367a056aee7d0fc7aa629ad3664', catalogEvidenceSha256: h('b') };
  const after = { ...before, observedAt: at(25), observerId: 2, catalogEvidenceSha256: h('c'),
    history: [...history, ...migrations.map(x => x.id)], schemaSha256: '72d2390fbbaf8a89c1d7d674a8559775955429e14307241e7ef65e4c103ef105' };
  const compatibility = { beforeSha256: objectDigest(before), reviewedAt: at(12), evidenceSha256: h('d'), constraintsAndDataCompatible: true,
    receiveOnlyFenceVerified: true, concurrentWritersExcluded: true, d10AndCleanStartBindingsVerified: true };
  const recovery = { mode: 'hold-preserving-forward-recovery', rehearsedAt: at(5), sourceSha: q.sha,
    migrationPlanSha256: objectDigest(migrations), startingHistorySha256: objectDigest(before.history), startingSchemaSha256: before.schemaSha256,
    targetHistorySha256: objectDigest(after.history), targetSchemaSha256: after.schemaSha256, restoreProvenanceSha256: h('e'), evidenceSha256: h('f'),
    isolatedRestore: true, heldRecoveryVerified: true, auditAndPaymentEvidencePreserved: true };
  const authorization = { authorizedAt: at(15), expiresAt: at(50), ownerId: 307076734, scope: 'one-database-reviewed-sql-only',
    beforeSha256: objectDigest(before), compatibilitySha256: objectDigest(compatibility), recoverySha256: objectDigest(recovery),
    migrationPlanSha256: objectDigest(migrations), operatorId: 1, reviewerId: 2 };
  const operation = { authorizationSha256: objectDigest(authorization), operatorId: 1, databaseIdentitySha256: before.databaseIdentitySha256,
    migrations: structuredClone(migrations), outcome: 'completed', startedAt: at(17), completedAt: at(23), evidenceSha256: h('1'),
    databaseCount: 1, mode: 'reviewed-sql-only', seeded: false, enumeratedTenants: false };
  after.operationSha256 = objectDigest(operation);
  return { contract: 'aqua.exact-schema-first-readback-v1', sourceSha: q.sha, renderServiceId: q.renderServiceId,
    vercelProjectId: q.vercelProjectId, vercelTeamId: q.vercelTeamId, migrations, before, after, compatibility, recovery, authorization, operation };
}

test('M66 binds the exact release, SQL bytes, ordered ledger, cutover and recovery in qualification only', async () => {
  const input = { sha: '5d8db847150742423faafab9d30a944334ce4429', ci_run_id: '48599414634',
    ci_run_attempt: '1', qualification_only: true, release_mode: m66SchemaMode };
  assert.equal(validateDispatchInputs(input).releaseMode, m66SchemaMode);
  for (const change of [{ qualification_only: false }, { sha: 'bbd06934a6b7c6ecf164eb2e39944d3bb70c0600' },
    { ci_run_attempt: '2' }, { ci_run_id: '48572182437' }, { prospective_mode: 'capture-baseline' }])
    assert.throws(() => validateDispatchInputs({ ...input, ...change }), /EXACT_SCHEMA_QUALIFICATION_SCOPE_REQUIRED/);
  const candidate = freezeCandidate({ ...source, sha: input.sha, ciRunId: input.ci_run_id }, runnerEnv(), standingPolicy, true, m66SchemaMode);
  assert.equal(readExactSchemaReadback(candidate), null);
  const readProof = (dir, sha, path) => {
    assert.equal(sha, candidate.executorSha);
    assert.equal(path, 'tools/deployment/sql/aqgreen-m65-m66/66.sql');
    return { blobSha: '898529db5509c9c726361a27e6fad948b6998824', bytes: readFileSync(path) };
  };
  const readDefinitionDigest = (dir, sha, path) => {
    assert.equal(sha, input.sha);
    assert.match(path, /20261210113000_AddAQGreenHistoricalCanInvite\.cs$/);
    return '6313d4a2796be50b7b55041efc8c1ddfc941199a7a96cccfea745c2ae491c8f8';
  };
  const sqlPlan = verifyExactSchemaSqlArtifacts(candidate, 'synthetic-source', { readArtifact: readProof, readDefinitionDigest });
  assert.throws(() => verifyExactSchemaSqlArtifacts(candidate, 'synthetic-source', { readDefinitionDigest,
    readArtifact: (...args) => ({ ...readProof(...args), bytes: Buffer.from('SELECT 1;') }) }), /EXACT_SCHEMA_SQL_ARTIFACT_MISMATCH/);
  const artifactPins = [
    ['bbd06934a6b7c6ecf164eb2e39944d3bb70c0600', '48572182437', '16418792862', '42fd075372834c5afe9f67d8c1eea0ad8ea9b5a79828cb550648a17a7d1f34f5'],
    [input.sha, input.ci_run_id, '16432890508', '3fc3f1ff2ea18df82ed8be1be4561a3e3b174aa7b6b87c4d6dc586cbf4dd66a3']
  ].map(([sha, run, id, hash]) => ({ sha, run, id, digest: `sha256:${hash}` }));
  const schema = '53df81bc0ece372da5abea8cad7f371b1a7d5ec38b42fbc063b8d931160bdb6d';
  const api = { gh: async (path) => {
    if (path === '') return { id: 12 };
    const pin = artifactPins.find(row => path.endsWith(row.id) || path.endsWith(row.run));
    assert.ok(pin, path);
    if (path.startsWith('/actions/runs/')) return { id: Number(pin.run), head_sha: pin.sha, event: 'push', head_branch: 'main',
      status: 'completed', conclusion: 'success', run_attempt: 1, repository: { id: 12 }, head_repository: { id: 12 } };
    return { id: Number(pin.id), name: `backend-successor-integrity-${pin.sha}-${pin.run}-1`, expired: false,
      size_in_bytes: 100, digest: pin.digest, workflow_run: { id: Number(pin.run), head_sha: pin.sha, head_branch: 'main',
        repository_id: 12, head_repository_id: 12 } };
  } };
  const readReceipt = async (_, repo, descriptor, name) => {
    assert.equal(repo, 'source');
    assert.equal(name, 'backend-successor-integrity.json');
    return Buffer.from(JSON.stringify({ contract: 'aqua.backend-successor-integrity-v1', repository: q.repository,
      sha: descriptor.sha, ciRunId: descriptor.runId, ciRunAttempt: 1, successorSchemaSha256: schema,
      successorAssemblySha256: h('a'), successorApplicationSha256: h('b'), successorCoreSha256: h('c') }));
  };
  const artifacts = await verifyM66ReleaseArtifacts(api, candidate, readReceipt);
  const readback = syntheticReadback();
  readback.sourceSha = input.sha;
  readback.releaseArtifacts = artifactPins;
  readback.migrations = sqlPlan.migrations;
  readback.before.history.push(...exactSchemaMigrations.map(row => row.id), '20261207104906_AllowRepeatedAQGreenHistoricalReviews',
    '20261208120000_AddAQGreenHistoricalMembershipRecognition', '20261208123000_LinkAQGreenHistoricalAdmission',
    '20261208131000_RecordAQGreenHistoricalSponsorAndDate', '20261208144723_BindAQGreenHistoricalRootDeterminations');
  readback.before.schemaSha256 = '5ed0a76fea86db606a9c9095b711fa32b263de8ebfc9f0e053eb23bb296fa18d';
  readback.after.history = [...readback.before.history, ...sqlPlan.migrations.map(row => row.id)];
  readback.after.schemaSha256 = schema;
  Object.assign(readback.compatibility, { beforeSha256: objectDigest(readback.before), coordinatedCutoverEvidenceSha256: h('a'),
    restrictedCanInviteGrantVerified: true });
  Object.assign(readback.recovery, { sourceSha: input.sha, migrationPlanSha256: objectDigest(sqlPlan.migrations),
    startingHistorySha256: objectDigest(readback.before.history), startingSchemaSha256: readback.before.schemaSha256,
    targetHistorySha256: objectDigest(readback.after.history), targetSchemaSha256: schema });
  Object.assign(readback.authorization, { beforeSha256: objectDigest(readback.before), compatibilitySha256: objectDigest(readback.compatibility),
    recoverySha256: objectDigest(readback.recovery), migrationPlanSha256: objectDigest(sqlPlan.migrations) });
  Object.assign(readback.operation, { authorizationSha256: objectDigest(readback.authorization), migrations: sqlPlan.migrations });
  readback.after.operationSha256 = objectDigest(readback.operation);
  const proof = { ...historyProof(), purpose: m66SchemaMode };
  const check = (record = readback, releaseArtifacts = artifacts) => validateExactSchemaReadback(record, candidate, proof, sqlPlan, now, releaseArtifacts);
  assert.equal(check().outcome, 'SCHEMA_FIRST_EVIDENCE_VERIFIED_FOR_QUALIFICATION_ONLY');
  assert.throws(() => check(null), /EXACT_SCHEMA_READBACK_REQUIRED/);
  assert.throws(() => check(readback, { ...artifacts }), /M66_BACKEND_ARTIFACT_REQUIRED/);
  let changed = structuredClone(readback);
  changed.before.history.reverse();
  assert.throws(() => check(changed), /EXACT_SCHEMA_DATABASE_STATE_MISMATCH/);
  changed = structuredClone(readback);
  changed.compatibility.restrictedCanInviteGrantVerified = false;
  assert.throws(() => check(changed), /EXACT_SCHEMA_COMPATIBILITY_REQUIRED/);
  changed = structuredClone(readback);
  changed.recovery.heldRecoveryVerified = false;
  assert.throws(() => check(changed), /EXACT_SCHEMA_REHEARSED_RECOVERY_REQUIRED/);
  changed = structuredClone(readback);
  changed.operation.operatorId = changed.after.observerId;
  assert.throws(() => check(changed), /EXACT_SCHEMA_MIGRATION_COMPLETION_REQUIRED/);

  const release = freezeCandidate({ ...source, sha: input.sha, ciRunId: input.ci_run_id }, runnerEnv(), standingPolicy, false, m66ReleaseMode);
  assert.equal(validateDispatchInputs({ ...input, release_mode: m66ReleaseMode, qualification_only: false }).releaseMode, m66ReleaseMode);
  assert.throws(() => validateDispatchInputs({ ...input, release_mode: m66ReleaseMode }), /EXACT_SCHEMA_QUALIFICATION_SCOPE_REQUIRED/);
  const releaseArtifacts = await verifyM66ReleaseArtifacts(api, release, readReceipt);
  const releaseSql = verifyExactSchemaSqlArtifacts(release, 'synthetic-source', { readArtifact: readProof, readDefinitionDigest });
  const releaseHistory = { ...proof, purpose: m66ReleaseMode };
  const qualify = (record, clock = now) => validateExactSchemaReadback(record, release, releaseHistory, releaseSql, clock, releaseArtifacts);
  assert.throws(() => qualify(readback), /EXACT_SCHEMA_READBACK_REQUIRED/);
  const production = { ...readback, productionHandoff: { incumbentSha: m66IncumbentSha, incumbentDeployId: 'dep-heldincumbent',
    afterSha256: objectDigest(readback.after), observedAt: readback.after.observedAt, observerId: readback.after.observerId,
    receiptFenceEvidenceSha256: h('9'), databaseIdentitySha256: readback.after.databaseIdentitySha256 } };
  assert.equal(check(production).outcome, 'SCHEMA_FIRST_EVIDENCE_VERIFIED_FOR_QUALIFICATION_ONLY');
  const handoff = qualify(production);
  assert.equal(requireM66ReleaseHandoff(handoff, release).outcome, 'M66_SCHEMA_FIRST_DEPLOYMENT_READY');
  assert.throws(() => requireM66ReleaseHandoff({ ...handoff }, release), /M66_VERIFIED_PRODUCTION_HANDOFF_REQUIRED/);
  assert.throws(() => qualify({ ...production, productionHandoff: { ...production.productionHandoff, afterSha256: h('0') } }),
    /M66_LIVE_CUTOVER_HANDOFF_REQUIRED/);
  assert.throws(() => qualify(production, () => Date.parse(at(47))), /M66_LIVE_CUTOVER_HANDOFF_REQUIRED/);
  await assert.rejects(deployBackendSuccessorRelease(new Proxy({}, { get: () => assert.fail('must not access provider') }),
    release, () => {}, { m66Handoff: { ...handoff } }), /M66_VERIFIED_PRODUCTION_HANDOFF_REQUIRED/);
  const servicePath = `/services/${targets.render.id}`;
  const decision = Buffer.from(JSON.stringify({ contractVersion: 'AQGreenD10CutoverV2', decisionId: 'SYNTHETIC-M66-TEST',
    requiredSchemaDigest: h('1'), requiredAssemblyDigest: h('2'), requiredRuntimeAssemblyDigest: h('3'),
    requiredDatabaseIdentityDigest: handoff.handoff.databaseIdentitySha256, requiredConfigurationDigest: h('4') }));
  const settings = { ...Object.fromEntries(Object.entries(normalRuntimeSettings).map(([key, values]) => [key, values[0]])),
    Deployment__BuildId: m66IncumbentSha,
    App__AQGreenV2__Commissioning__DecisionPath: 'environment:App:AQGreenV2:Commissioning:DecisionJsonBase64',
    App__AQGreenV2__Commissioning__DecisionJsonBase64: decision.toString('base64'),
    App__AQGreenV2__Commissioning__DecisionSha256: sha256(decision) };
  const provider = { render: async (path, body) => {
    assert.equal(body, undefined, 'an unheld incumbent must stop before provider writes');
    if (path === servicePath) return { serviceDetails: { plan: 'starter', buildPlan: 'starter', numInstances: 1,
      region: 'frankfurt', maintenanceMode: { enabled: false } } };
    const key = path.slice(`${servicePath}/env-vars/`.length);
    return { key, value: settings[key] };
  }, health: async () => ({ status: 200, recovery: null, body: { result: { status: 'Healthy', environment: 'Production',
    buildId: m66IncumbentSha, databaseStatus: 'Healthy', redisStatus: 'Healthy', dataProtectionKeyStoreStatus: 'Healthy',
    paymentAvailability: 'Available' } } }) };
  await assert.rejects(deployBackendSuccessorRelease(provider, release, () => {}, {
    m66Handoff: handoff, evidencePlan: {}, targets, now, guard: async () => {}, validateRender: () => {},
    validateHealth: () => {}, verifyDecisionContract: () => {},
    deploymentHistory: async () => [{ id: handoff.handoff.incumbentDeployId, status: 'live', commit: { id: m66IncumbentSha } }]
  }), /M66_INCUMBENT_HOLD_UNVERIFIED/);
});

test('exact schema path cannot select a production, retry, unrelated source, or prospective mode', () => {
  const input = { ci_run_id: exactSchemaCiRun, ci_run_attempt: '1', sha: exactSchemaSha, qualification_only: true, release_mode: exactSchemaMode };
  assert.equal(validateDispatchInputs(input).releaseMode, exactSchemaMode);
  for (const change of [{ qualification_only: false }, { sha: 'a'.repeat(40) }, { ci_run_id: '123' }, { prospective_mode: 'capture-baseline' }])
    assert.throws(() => validateDispatchInputs({ ...input, ...change }), /EXACT_SCHEMA_QUALIFICATION_SCOPE_REQUIRED/);
  assert.throws(() => freezeCandidate(source, runnerEnv(2), standingPolicy, true, exactSchemaMode), /EXACT_SCHEMA_QUALIFICATION_SCOPE_REQUIRED/);
  const workflow = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8').split('  production:')[1];
  assert.match(workflow, /needs\.candidate\.outputs\.qualification_only == 'false'/);
});

test('exact historical exception never applies to other modes, runs or attempts', async () => {
  assert.equal(isExactSchemaIncident(q, '45373150714'), true);
  assert.equal(isExactSchemaIncident(q, '45373150715'), false);
  assert.equal(isExactSchemaIncident(freezeCandidate(source, runnerEnv(), standingPolicy, true), '45373150714'), false);
  await assert.rejects(reconcileExactSchemaIncident(null, q, { id: 45373150714 }, 2, null,
    () => assert.fail('must not request an audit')), /EXACT_HISTORY_RUN_MISMATCH/);
});

test('receiver admission reuses only the pinned prior-release reconciliation for run 45373150714/1', async () => {
  assert.equal(isExactSchemaIncident(receiverCandidate, '45373150714'), false);
  const inspected = [];
  await assert.rejects(reconcileReceiverPriorHistory(null, { ...receiverCandidate, sha: '0'.repeat(40) },
    async id => { inspected.push(id); return null; }, () => assert.fail('invalid receiver must not read history')),
  /RECEIVER_RELEASE_SCOPE_REQUIRED/);
  assert.deepEqual(inspected, []);

  const failedRun = { id: 45373150714, run_number: 90, run_attempt: 1,
    head_sha: 'd86ae6d326d5f3b4070b70140e216d6eb5b73f9c', status: 'completed', conclusion: 'failure',
    created_at: '2026-11-24T10:16:08Z' };
  const production = { id: 138373327199, run_id: failedRun.id, run_attempt: 1,
    status: 'completed', name: 'Unattended recovery release', conclusion: 'failure',
    steps: [{ name: 'Revalidate policy, provenance, providers and recovery before automatic deployment',
      conclusion: 'failure' }] };
  let auditRequested = false;
  await assert.rejects(reconcileReceiverPriorHistory({ executor: async () => assert.fail('audit identity must reject first') },
    receiverCandidate, async id => {
      inspected.push(id);
      return { run: id === '45373150714' ? failedRun : { id: Number(id) }, attempt: 1,
        production: id === '45373150714' ? production : {} };
    }, async () => {
      auditRequested = true;
      return { artifactId: 'wrong', runId: '45373150714', sha: failedRun.head_sha };
    }), /EXACT_HISTORY_ARTIFACT_MISMATCH/);
  assert.deepEqual(inspected, exactSchemaHistoryRunIds);
  assert.equal(auditRequested, true);
  const controller = readFileSync(new URL('./release-control.mjs', import.meta.url), 'utf8');
  assert.match(controller, /candidate\.receiverDeployment !== undefined \?\s*\n\s*await reconcileReceiverPriorHistory/);
  assert.match(controller, /exactHistoricalReconciliation \|\| receiverHistoricalReconciliation/);
});

test('all three failed runs can reach readback verification without inheriting old continuation authority', async () => {
  const { executions, plan } = priorHistoryFixture();
  const history = { ...syntheticHistoryProof, priorEffects: validateExactSchemaPriorEffects(plan, executions) };
  assert.deepEqual([...history.priorEffects.map(row => row.runId), history.runId], exactSchemaHistoryRunIds);
  for (const { run, attempt, production } of executions) {
    assert.throws(() => validateHistoricalContext(run, attempt, production, q, targets), /CANDIDATE_OR_TARGET_CHANGED/);
    const unrelated = freezeCandidate({ ...source, sha: 'f'.repeat(40) }, runnerEnv(), standingPolicy, false);
    assert.throws(() => validateHistoricalContext(run, attempt, production, unrelated, targets), /CANDIDATE_OR_TARGET_CHANGED/);
  }
  assert.equal(history.priorEffects[0].pin, 'UNVERIFIED');
  assert.equal(history.priorEffects[1].renderStatus, 'update_failed');
  assert.equal(history.currentProviderState, 'UNVERIFIED');
  assert.ok(history.priorEffects.every(row => row.originalConclusion === 'failure' && !row.automaticResumeAuthorized));
  assert.equal(validateExactSchemaReadback(syntheticReadback(), q, history, verifySql(), now).mode, exactSchemaMode);
  const inspected = [];
  await assert.rejects(reconcileExactSchemaHistory(null, q, async id => {
    inspected.push(id); return executions.find(x => String(x.run.id) === id);
  }, () => assert.fail('missing third execution must stop before audit access')), /EXACT_HISTORY_PRIOR_EXECUTIONS_REQUIRED/);
  assert.deepEqual(inspected, exactSchemaHistoryRunIds);
  assert.throws(() => validateExactSchemaPriorEffects({ historicalReconciliations: [plan.historicalReconciliations[0]] }, executions),
    /EXACT_HISTORY_PRIOR_EFFECTS_MISMATCH/);
  assert.throws(() => validateExactSchemaPriorEffects(plan, [{ ...executions[0], attempt: 2 }, executions[1]]),
    /INTERRUPTED_SUCCESSOR_EXECUTION_CHANGED/);
  const changed = structuredClone(plan);
  changed.historicalReconciliations[1].pin = 'MATCH';
  assert.throws(() => validateExactSchemaPriorEffects(changed, executions), /EXACT_HISTORY_PRIOR_EFFECTS_MISMATCH/);
});

test('readback cannot substitute SQL claims for bytes or swap authenticated artifact identities', () => {
  const bundle = syntheticReadback(), history = historyProof(), verified = verifySql();
  const receipt = validateExactSchemaReadback(bundle, q, history, verified, now);
  assert.deepEqual(receipt.sqlArtifacts, bundle.operation.migrations);
  assert.throws(() => validateExactSchemaReadback(bundle, q, history, structuredClone(verified), now), /EXACT_SCHEMA_VERIFIED_SQL_REQUIRED/);
  assert.throws(() => verifySql((...args) => {
    const artifact = artifactReadback(...args);
    if (args[2].endsWith('/59.sql')) artifact.bytes[12] ^= 1; // original blob ID and every declared digest unchanged
    return artifact;
  }), /EXACT_SCHEMA_SQL_ARTIFACT_MISMATCH/);
  assert.throws(() => verifySql((dir, sha, path) => artifactReadback(dir, sha, path.replace('/59.sql', '/60.sql'))),
    /EXACT_SCHEMA_SQL_ARTIFACT_MISMATCH/);
  assert.throws(() => verifySql(() => null), /EXACT_SCHEMA_SQL_ARTIFACT_REQUIRED/);
  assert.throws(() => verifySql(artifactReadback, () => h('0')), /EXACT_SCHEMA_MIGRATION_DEFINITION_MISMATCH/);
  bundle.operation.migrations[0].artifactBlobSha = '1'.repeat(40);
  assert.throws(() => validateExactSchemaReadback(bundle, q, history, verified, now), /EXACT_SCHEMA_MIGRATION_COMPLETION_REQUIRED/);
});

test('exact lane requires a custodian-approved protected executor merge', async () => {
  const pr = { number: 999, merged: true, state: 'closed', merge_commit_sha: q.executorSha, merged_at: at(7),
    base: { ref: 'main', repo: { full_name: q.executorRepository } }, merged_by: { login: 'Xolani-M', id: 86495928 } };
  const api = { executor: async route => route === '/pulls/999' ? pr : [pr] };
  await assert.rejects(validateExecutorApproval(api, q), /EXACT_SCHEMA_CUSTODIAN_MERGE_REQUIRED/);
  await validateExecutorApproval(api, freezeCandidate(source, runnerEnv(), standingPolicy, true));
  pr.merged_by = { login: 'aqualifestyleclub', id: 307076734 };
  await validateExecutorApproval(api, q);
});

test('verified schema-first evidence is digest-bound and cannot grant provider access or activation', async () => {
  const exactSchemaEvidence = validateExactSchemaReadback(syntheticReadback(), q, historyProof(), verifySql(), now);
  const evidence = { ...q, mode: 'github-evidence-v1', inventorySha256: standingPolicy.authorization.inventorySha256,
    completedAt: at(1), exactSchemaEvidence };
  const receipt = createGitHubAdmission(q, standingPolicy, evidence, now);
  validateGitHubAdmission(receipt, q, standingPolicy, evidence, now);
  assert.throws(() => validateGitHubAdmission(receipt, q, standingPolicy,
    { ...evidence, exactSchemaEvidence: { ...exactSchemaEvidence, readbackSha256: h('2') } }, now), /ADMISSION_RECEIPT_MISMATCH/);
  const api = new Proxy({}, { get() { assert.fail('no provider or GitHub access through deploy'); } });
  await assert.rejects(deploy(api, q, standingPolicy), /QUALIFICATION_ONLY_CANNOT_DEPLOY/);
  await assert.rejects(deploy(api, { ...q, qualificationOnly: false }, standingPolicy), /EXACT_SCHEMA_QUALIFICATION_SCOPE_REQUIRED/);
  const standard = freezeCandidate(source, runnerEnv(), standingPolicy, false);
  assert.throws(() => validateGitHubAdmission(receipt, standard, standingPolicy, evidence, now), /ADMISSION_EXACT_SCHEMA_PURPOSE_MISMATCH/);
  const { exactSchemaEvidence: _, ...ordinaryEvidence } = evidence;
  assert.throws(() => validateGitHubAdmission(receipt, standard, standingPolicy, ordinaryEvidence, now), /ADMISSION_RECEIPT_MISMATCH/);
});

test('required exact production, compatibility, independently verified post-state, and recovery bindings fail closed', () => {
  const history = historyProof(), sql = verifySql();
  const check = (bundle, proof = history, clock = now) => validateExactSchemaReadback(bundle, q, proof, sql, clock);
  assert.throws(() => check(null), /EXACT_SCHEMA_READBACK_REQUIRED/);
  assert.throws(() => check(syntheticReadback(), {}), /EXACT_SCHEMA_RECONCILED_HISTORY_REQUIRED/);
  for (const [edit, code] of [
    [b => b.sourceSha = 'a'.repeat(40), 'SOURCE_OR_SQL_MISMATCH'],
    [b => b.migrations.reverse(), 'SOURCE_OR_SQL_MISMATCH'],
    [b => b.migrations[0].sqlSha256 = h('2'), 'SOURCE_OR_SQL_MISMATCH'],
    [b => b.before.databaseIdentitySha256 = h('2'), 'DATABASE_STATE_MISMATCH'],
    [b => b.before.history.reverse(), 'DATABASE_STATE_MISMATCH'],
    [b => b.after.history[59] = b.after.history[58], 'DATABASE_STATE_MISMATCH'],
    [b => b.after.schemaSha256 = b.before.schemaSha256, 'DATABASE_STATE_MISMATCH'],
    [b => delete b.after, 'READBACK_REQUIRED'],
    [b => b.compatibility.concurrentWritersExcluded = false, 'COMPATIBILITY_REQUIRED'],
    [b => b.compatibility.d10AndCleanStartBindingsVerified = false, 'COMPATIBILITY_REQUIRED'],
    [b => b.recovery = null, 'REHEARSED_RECOVERY_REQUIRED'],
    [b => b.recovery.isolatedRestore = false, 'REHEARSED_RECOVERY_REQUIRED'],
    [b => b.authorization.ownerId = 3, 'OPERATION_AUTHORIZATION_REQUIRED'],
    [b => { b.authorization.reviewerId = 1; b.after.observerId = 1; }, 'OPERATION_AUTHORIZATION_REQUIRED'],
    [b => b.operation.outcome = 'ambiguous', 'MIGRATION_COMPLETION_REQUIRED'],
    [b => b.operation.databaseCount = 2, 'MIGRATION_COMPLETION_REQUIRED'],
    [b => b.operation.seeded = true, 'MIGRATION_COMPLETION_REQUIRED'],
    [b => b.operation.migrations[1].sqlSha256 = h('2'), 'MIGRATION_COMPLETION_REQUIRED'],
    [b => b.after.operationSha256 = h('2'), 'MIGRATION_COMPLETION_REQUIRED'],
    [b => b.after.observedAt = at(21), 'EVIDENCE_ORDER_OR_FRESHNESS_INVALID'],
  ]) {
    const bundle = syntheticReadback(); edit(bundle);
    assert.throws(() => check(bundle), new RegExp(`EXACT_SCHEMA_${code}`));
  }
  assert.throws(() => check(syntheticReadback(), history, () => Date.parse(at(55))), /ORDER_OR_FRESHNESS_INVALID/);
});
