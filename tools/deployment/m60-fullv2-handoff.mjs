import { readFileSync } from 'node:fs';
import { objectDigest } from './github-evidence.mjs';
import { fullV2Backend, fullV2Source, m60ReceiverDeployId } from './m60-fullv2-preflight.mjs';
import { m60RecoveryAuthorityPath, m60RecoveryAuthoritySha256, m60RecoveryAuthorityUrl, validateM60RecoveryAcceptance } from './m60-fullv2-recovery-authority.mjs';
import { receiverAssemblySha256, receiverSettings, receiverSourceSha, validateM60ReceiptStoreReadiness } from './receiver-release.mjs';
import { observeCompiledPublicInputs } from './vercel-source.mjs';

export const m60Handoff = Object.freeze({
  serviceId: 'srv-d9f0k8e1a83c73d8n1b0', databaseId: 'dpg-d9f0jne1a83c73d8m780-a',
  projectId: 'prj_6qL1e43KhsWrRshY5GxdmGl3HGMz', teamId: 'team_Hc3BWfhTLfwLzwbgbtaasBUY',
  productionHost: 'www.aqualifestyleclub.co.za', productionId: 'dpl_7Wu6TQsJNWQkG3HF11TKinwEff9G',
  previewId: 'dpl_CVESh2bLKD6nLgRB8nRmXVLD6Vxu', previewHost: 'aqua-lifestyle-kf5qrzyb9-aqua-lifestyle-club.vercel.app',
  manifestSha256: 'dec9c2c219294cb46ed927575b3efecef2eb87ac074f329e3f1225fa399c5fa5',
  previewProofSha256: '6475d52bc656c5f06cd728b2a0f0e11707eee77896ee956d0081e2679325fdf4',
  publicBuildInputsSha256: '12c8f6889f1c92e1adb4d08a4256603d2ca24d972a4c57da328b3526dedf86f8',
  deploymentRequestSha256: 'd09471b93e33d6d55a83b5fb920b80d12c1f0859ff4592854bedc43c60778305',
  catalogSha256: 'ab55e2b96d575ad3b7526f46b25d4d6d3957a053abf2d14a360169e36a28bb68'
});
export const heldSettings = Object.freeze({ ...receiverSettings, ASPNETCORE_ENVIRONMENT: 'Production',
  Bird__Enabled: 'true', Yoco__Mode: 'live', SEED_DEMO_DATA: 'false' });
