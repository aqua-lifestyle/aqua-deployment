import assert from 'node:assert/strict';
import { test } from 'node:test';
import { objectDigest } from './github-evidence.mjs';
import { admitHeldM60FullV2, m60Handoff as p, m60NativeRecoveryAcceptance, readHeldM60ProviderWitnesses,
  rehearseHeldM60FullV2, verifyFullV2InstanceBracket } from './m60-fullv2-handoff.mjs';
import { fullV2Backend, fullV2Source, m60ReceiverDeployId } from './m60-fullv2-preflight.mjs';
import { receiverAssemblySha256, receiverSettings, receiverSourceSha } from './receiver-release.mjs';

const fakeDeployId = 'dep-synthetictarget', instanceId = `${p.serviceId}-abcde`;
const stagedId = 'dpl_syntheticStage';
const at = second => `2026-12-04T04:00:${String(second).padStart(2, '0')}Z`;
const now = Date.parse(at(50));
const admittedConfig = { serviceId: p.serviceId, databaseId: p.databaseId, autoDeploy: 'off', blueprintPaused: true,
  preDeployCommand: '', envGroupFallbackAbsent: true, commissioningEvidenceAbsent: true,
  settings: { ...receiverSettings, ASPNETCORE_ENVIRONMENT: 'Production', Bird__Enabled: 'true', Yoco__Mode: 'live', SEED_DEMO_DATA: 'false' } };
const receiverRow = { id: m60ReceiverDeployId, status: 'live', createdAt: at(0), commit: { id: receiverSourceSha } };
const forwardRow = { id: fakeDeployId, status: 'live', createdAt: at(4), startedAt: at(5), finishedAt: at(15), commit: { id: fullV2Source } };
const rendered = { serviceId: p.serviceId, deployments: [{ ...receiverRow, status: 'deactivated' }, forwardRow],
  instances: [{ id: instanceId, createdAt: at(10) }] };
const compiled = api => Buffer.from(`schema.parse({NEXT_PUBLIC_ABP_API_URL:${JSON.stringify(api)},NEXT_PUBLIC_DEFAULT_TENANT_NAME:"Default",NEXT_PUBLIC_MONITORING_ENDPOINT:undefined});`);
const heldHealth = (receiver, buildId) => ({ status: 200, receiver, recovery: null,
  body: { status: 'Healthy', buildId, environment: 'Production', databaseStatus: 'Healthy', redisStatus: 'Healthy',
    dataProtectionKeyStoreStatus: 'Healthy', paymentAvailability: 'Held', aqGreenOperationalReadiness: 'NotCommissioned',
    contractCapabilities: ['member-programme-journey-v1'] } });
const aliases = (id = p.productionId) => ({ projectId: p.projectId, teamId: p.teamId, productionId: id,
  canonicalAlias: { alias: p.productionHost, deploymentId: id }, aliasJobInProgress: false });
const copy = value => structuredClone(value);

