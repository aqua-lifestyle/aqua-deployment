import { objectDigest, sha256 } from './github-evidence.mjs';

export const m60RecoveryAuthorityPath = 'governance/m60-fullv2-native-recovery-authority-20261205.json';
export const m60RecoveryAuthorityUrl = new URL('../../' + m60RecoveryAuthorityPath, import.meta.url);
export const m60RecoveryAuthoritySha256 = '7b2d4527df4df2e90f0104d9ee800569cb0d40bd0ca8e258e9c28f72eb592e95';
const check = (ok, code) => { if (!ok) throw Error(code); };
const exact = (value, keys) => Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).sort().join(',') === [...keys].sort().join(','));
const acceptedLimitations = Object.freeze({
  exactBuildRetention: 'NOT_VERIFIED',
  cachedArtifactEligibility: 'NOT_VERIFIED',
  rebuildReproducibility: 'UNKNOWN',
  recoveryTime: 'UNKNOWN'
});

// The owner accepted only the documented limitations of the native Render
// recovery mechanism for this exact pair. This validator never asserts that a
// retained artifact exists or that a rollback was verified.
export function validateM60RecoveryAcceptance(bytes, pins) {
  check(Buffer.isBuffer(bytes) && sha256(bytes) === m60RecoveryAuthoritySha256, 'FULLV2_M60_RECOVERY_AUTHORITY_CHANGED');
  let record;
  try { record = JSON.parse(bytes.toString('utf8')); }
  catch { throw Error('FULLV2_M60_RECOVERY_AUTHORITY_UNVERIFIED'); }
  check(record && typeof record === 'object' && !Array.isArray(record) &&
    record.contract === 'aqua.m60-fullv2-native-recovery-authority' && record.version === 1 &&
    record.recordedOn === '2026-12-05' && record.businessDecisionStatus === 'CONFIRMED' &&
    typeof record.authorityOrigin === 'string' && record.authorityOrigin.length > 0,
  'FULLV2_M60_RECOVERY_AUTHORITY_UNVERIFIED');
  const d = record.decision;
  check(exact(d, ['documentedNativeRecoveryLimitationsAccepted', 'actualProviderRetentionAsserted',
    'providerRetainedArtifactReadbackRequired', 'exactSourceRebuildRecoveryMechanismAccepted',
    'rollbackVerified', 'uncertaintyPreserved']) &&
    d.documentedNativeRecoveryLimitationsAccepted === true && d.actualProviderRetentionAsserted === false &&
    d.providerRetainedArtifactReadbackRequired === false && d.exactSourceRebuildRecoveryMechanismAccepted === true &&
    d.rollbackVerified === false && d.uncertaintyPreserved === true,
  'FULLV2_M60_RECOVERY_AUTHORITY_UNVERIFIED');
  check(exact(record.scope, Object.keys(pins)) && objectDigest(record.scope) === objectDigest(pins) &&
    Object.entries(pins).every(([key, value]) => record.scope[key] === value),
  'FULLV2_M60_RECOVERY_AUTHORITY_SCOPE_MISMATCH');
  const m = record.recoveryMechanism;
  check(exact(m, ['primary', 'controlledRecovery', 'sameDatabase', 'migrationIncluded', 'holdsPreserved',
    'existingFrontendPreserved', 'acceptOnlyExactRecoveredAssemblySha256', 'acceptOnlyProtectedReceiptOnlyReadiness',
    'automaticFallback']) &&
    m.primary === 'render-native-health-gated-rollout-and-serving-instance-retention' &&
    m.controlledRecovery === 'exact-approved-m57-m60-receiver-source-rebuild-on-the-same-render-service' &&
    m.sameDatabase === true && m.migrationIncluded === false && m.holdsPreserved === true &&
    m.existingFrontendPreserved === true &&
    m.acceptOnlyExactRecoveredAssemblySha256 === pins.receiverAssemblySha256 &&
    m.acceptOnlyProtectedReceiptOnlyReadiness === true && m.automaticFallback === false,
  'FULLV2_M60_RECOVERY_AUTHORITY_UNVERIFIED');
  check(exact(record.acceptedLimitations, Object.keys(acceptedLimitations)) &&
    objectDigest(record.acceptedLimitations) === objectDigest(acceptedLimitations),
  'FULLV2_M60_RECOVERY_AUTHORITY_UNCERTAINTY_CHANGED');
  check(exact(record.prohibited, ['databaseRollback', 'legacyFinancialRollback', 'migration', 'automaticRecovery']) &&
    Object.values(record.prohibited).every(value => value === true) &&
    record.deploymentsRollbacksRecoveryRehearsalsOrDatabaseChangesAuthorized === false &&
    record.providerSettingOrCredentialChangesAuthorized === false &&
    record.frontendPromotionAuthorized === false &&
    record.commissioningNormalWorkersPayoutsOrFinancialActivationAuthorized === false &&
    record.stopAfterAdmissionValidation === true,
  'FULLV2_M60_RECOVERY_AUTHORITY_UNSAFE');
  return Object.freeze({
    contract: 'aqua.m60-fullv2-native-recovery-acceptance', version: 1,
    status: 'OWNER_ACCEPTED_NATIVE_RECOVERY_LIMITATION', rollbackVerified: false,
    authority: Object.freeze({ path: m60RecoveryAuthorityPath, sha256: m60RecoveryAuthoritySha256,
      businessDecisionStatus: record.businessDecisionStatus, recordedOn: record.recordedOn }),
    scopeSha256: objectDigest(record.scope),
    acceptedLimitations: Object.freeze({ ...record.acceptedLimitations }),
    recoveryMechanism: Object.freeze({ ...record.recoveryMechanism }),
    providerWrites: false, deploymentAuthorized: false, frontendPromotionAuthorized: false
  });
}