const terminal = new Set(['live', 'deactivated', 'build_failed', 'update_failed', 'pre_deploy_failed', 'canceled']);
const deniedCapabilities = ['aqgreen-flexible-joining-v1', 'programme-approval-queue-v1', 'direct-onyx-checkout-v1'];
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) && !/^0+$/.test(value);
const id = value => typeof value === 'string' && /^dep-[a-z0-9]+$/.test(value);
const time = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(value) ? Date.parse(value) : NaN;
const same = (a, b) => Boolean(a && b && objectDigest(a) === objectDigest(b));
const check = (ok, code) => { if (!ok) throw Error(code); };
const receiptIssue = 'https://api.github.com/repos/aqua-lifestyle/aqua-deployment/issues/96';
const prebuiltWitnesses = new WeakSet();
const sealedPreview = Object.freeze({
  deploymentId: 'dpl_AvmR1ugdtadDsDmwoV5CnwkPurNx',
  deploymentHost: 'aqua-lifestyle-gy2okof4j-aqua-lifestyle-club.vercel.app',
  manifestSha256: '2ab73ef259b6ee6bbf3414b235afae3bab3aa641ccd56e0075a6014b2bc5e730',
  outputSha256: '5ede484ec4edb39cbda68e1cf7dc175bb9e385708ff2cd4180210e2fafa50eed',
  uploadSha256: '8d53f480279771831b2a226b4d1e8bf9ef41d5799a640efb2393370919eff2d7',
  sourceTree: '5e6acdaa967595d6803e3abc9a2548266ebdd2c9',
  requestSha256: '1fad24a64878b2a1c16764e533bea2b312ce9645cfc0901946b686bb49847d0d',
  transportSha256: 'ee4735e0e0b5bc2d49165a3b11afb9ea5d04e0401ff559f5922a2d54c4a1d5b8',
  compiledAssets: Object.freeze([Object.freeze({ path: '/_next/static/chunks/2m5hsb_21t5-_.js',
    sha256: '5ff5d02c83f28d2670067e39042401674f127029eeee226d80214a2cf826f199', bytes: 21705 })])
});
const recoveryScope = Object.freeze({
  applicationSha: fullV2Source, sourceTree: sealedPreview.sourceTree,
  renderServiceId: m60Handoff.serviceId, databaseId: m60Handoff.databaseId,
  m60ReceiverDeployId, receiverSourceSha, receiverAssemblySha256, m60MigrationCount: 60,
  m60CatalogSha256: m60Handoff.catalogSha256,
  fullV2WebHostAssemblySha256: fullV2Backend.webHostAssemblySha256,
  vercelProjectId: m60Handoff.projectId, vercelTeamId: m60Handoff.teamId,
  productionId: m60Handoff.productionId, productionHost: m60Handoff.productionHost
});
let cachedRecoveryAcceptance;
export function m60NativeRecoveryAcceptance() {
  cachedRecoveryAcceptance ??= validateM60RecoveryAcceptance(readFileSync(m60RecoveryAuthorityUrl), recoveryScope);
  return cachedRecoveryAcceptance;
}