function fixture() {
  const evidence = { application: { sha: fullV2Source, ciRunId: '47223512921', ciRunAttempt: 1,
    ciCompletedAt: at(0), securityEvidenceSha256: 'a'.repeat(64) },
    m60: { migrationCount: 60, catalogSha256: p.catalogSha256, databaseId: p.databaseId },
    baseline: { configuration: copy(admittedConfig), render: { serviceId: p.serviceId, deployments: [copy(receiverRow)] },
      web: aliases(), health: heldHealth('M57-M60', receiverSourceSha), receiverReadiness: { status: 200, body: {
        contract: 'aqua.yoco-receipt-readiness', version: 1, status: 'Ready', buildId: receiverSourceSha,
        mode: 'M57-M60', receiverAssemblySha256, appliedMigrationCount: 60, receiptStore: 'ReadVerifiedAndWritable',
        restrictedOperations: 'ReceiptOnly' } } },
    preview: { deployment: { id: p.previewId, projectId: p.projectId, ownerId: p.teamId, url: p.previewHost,
      target: null, public: false, readyState: 'READY', meta: { aquaSourceSha: fullV2Source, aquaFileSourceSha256: p.previewProofSha256 } },
    sourceReceipt: { deploymentId: p.previewId, requestSha256: p.deploymentRequestSha256,
      sourceManifestSha256: p.manifestSha256, filesVerified: 503 }, compiled: { deploymentId: p.previewId,
      origin: `https://${p.previewHost}`, observedAt: at(1), assets: [{ path: '/_next/static/chunks/synthetic.js',
        bytes: compiled('https://aqualifestyle-api.onrender.com') }] } },
    rollback: { observedAt: at(0), render: { buildRetained: true, evidenceSha256: 'b'.repeat(64), deployId: m60ReceiverDeployId,
      sourceSha: receiverSourceSha, assemblySha256: receiverAssemblySha256, databaseId: p.databaseId,
      configSha256: objectDigest(admittedConfig), mode: 'ReceiptOnly', migrationCount: 60 },
    web: { rollbackEligible: true, deploymentId: p.productionId, projectId: p.projectId, evidenceSha256: 'c'.repeat(64) } } };
  const fullConfig = () => ({ ...copy(admittedConfig), settings: { ...admittedConfig.settings, AQUA_API_ARTIFACT: 'FullV2' } });
  const simulated = { stagedConfiguration: fullConfig(), stagedRender: copy(evidence.baseline.render), stagedWeb: aliases(),
    acknowledgedRenderDeployId: fakeDeployId, runningConfiguration: fullConfig(),
    runtime: { before: { ...copy(rendered), observedAt: at(20) }, after: { ...copy(rendered), observedAt: at(30) },
      witness: { observedAt: at(25), serviceId: p.serviceId, instanceId, sourceSha: fullV2Source,
        webHostAssemblySha256: fullV2Backend.webHostAssemblySha256 } },
    health: heldHealth('FullV2', fullV2Source),
    receiptContinuity: { deploymentId: fakeDeployId, databaseId: p.databaseId, migrationCount: 60,
      verified: true, evidenceSha256: 'd'.repeat(64) }, prePromotionWeb: aliases(),
    rollback: copy(evidence.rollback), preview: { ...copy(evidence.preview), compiled: { ...evidence.preview.compiled } },
    stagedFrontend: { deployment: { ...copy(evidence.preview.deployment), id: stagedId, url: 'synthetic-stage.vercel.app',
      target: 'production', readySubstate: 'STAGED' },
    sourceReceipt: { ...evidence.preview.sourceReceipt, deploymentId: stagedId, requestSha256: 'f'.repeat(64),
      customDomainAssignmentDisabled: true },
    compiled: { ...evidence.preview.compiled, deploymentId: stagedId, origin: 'https://synthetic-stage.vercel.app' } },
    afterStageWeb: aliases(), afterStageConfiguration: fullConfig(), afterStageHealth: heldHealth('FullV2', fullV2Source),
    afterStageRollback: copy(evidence.rollback),
    finalWeb: aliases(stagedId), finalConfiguration: fullConfig(), finalRender: copy(rendered),
    finalHealth: heldHealth('FullV2', fullV2Source) };
  simulated.afterStageRuntime = copy(simulated.runtime);
  return { evidence, simulated, calls: [] };
}

const run = f => rehearseHeldM60FullV2(f.evidence, f.simulated, x => f.calls.push(x), now);

test('the exact M60 rehearsal emits only explicit, serial write-blocked intents', () => {
  const f = fixture();
  assert.equal(admitHeldM60FullV2(f.evidence, now), undefined);
  assert.deepEqual(run(f), { status: 'REHEARSED', deploymentAuthorized: false });
  assert.deepEqual(f.calls, [
    { operation: 'render-select-artifact', serviceId: p.serviceId, key: 'AQUA_API_ARTIFACT', value: 'FullV2', providerWriteBlocked: true },
    { operation: 'render-deploy', serviceId: p.serviceId, commitId: fullV2Source, providerWriteBlocked: true },
    { operation: 'vercel-stage', projectId: p.projectId, sourceSha: fullV2Source, sourceManifestSha256: p.manifestSha256,
      assignProductionDomains: false, providerWriteBlocked: true },
    { operation: 'vercel-promote', projectId: p.projectId, deploymentId: stagedId, providerWriteBlocked: true }
  ]);
});

