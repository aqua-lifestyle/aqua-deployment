import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createGitHubAdmission, objectDigest, validateGitHubAdmission } from './github-evidence.mjs';
import { deploy, freezeCandidate, standingPolicy, targets, validateDispatchInputs, validateExecutorApproval } from './release-control.mjs';
import { exactSchemaCiRun, exactSchemaMigrations, exactSchemaMode, exactSchemaSha, isExactSchemaIncident,
  reconcileExactSchemaIncident, validateExactSchemaReadback } from './exact-schema-qualification.mjs';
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
const syntheticHistoryProof = { runId: '45373150714', recordId: 'AQG-REC-45373150714-1', purpose: exactSchemaMode,
  auditDigest: '3d1824828fc8ee4ab2f9bb487affa59a72a8bf2a7001e52d8b2613ee7eb68103' };
const at = minute => `2026-11-29T10:${String(minute).padStart(2, '0')}:00Z`;
const now = () => Date.parse(at(30));
const h = char => char.repeat(64);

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
  const exactSchemaEvidence = validateExactSchemaReadback(syntheticReadback(), q, syntheticHistoryProof, now);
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
  const check = (bundle, proof = syntheticHistoryProof, clock = now) => validateExactSchemaReadback(bundle, q, proof, clock);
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
  assert.throws(() => check(syntheticReadback(), syntheticHistoryProof, () => Date.parse(at(55))), /ORDER_OR_FRESHNESS_INVALID/);
});