// The provider clients cannot disclose either the protected static body or the
// rollback snapshot. Use separate readbacks from the existing custodian, not a
// launch parameter that merely says those gates passed. Ignore discussion text.
export async function readHeldM60ProviderWitnesses(executor, now = Date.now(), acceptance = m60NativeRecoveryAcceptance()) {
  const recoveryAcceptance = acceptedRecovery(acceptance);
  const comments = await executor('/issues/96/comments?per_page=100');
  check(Array.isArray(comments) && comments.length < 100, 'FULLV2_CUSTODIAN_INVENTORY_UNVERIFIED');
  function select(contract) {
    const candidates = comments.flatMap(row => {
      if (row?.user?.id !== 307076734 || row.user.login !== 'aqualifestyleclub' ||
        row.issue_url !== receiptIssue || typeof row.body !== 'string' || row.body.length > 65536) return [];
      try { const value = JSON.parse(row.body); return value?.contract === contract ? [{ row, value }] : []; }
      catch { return []; }
    });
    if (candidates.length === 0) return null;
    check(candidates.length === 1, 'FULLV2_CUSTODIAN_WITNESS_AMBIGUOUS');
    const { row, value } = candidates[0];
    const observedAt = time(value.observedAt), createdAt = time(row.created_at);
    check(Number.isSafeInteger(row.id) && row.id > 0 && row.updated_at === row.created_at &&
      value.version === 1 && value.sourceSha === fullV2Source && observedAt <= createdAt && createdAt <= now &&
      now - observedAt <= 86_400_000, 'FULLV2_CUSTODIAN_WITNESS_UNVERIFIED');
    return { id: row.id, value };
  }
  const compiled = select('aqua.m60-fullv2-preview-static-capture');
  const prebuilt = select('aqua.vercel-prebuilt-preview-receipt-v1');
  const rollback = select('aqua.m60-fullv2-retained-rollback-readback');
  const missing = [];
  if (!compiled && !prebuilt) missing.push('FULLV2_PREVIEW_COMPILED_INPUTS_UNVERIFIED');
  if (compiled) {
    const v = compiled.value;
    check(v.deploymentId === m60Handoff.previewId && v.origin === `https://${m60Handoff.previewHost}` && v.httpStatus === 200 &&
      /^\/_next\/static\/(?:immutable\/)?chunks\/[A-Za-z0-9_.-]+\.js$/.test(v.path) && hash(v.assetSha256) &&
      v.compiledInputsSha256 === m60Handoff.publicBuildInputsSha256 && v.configurationEvidence === 'compiled-literals-from-frozen-public-env-module',
      'FULLV2_PREVIEW_COMPILED_INPUTS_UNVERIFIED');
    compiled.observation = { assetSha256: v.assetSha256, path: v.path, compiledInputsSha256: m60Handoff.publicBuildInputsSha256 };
  }
  let authenticated;
  if (prebuilt) {
    const r = prebuilt.value;
    check(r.deploymentId === sealedPreview.deploymentId && r.deploymentHost === sealedPreview.deploymentHost &&
      r.project === m60Handoff.projectId && r.teamId === m60Handoff.teamId && r.productionId === m60Handoff.productionId &&
      r.target === 'preview' && r.status === 'READY' && r.sourceTree === sealedPreview.sourceTree &&
      r.frontendSourceManifestSha256 === m60Handoff.manifestSha256 && r.manifestSha256 === sealedPreview.manifestSha256 &&
      r.outputSha256 === sealedPreview.outputSha256 && r.uploadSha256 === sealedPreview.uploadSha256 &&
      r.compiledInputsSha256 === m60Handoff.publicBuildInputsSha256 && same(r.compiledAssets, sealedPreview.compiledAssets) &&
      r.requestSha256 === sealedPreview.requestSha256 && r.transportSha256 === sealedPreview.transportSha256 &&
      r.submittedFiles === 1674 && r.acknowledgedUploads === 1255 &&
      r.configurationEvidence === 'sealed-prebuilt-compiled-literals-bound-to-authenticated-create',
    'FULLV2_PREBUILT_PREVIEW_RECEIPT_UNVERIFIED');
    // The authenticated custodian must have verified the raw transcript and
    // provider response independently before posting the exact receipt.
    authenticated = Object.freeze({ receiptId: prebuilt.id, deploymentId: r.deploymentId, deploymentHost: r.deploymentHost,
      observedAt: r.observedAt, manifestSha256: r.manifestSha256, proofSha256: objectDigest(r),
      compiledInputsSha256: r.compiledInputsSha256 });
    prebuiltWitnesses.add(authenticated);
  }
  if (rollback) recovery(rollback.value, exactBaselineConfiguration, now);
  return { missing, ...(compiled ? { previewCaptureId: compiled.id, ...compiled.observation } : {}),
    ...(authenticated ? { prebuiltPreview: authenticated } : {}),
    ...(rollback ? { rollbackReadbackId: rollback.id } : {}), recoveryAcceptance };
}

const exactBaselineConfiguration = Object.freeze({ serviceId: m60Handoff.serviceId, databaseId: m60Handoff.databaseId,
  autoDeploy: 'off', blueprintPaused: true, preDeployCommand: '', envGroupFallbackAbsent: true,
  commissioningEvidenceAbsent: true, settings: heldSettings });

export function verifyFullV2HeldConfiguration(view, artifact) {
  check(view?.serviceId === m60Handoff.serviceId && view.databaseId === m60Handoff.databaseId &&
    view.autoDeploy === 'off' && view.blueprintPaused === true && view.preDeployCommand === '' &&
    view.envGroupFallbackAbsent === true && view.commissioningEvidenceAbsent === true &&
    same(view.settings, { ...heldSettings, AQUA_API_ARTIFACT: artifact }), 'FULLV2_HELD_CONFIGURATION_MISMATCH');
}

export function verifyFullV2RenderInventory(view, deployId, source) {
  const rows = view?.deployments;
  check(view?.serviceId === m60Handoff.serviceId && Array.isArray(rows) && rows.length > 0 &&
    new Set(rows.map(row => row.id)).size === rows.length && rows.every(row => id(row.id) && terminal.has(row.status) &&
      Number.isFinite(time(row.createdAt))) && rows.filter(row => row.status === 'live').length === 1,
  'FULLV2_RENDER_DRIFT_OR_NOT_DRAINED');
  const live = rows.find(row => row.status === 'live');
  check(live.id === deployId && live.commit?.id === source && rows.every(row =>
    row === live || time(row.createdAt) < time(live.createdAt)), 'FULLV2_RENDER_DEPLOYMENT_MISMATCH');
  return live;
}