test('a Render start acknowledgement before creation still brackets the exact serving instance', () => {
  const before = { serviceId: p.serviceId, deployments: [
    { id: m60ReceiverDeployId, status: 'deactivated', createdAt: '2026-12-03T03:00:00Z', commit: { id: receiverSourceSha } },
    { id: fakeDeployId, status: 'live', createdAt: '2026-12-03T03:35:26.412417Z',
      startedAt: '2026-12-03T03:35:26.382477Z', finishedAt: '2026-12-03T03:36:13.07333Z', commit: { id: fullV2Source } }
  ], instances: [{ id: instanceId, createdAt: '2026-12-03T03:35:44Z' }], observedAt: '2026-12-03T03:36:13.07333Z' };
  const after = { ...before, deployments: before.deployments.map(row => ({ ...row })),
    instances: before.instances.map(row => ({ ...row })), observedAt: '2026-12-03T03:36:20Z' };
  assert.equal(verifyFullV2InstanceBracket(before, after, '2026-12-03T03:36:15Z', fakeDeployId,
    Date.parse('2026-12-03T03:36:30Z')), instanceId);
  const earlyInstance = { ...after, instances: [{ ...after.instances[0], createdAt: '2026-12-03T03:35:20Z' }] };
  assert.throws(() => verifyFullV2InstanceBracket(before, earlyInstance, '2026-12-03T03:36:15Z', fakeDeployId,
    Date.parse('2026-12-03T03:36:30Z')), /FULLV2_RENDER_INSTANCE_DEPLOY_BINDING_REQUIRED/);
});

test('missing or incorrect admission evidence stops before the selector intent', () => {
  for (const [edit, stop] of [
    [f => { delete f.evidence.preview.compiled; }, /FULLV2_PREVIEW_COMPILED_INPUTS_UNVERIFIED/],
    [f => { f.evidence.preview.compiled.assets[0].bytes = compiled('https://other.example.test'); }, /FULLV2_PREVIEW_COMPILED_INPUTS_MISMATCH/],
    [f => { f.evidence.preview.sourceReceipt.filesVerified = 502; }, /FULLV2_PREVIEW_PROVENANCE_UNVERIFIED/],
    [f => { f.evidence.preview.deployment.target = 'production'; }, /FULLV2_PREVIEW_PROVENANCE_UNVERIFIED/],
    [f => { delete f.evidence.rollback.render.buildRetained; }, /FULLV2_M60_ROLLBACK_UNVERIFIED/],
    [f => { f.evidence.rollback.render.configSha256 = 'e'.repeat(64); }, /FULLV2_M60_ROLLBACK_UNVERIFIED/],
    [f => { f.evidence.baseline.configuration.preDeployCommand = 'unexpected'; }, /FULLV2_HELD_CONFIGURATION_MISMATCH/],
    [f => { f.evidence.baseline.configuration.settings.App__AutomaticPayouts__Enabled = 'true'; }, /FULLV2_HELD_CONFIGURATION_MISMATCH/],
    [f => { f.evidence.m60.migrationCount = 59; }, /FULLV2_EXACT_M60_REQUIRED/],
    [f => { f.evidence.application.ciCompletedAt = '2026-12-01T04:00:00Z'; }, /FULLV2_EXACT_FRESH_APPLICATION_CI_REQUIRED/],
    [f => { f.evidence.baseline.web.canonicalAlias.deploymentId = p.previewId; }, /FULLV2_VERCEL_ALIAS_DRIFT/]
  ]) {
    const f = fixture(); edit(f); assert.throws(() => run(f), stop); assert.deepEqual(f.calls, []);
  }
});

test('wrong selector stops before Render deploy; drift, unretained rollback or missing running bytes stop before Vercel', () => {
  for (const [edit, stop, intents] of [
    [f => { f.simulated.stagedConfiguration.settings.AQUA_API_ARTIFACT = 'M57-M60'; }, /FULLV2_HELD_CONFIGURATION_MISMATCH/, 1],
    [f => { f.simulated.runningConfiguration.settings.App__AQGreenV2__Commissioning__Enabled = 'true'; }, /FULLV2_HELD_CONFIGURATION_MISMATCH/, 2],
    [f => { f.simulated.acknowledgedRenderDeployId = m60ReceiverDeployId; }, /FULLV2_RENDER_ACKNOWLEDGEMENT_MISMATCH/, 2],
    [f => { f.simulated.runtime.witness.webHostAssemblySha256 = receiverAssemblySha256; }, /FULLV2_RUNNING_WEB_HOST_MISMATCH/, 2],
    [f => { f.simulated.runtime.after.instances[0].id = `${p.serviceId}-vwxyz`; }, /FULLV2_RUNNING_WEB_HOST_MISMATCH/, 2],
    [f => { f.simulated.health.body.paymentAvailability = 'Available'; }, /FULLV2_HELD_RUNTIME_UNVERIFIED/, 2],
    [f => { delete f.simulated.receiptContinuity; }, /FULLV2_RECEIPT_CONTINUITY_UNVERIFIED/, 2],
    [f => { f.simulated.rollback.web.rollbackEligible = false; }, /FULLV2_M60_ROLLBACK_UNVERIFIED/, 2],
    [f => { f.simulated.preview.deployment.readyState = 'ERROR'; }, /FULLV2_PREVIEW_PROVENANCE_UNVERIFIED/, 2]
  ]) {
    const f = fixture(); edit(f); assert.throws(() => run(f), stop); assert.equal(f.calls.length, intents);
    assert.ok(f.calls.every(x => x.providerWriteBlocked && x.operation !== 'vercel-promote'));
  }
});

test('a changed Render instance or final alias never yields a completed rehearsal', () => {
  const f = fixture(); f.simulated.finalRender.instances[0].id = `${p.serviceId}-vwxyz`;
  assert.throws(() => run(f), /FULLV2_RENDER_INSTANCE_CHANGED_AFTER_PROMOTION/);
  const g = fixture(); g.simulated.finalWeb = aliases(p.productionId);
  assert.throws(() => run(g), /FULLV2_VERCEL_ALIAS_DRIFT/);
});

test('a Preview ID, changed compiled production input, or recovery loss during staging prevents promotion', () => {
  for (const [edit, failure] of [
    [f => { f.simulated.stagedFrontend.deployment.id = p.previewId; }, /FULLV2_VERCEL_STAGE_UNVERIFIED/],
    [f => { f.simulated.stagedFrontend.compiled.assets = [{ path: '/_next/static/chunks/stage.js', bytes: compiled('https://wrong.example.test') }]; }, /FULLV2_VERCEL_STAGE_INPUTS_MISMATCH/],
    [f => { f.simulated.afterStageRollback.render.buildRetained = false; }, /FULLV2_M60_ROLLBACK_UNVERIFIED/],
    [f => { f.simulated.afterStageWeb = aliases(stagedId); }, /FULLV2_VERCEL_ALIAS_DRIFT/]
  ]) {
    const f = fixture(); edit(f); assert.throws(() => run(f), failure);
    assert.equal(f.calls.length, 3);
    assert.ok(f.calls.every(x => x.operation !== 'vercel-promote'));
  }
});