export function verifyFullV2HeldHealth(response, artifact, source) {
  const body = response?.body?.result ?? response?.body;
  check(response?.status === 200 && response.receiver === artifact && response.recovery === null &&
    body?.buildId === source && body.environment === 'Production' && body.status === 'Healthy' &&
    body.databaseStatus === 'Healthy' && body.redisStatus === 'Healthy' && body.dataProtectionKeyStoreStatus === 'Healthy' &&
    body.paymentAvailability === 'Held' && body.aqGreenOperationalReadiness === 'NotCommissioned' &&
    Array.isArray(body.contractCapabilities) && deniedCapabilities.every(cap => !body.contractCapabilities.includes(cap)),
  'FULLV2_HELD_RUNTIME_UNVERIFIED');
}

export function verifyFullV2Alias(view, expected) {
  check(view?.projectId === m60Handoff.projectId && view.teamId === m60Handoff.teamId &&
    view.productionId === expected && view.canonicalAlias?.alias === m60Handoff.productionHost &&
    view.canonicalAlias.deploymentId === expected && view.aliasJobInProgress === false,
  'FULLV2_VERCEL_ALIAS_DRIFT');
}

function recovery(value, baseline, now) {
  // No automatic rebuild fallback; only the provider-retained pair is supported.
  check(value?.render?.buildRetained === true && hash(value.render.evidenceSha256) &&
    value.render.deployId === m60ReceiverDeployId && value.render.sourceSha === receiverSourceSha &&
    value.render.assemblySha256 === receiverAssemblySha256 && value.render.databaseId === m60Handoff.databaseId &&
    value.render.configSha256 === objectDigest(baseline) && value.render.mode === 'ReceiptOnly' &&
    value.render.migrationCount === 60 && value.web?.rollbackEligible === true &&
    value.web.deploymentId === m60Handoff.productionId && value.web.projectId === m60Handoff.projectId &&
    hash(value.web.evidenceSha256) && time(value.observedAt) <= now && now - time(value.observedAt) <= 3_600_000,
  'FULLV2_M60_ROLLBACK_UNVERIFIED');
}

function acceptedRecovery(acceptance) {
  check(acceptance?.contract === 'aqua.m60-fullv2-native-recovery-acceptance' && acceptance.version === 1 &&
    acceptance.status === 'OWNER_ACCEPTED_NATIVE_RECOVERY_LIMITATION' && acceptance.rollbackVerified === false &&
    acceptance.authority?.path === m60RecoveryAuthorityPath &&
    acceptance.authority.sha256 === m60RecoveryAuthoritySha256 &&
    acceptance.authority.businessDecisionStatus === 'CONFIRMED' &&
    acceptance.scopeSha256 === objectDigest(recoveryScope) &&
    acceptance.acceptedLimitations?.exactBuildRetention === 'NOT_VERIFIED' &&
    acceptance.acceptedLimitations.cachedArtifactEligibility === 'NOT_VERIFIED' &&
    acceptance.acceptedLimitations.rebuildReproducibility === 'UNKNOWN' &&
    acceptance.acceptedLimitations.recoveryTime === 'UNKNOWN' &&
    acceptance.recoveryMechanism?.automaticFallback === false &&
    acceptance.providerWrites === false && acceptance.deploymentAuthorized === false &&
    acceptance.frontendPromotionAuthorized === false,
  'FULLV2_M60_RECOVERY_AUTHORITY_UNVERIFIED');
  return acceptance;
}

function recoveryEvidence(value, acceptance, baseline, now) {
  if (value !== undefined) { recovery(value, baseline, now); return; }
  acceptedRecovery(acceptance);
}