test('protected preflight accepts only independent, unedited and exact provider witnesses', async () => {
  const issue_url = 'https://api.github.com/repos/aqua-lifestyle/aqua-deployment/issues/96';
  const row = (id, contract, value) => ({ id, issue_url, user: { login: 'aqualifestyleclub', id: 307076734 },
    created_at: at(35), updated_at: at(35), body: JSON.stringify({ contract, version: 1, sourceSha: fullV2Source, ...value }) });
  const staticReadback = row(1, 'aqua.m60-fullv2-preview-static-capture', { observedAt: at(20), deploymentId: p.previewId,
    origin: `https://${p.previewHost}`, path: '/_next/static/chunks/synthetic.js', httpStatus: 200,
    assetSha256: 'a'.repeat(64), compiledInputsSha256: p.publicBuildInputsSha256,
    configurationEvidence: 'compiled-literals-from-frozen-public-env-module' });
  const rollbackReadback = row(2, 'aqua.m60-fullv2-retained-rollback-readback', fixture().evidence.rollback);
  const read = inputs => readHeldM60ProviderWitnesses(path => {
    assert.equal(path, '/issues/96/comments?per_page=100');
    return inputs;
  }, now);
  const withRetained = await read([staticReadback, rollbackReadback]);
  assert.deepEqual(withRetained.missing, []);
  assert.equal(withRetained.previewCaptureId, 1);
  assert.equal(withRetained.rollbackReadbackId, 2);
  assert.equal(withRetained.path, '/_next/static/chunks/synthetic.js');
  assert.equal(withRetained.assetSha256, 'a'.repeat(64));
  assert.equal(withRetained.compiledInputsSha256, p.publicBuildInputsSha256);
  assert.equal(withRetained.recoveryAcceptance.status, 'OWNER_ACCEPTED_NATIVE_RECOVERY_LIMITATION');
  assert.equal(withRetained.recoveryAcceptance.rollbackVerified, false);
  assert.deepEqual((await read([{ ...staticReadback, user: { login: 'aqualifestyleclub', id: 1 } }])).missing,
    ['FULLV2_PREVIEW_COMPILED_INPUTS_UNVERIFIED']);
  await assert.rejects(read([{ ...staticReadback, updated_at: at(40) }]), /FULLV2_CUSTODIAN_WITNESS_UNVERIFIED/);
  await assert.rejects(read([staticReadback, { ...staticReadback, id: 3 }]), /FULLV2_CUSTODIAN_WITNESS_AMBIGUOUS/);
  await assert.rejects(read([{ ...staticReadback, body: staticReadback.body.replace(p.publicBuildInputsSha256, 'f'.repeat(64)) }]),
    /FULLV2_PREVIEW_COMPILED_INPUTS_UNVERIFIED/);
});

test('the scoped native-recovery acceptance replaces only the absent retained-pair readback', () => {
  const acceptance = m60NativeRecoveryAcceptance();
  assert.equal(acceptance.status, 'OWNER_ACCEPTED_NATIVE_RECOVERY_LIMITATION');
  assert.equal(acceptance.rollbackVerified, false);
  assert.deepEqual(acceptance.acceptedLimitations, {
    exactBuildRetention: 'NOT_VERIFIED', cachedArtifactEligibility: 'NOT_VERIFIED',
    rebuildReproducibility: 'UNKNOWN', recoveryTime: 'UNKNOWN'
  });
  assert.equal(acceptance.authority.businessDecisionStatus, 'CONFIRMED');
  const f = fixture();
  delete f.evidence.rollback;
  delete f.simulated.rollback;
  delete f.simulated.afterStageRollback;
  assert.equal(admitHeldM60FullV2(f.evidence, now), undefined);
  assert.deepEqual(run(f), { status: 'REHEARSED', deploymentAuthorized: false });
  assert.equal(f.calls.length, 4);
  const g = fixture();
  delete g.evidence.rollback;
  delete g.simulated.rollback;
  delete g.simulated.afterStageRollback;
  assert.throws(() => admitHeldM60FullV2(g.evidence, now, { ...acceptance, rollbackVerified: true }),
    /FULLV2_M60_RECOVERY_AUTHORITY_UNVERIFIED/);
  assert.deepEqual(g.calls, []);
});

test('the prebuilt receipt binds one protected Preview without substituting it for the staged production build', async () => {
  const manifestSha256 = '2ab73ef259b6ee6bbf3414b235afae3bab3aa641ccd56e0075a6014b2bc5e730';
  const deploymentId = 'dpl_AvmR1ugdtadDsDmwoV5CnwkPurNx', deploymentHost = 'aqua-lifestyle-gy2okof4j-aqua-lifestyle-club.vercel.app';
  const receipt = { contract: 'aqua.vercel-prebuilt-preview-receipt-v1', version: 1, sourceSha: fullV2Source,
    observedAt: at(25), deploymentId, deploymentHost, project: p.projectId, teamId: p.teamId, productionId: p.productionId,
    target: 'preview', status: 'READY', sourceTree: '5e6acdaa967595d6803e3abc9a2548266ebdd2c9',
    frontendSourceManifestSha256: p.manifestSha256, manifestSha256,
    outputSha256: '5ede484ec4edb39cbda68e1cf7dc175bb9e385708ff2cd4180210e2fafa50eed',
    uploadSha256: '8d53f480279771831b2a226b4d1e8bf9ef41d5799a640efb2393370919eff2d7',
    compiledInputsSha256: p.publicBuildInputsSha256, compiledAssets: [{ path: '/_next/static/chunks/2m5hsb_21t5-_.js',
      sha256: '5ff5d02c83f28d2670067e39042401674f127029eeee226d80214a2cf826f199', bytes: 21705 }],
    requestSha256: '1fad24a64878b2a1c16764e533bea2b312ce9645cfc0901946b686bb49847d0d',
    transportSha256: 'ee4735e0e0b5bc2d49165a3b11afb9ea5d04e0401ff559f5922a2d54c4a1d5b8',
    submittedFiles: 1674, acknowledgedUploads: 1255,
    configurationEvidence: 'sealed-prebuilt-compiled-literals-bound-to-authenticated-create' };
  const row = { id: 3, issue_url: 'https://api.github.com/repos/aqua-lifestyle/aqua-deployment/issues/96',
    user: { login: 'aqualifestyleclub', id: 307076734 }, created_at: at(35), updated_at: at(35) };
  const read = (value, extra) => readHeldM60ProviderWitnesses(async () => [{ ...row, ...extra, body: JSON.stringify(value) }], now);
  for (const drift of [{ uploadSha256: 'c'.repeat(64) }, { submittedFiles: 1673 }, { compiledInputsSha256: 'd'.repeat(64) },
    { deploymentId: p.previewId }, { productionId: deploymentId }, { target: 'production' }, { acknowledgedUploads: 1254 },
    { transportSha256: 'e'.repeat(64) }])
    await assert.rejects(read({ ...receipt, ...drift }), /FULLV2_PREBUILT_PREVIEW_RECEIPT_UNVERIFIED/);
  const foreign = await read(receipt, { user: { login: 'someone-else', id: 1 } });
  assert.equal(foreign.prebuiltPreview, undefined);
  const resolved = await read(receipt);
  assert.deepEqual(resolved.missing, []);
  assert.equal(resolved.recoveryAcceptance.status, 'OWNER_ACCEPTED_NATIVE_RECOVERY_LIMITATION');
  const f = fixture();
  const deployment = { id: deploymentId, url: deploymentHost, projectId: p.projectId, ownerId: p.teamId, target: null,
    public: false, readyState: 'READY', meta: { aquaSourceSha: fullV2Source, aquaPrebuiltManifestSha256: manifestSha256 } };
  f.evidence.preview = f.simulated.preview = { deployment, prebuiltPreview: resolved.prebuiltPreview };
  assert.deepEqual(run(f), { status: 'REHEARSED', deploymentAuthorized: false });
  f.simulated.stagedFrontend.deployment.id = deploymentId;
  f.calls.length = 0;
  assert.throws(() => run(f), /FULLV2_VERCEL_STAGE_UNVERIFIED/);
  assert.ok(f.calls.every(x => x.operation !== 'vercel-promote'));
  f.evidence.preview = { ...f.evidence.preview, prebuiltPreview: { ...resolved.prebuiltPreview } };
  f.calls.length = 0;
  assert.throws(() => run(f), /FULLV2_PREBUILT_PREVIEW_PROVENANCE_UNVERIFIED/);
  assert.deepEqual(f.calls, []);
});