function preview(input, now) {
  const { deployment, sourceReceipt, compiled, prebuiltPreview } = input ?? {};
  if (prebuiltPreview !== undefined) {
    check(prebuiltWitnesses.has(prebuiltPreview) && time(prebuiltPreview.observedAt) <= now &&
      now - time(prebuiltPreview.observedAt) <= 86_400_000 && deployment?.id === prebuiltPreview.deploymentId &&
      deployment.url === prebuiltPreview.deploymentHost && deployment.projectId === m60Handoff.projectId &&
      deployment.ownerId === m60Handoff.teamId && deployment.target === null && deployment.public === false &&
      deployment.readyState === 'READY' && !deployment.gitSource && !deployment.aliasError &&
      (!deployment.alias || Array.isArray(deployment.alias) && deployment.alias.length === 0) &&
      deployment.meta?.aquaSourceSha === fullV2Source && deployment.meta.aquaPrebuiltManifestSha256 === prebuiltPreview.manifestSha256,
    'FULLV2_PREBUILT_PREVIEW_PROVENANCE_UNVERIFIED');
    return;
  }
  check(deployment?.id === m60Handoff.previewId && deployment.projectId === m60Handoff.projectId &&
    deployment.ownerId === m60Handoff.teamId &&
    deployment.url === m60Handoff.previewHost && deployment.target === null && deployment.public === false &&
    deployment.readyState === 'READY' && !deployment.gitSource && !deployment.aliasError &&
    deployment.meta?.aquaSourceSha === fullV2Source && deployment.meta.aquaFileSourceSha256 === m60Handoff.previewProofSha256 &&
    sourceReceipt?.deploymentId === deployment.id && sourceReceipt.requestSha256 === m60Handoff.deploymentRequestSha256 &&
    sourceReceipt.sourceManifestSha256 === m60Handoff.manifestSha256 && sourceReceipt.filesVerified === 503,
  'FULLV2_PREVIEW_PROVENANCE_UNVERIFIED');
  compiledInputs(compiled, deployment, now, 'FULLV2_PREVIEW_COMPILED_INPUTS_UNVERIFIED');
}

function compiledInputs(compiled, deployment, now, code) {
  check(compiled?.deploymentId === deployment.id && compiled.origin === `https://${deployment.url}` &&
    time(compiled.observedAt) <= now && now - time(compiled.observedAt) <= 86_400_000 &&
    Array.isArray(compiled.assets) && compiled.assets.length > 0, code);
  const { values } = observeCompiledPublicInputs(compiled.assets);
  check(objectDigest(values) === m60Handoff.publicBuildInputsSha256,
    code.replace('UNVERIFIED', 'MISMATCH'));
}

function stagedFrontend(stage, now, candidatePreviewId) {
  const { deployment, sourceReceipt, compiled } = stage ?? {};
  check(/^dpl_[A-Za-z0-9]+$/.test(deployment?.id ?? '') &&
    ![m60Handoff.previewId, m60Handoff.productionId, candidatePreviewId].includes(deployment.id) &&
    deployment.projectId === m60Handoff.projectId && deployment.ownerId === m60Handoff.teamId &&
    deployment.target === 'production' && deployment.readyState === 'READY' && deployment.readySubstate === 'STAGED' &&
    !deployment.gitSource && !deployment.aliasError && /^[a-z0-9-]+\.vercel\.app$/.test(deployment.url ?? '') &&
    deployment.meta?.aquaSourceSha === fullV2Source && deployment.meta.aquaFileSourceSha256 === m60Handoff.previewProofSha256 &&
    sourceReceipt?.deploymentId === deployment.id && hash(sourceReceipt.requestSha256) &&
    sourceReceipt.sourceManifestSha256 === m60Handoff.manifestSha256 && sourceReceipt.filesVerified === 503 &&
    sourceReceipt.customDomainAssignmentDisabled === true, 'FULLV2_VERCEL_STAGE_UNVERIFIED');
  compiledInputs(compiled, deployment, now, 'FULLV2_VERCEL_STAGE_INPUTS_UNVERIFIED');
  return deployment.id;
}

export function verifyFullV2InstanceBracket(before, after, observedAt, expectedId, now, source = fullV2Source) {
  const first = time(before?.observedAt), last = time(after?.observedAt), observed = time(observedAt);
  check(first <= observed && observed <= last && last <= now && now - first <= 120_000,
    'FULLV2_RENDER_OBSERVATION_WINDOW_INVALID');
  const validate = view => {
    const deploy = verifyFullV2RenderInventory(view, expectedId, source);
    const instance = view.instances?.[0];
    check(Array.isArray(view.instances) && view.instances.length === 1 &&
      new RegExp(`^${m60Handoff.serviceId}-[a-z0-9]{5}$`).test(instance?.id ?? '') &&
      time(deploy.createdAt) <= time(deploy.finishedAt) && time(deploy.startedAt) <= time(deploy.finishedAt) &&
      time(deploy.createdAt) <= time(instance.createdAt) && time(deploy.startedAt) <= time(instance.createdAt) &&
      time(instance.createdAt) <= time(deploy.finishedAt) && time(deploy.finishedAt) <= first,
    'FULLV2_RENDER_INSTANCE_DEPLOY_BINDING_REQUIRED');
    return { deploy, instance };
  };
  const a = validate(before), b = validate(after);
  check(same(a, b), 'FULLV2_RUNNING_WEB_HOST_MISMATCH');
  return a.instance.id;
}

function runningAssembly(runtime, expectedId, now) {
  const witness = runtime?.witness;
  const instanceId = verifyFullV2InstanceBracket(runtime?.before, runtime?.after, witness?.observedAt, expectedId, now);
  check(witness.serviceId === m60Handoff.serviceId && witness.instanceId === instanceId &&
    witness.sourceSha === fullV2Source && witness.webHostAssemblySha256 === fullV2Backend.webHostAssemblySha256,
  'FULLV2_RUNNING_WEB_HOST_MISMATCH');
  return instanceId;
}

// Read-only admission of the incumbent boundary. Callers must supply observations
// from their authenticated provider/evidence readers, not editable dispatch input.
// These checks do not grant authority to execute the resulting operation intents.
export function admitHeldM60FullV2(evidence, now = Date.now(), acceptance = m60NativeRecoveryAcceptance()) {
  const { baseline, application, m60 } = evidence;
  const admittedRecovery = acceptedRecovery(acceptance);
  const ciAt = time(application?.ciCompletedAt);
  check(application?.sha === fullV2Source && hash(application.securityEvidenceSha256) &&
    /^\d+$/.test(application.ciRunId ?? '') && Number.isSafeInteger(application.ciRunAttempt) && application.ciRunAttempt > 0 &&
    ciAt <= now && now - ciAt <= 86_400_000, 'FULLV2_EXACT_FRESH_APPLICATION_CI_REQUIRED');
  check(m60?.migrationCount === 60 && m60.catalogSha256 === m60Handoff.catalogSha256 && m60.databaseId === m60Handoff.databaseId,
    'FULLV2_EXACT_M60_REQUIRED');
  verifyFullV2HeldConfiguration(baseline?.configuration, 'M57-M60');
  verifyFullV2RenderInventory(baseline.render, m60ReceiverDeployId, receiverSourceSha);
  validateM60ReceiptStoreReadiness(baseline.receiverReadiness);
  verifyFullV2HeldHealth(baseline.health, 'M57-M60', receiverSourceSha);
  verifyFullV2Alias(baseline.web, m60Handoff.productionId);
  recoveryEvidence(evidence.rollback, admittedRecovery, baseline.configuration, now);
  preview(evidence.preview, now);
}

// A bounded rehearsal. A transcript supplies hypothetical acknowledgements and
// post-operation readings. No fetch, callback that writes, or deploy mode exists.
export function rehearseHeldM60FullV2(evidence, simulated, record, now = Date.now(), acceptance = m60NativeRecoveryAcceptance()) {
  const admittedRecovery = acceptedRecovery(acceptance);
  admitHeldM60FullV2(evidence, now, admittedRecovery);
  const intent = effect => record(Object.freeze({ ...effect, providerWriteBlocked: true }));
  intent({ operation: 'render-select-artifact', serviceId: m60Handoff.serviceId, key: fullV2Backend.selector, value: 'FullV2' });
  verifyFullV2HeldConfiguration(simulated.stagedConfiguration, 'FullV2');
  verifyFullV2RenderInventory(simulated.stagedRender, m60ReceiverDeployId, receiverSourceSha);
  verifyFullV2Alias(simulated.stagedWeb, m60Handoff.productionId);
  intent({ operation: 'render-deploy', serviceId: m60Handoff.serviceId, commitId: fullV2Source });
  const target = simulated.acknowledgedRenderDeployId;
  check(id(target) && target !== m60ReceiverDeployId &&
    evidence.baseline.render.deployments.every(row => row.id !== target), 'FULLV2_RENDER_ACKNOWLEDGEMENT_MISMATCH');
  verifyFullV2HeldConfiguration(simulated.runningConfiguration, 'FullV2');
  const instanceId = runningAssembly(simulated.runtime, target, now);
  verifyFullV2HeldHealth(simulated.health, 'FullV2', fullV2Source);
  check(simulated.receiptContinuity?.deploymentId === target && simulated.receiptContinuity.databaseId === m60Handoff.databaseId &&
    simulated.receiptContinuity.migrationCount === 60 && simulated.receiptContinuity.verified === true &&
    hash(simulated.receiptContinuity.evidenceSha256), 'FULLV2_RECEIPT_CONTINUITY_UNVERIFIED');
  verifyFullV2Alias(simulated.prePromotionWeb, m60Handoff.productionId);
  recoveryEvidence(simulated.rollback, admittedRecovery, evidence.baseline.configuration, now);
  preview(simulated.preview, now);
  // Vercel rebuilds Preview-to-Production promotions with production inputs.
  // Stage the approved bytes without assigning domains, then confirm the new
  // production-target artifact and effective inputs before aliasing it.
  intent({ operation: 'vercel-stage', projectId: m60Handoff.projectId, sourceSha: fullV2Source,
    sourceManifestSha256: m60Handoff.manifestSha256, assignProductionDomains: false });
  const stagedId = stagedFrontend(simulated.stagedFrontend, now, evidence.preview.deployment.id);
  verifyFullV2Alias(simulated.afterStageWeb, m60Handoff.productionId);
  verifyFullV2HeldConfiguration(simulated.afterStageConfiguration, 'FullV2');
  check(runningAssembly(simulated.afterStageRuntime, target, now) === instanceId,
    'FULLV2_RENDER_INSTANCE_CHANGED_BEFORE_PROMOTION');
  verifyFullV2HeldHealth(simulated.afterStageHealth, 'FullV2', fullV2Source);
  recoveryEvidence(simulated.afterStageRollback, admittedRecovery, evidence.baseline.configuration, now);
  intent({ operation: 'vercel-promote', projectId: m60Handoff.projectId, deploymentId: stagedId });
  verifyFullV2Alias(simulated.finalWeb, stagedId);
  verifyFullV2HeldConfiguration(simulated.finalConfiguration, 'FullV2');
  verifyFullV2RenderInventory(simulated.finalRender, target, fullV2Source);
  check(simulated.finalRender.instances?.length === 1 && simulated.finalRender.instances[0].id === instanceId,
    'FULLV2_RENDER_INSTANCE_CHANGED_AFTER_PROMOTION');
  verifyFullV2HeldHealth(simulated.finalHealth, 'FullV2', fullV2Source);
  return Object.freeze({ status: 'REHEARSED', deploymentAuthorized: false });
}
