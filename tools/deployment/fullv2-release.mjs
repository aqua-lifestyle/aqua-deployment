import { objectDigest } from './github-evidence.mjs';
import { fullV2Backend, fullV2Source, m60FullV2RuntimeAssurance, m60ReceiverDeployId, verifyFullV2Inputs } from './m60-fullv2-preflight.mjs';
import { heldSettings, m60Handoff, m60NativeRecoveryAcceptance, verifyFullV2Alias, verifyFullV2HeldConfiguration,
  verifyFullV2HeldHealth, verifyFullV2RenderInventory } from './m60-fullv2-handoff.mjs';
import { receiverAssemblySha256, receiverSourceSha, validateM60ReceiptStoreReadiness } from './receiver-release.mjs';
import { validateReadiness } from './runtime-readiness.mjs';

export const fullV2Mode = 'aqgreen-fullv2-v1';
export const fullV2BuildJob = 'Build pinned FullV2 Web Host assembly';
export class FullV2Denied extends Error {}
const deny = (ok, code) => { if (!ok) throw new FullV2Denied(code); };
const digest = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v) && !/^0+$/.test(v);
const time = v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(v) ? Date.parse(v) : NaN;
const sqlCustodian = { id: 307076734, login: 'aqualifestyleclub' };
const qualificationOperator = { id: 86495928, login: 'Xolani-M' };
const matches = (a, b) => a?.id === b.id && a.login === b.login;
const issue = '/issues/96';
const deployIdPattern = /^dep-[a-z0-9]+$/;
const pendingDeploys = new Set(['created', 'queued', 'build_in_progress', 'pre_deploy_in_progress', 'update_in_progress']);

export function validateFullV2Purpose(q) {
  deny(q?.fullV2Deployment === fullV2Mode && q.sha === fullV2Source && typeof q.qualificationOnly === 'boolean' &&
    q.releaseRunAttempt === 1 && q.renderServiceId === m60Handoff.serviceId &&
    q.vercelProjectId === m60Handoff.projectId && q.vercelTeamId === m60Handoff.teamId &&
    ['receiverDeployment', 'exactSchemaQualification', 'prospectiveMode', 'prospectiveRecovery', 'memberRelease',
      'frontendRelease', 'backendSuccessor', 'combinedRelease'].every(k => q[k] === undefined), 'FULLV2_RELEASE_SCOPE_REQUIRED');
}

export function validateFullV2Build(build, q) {
  validateFullV2Purpose(q);
  deny(build && objectDigest(build) === objectDigest({ sourceSha: fullV2Source, artifact: 'FullV2',
    assemblySha256: fullV2Backend.webHostAssemblySha256 }), 'FULLV2_BUILD_IDENTITY_MISMATCH');
}

export function fullV2RuntimeAudit() {
  const policy = m60FullV2RuntimeAssurance();
  deny(policy.scope.releaseMode === fullV2Mode && policy.scope.renderServiceId === m60Handoff.serviceId &&
    policy.scope.databaseId === m60Handoff.databaseId && policy.scope.m60CatalogSha256 === m60Handoff.catalogSha256,
  'FULLV2_RUNTIME_ASSURANCE_AUTHORITY_MISMATCH');
  return Object.freeze({ runtimeAssuranceStandard: policy.standard, runtimeAssuranceAuthoritySha256: policy.authority.sha256,
    exactServingInstanceDllChecksum: policy.exactServingInstanceDllChecksum,
    cryptographicProofOfRunningBytes: policy.cryptographicProofOfRunningBytes,
    buildWebHostAssemblySha256: fullV2Backend.webHostAssemblySha256, rollbackVerified: m60NativeRecoveryAcceptance().rollbackVerified });
}

export async function verifyFullV2RunAuthority(api, q) {
  validateFullV2Purpose(q);
  const run = await api.executor(`/actions/runs/${q.releaseRunId}`);
  // Either standing operator can run the provider-free qualification. Only
  // the owner can dispatch a release, and the original actor must still match.
  const operators = q.qualificationOnly ? [sqlCustodian, qualificationOperator] : [sqlCustodian];
  deny(String(run?.id) === q.releaseRunId && run.head_sha === q.executorSha && run.run_attempt === 1 &&
    run.status === 'in_progress' && operators.some(operator => matches(run.actor, operator) && matches(run.triggering_actor, operator)),
  q.qualificationOnly ? 'FULLV2_QUALIFICATION_OPERATOR_REQUIRED' : 'FULLV2_OWNER_DISPATCH_REQUIRED');
}

export async function verifyFullV2Admission(api, q, build, plan, qualify) {
  validateFullV2Build(build, q);
  fullV2RuntimeAudit();
  deny(plan?.fullV2History?.renderDeployId === m60ReceiverDeployId && plan.fullV2History.originalConclusion === 'failure' &&
    plan.resume === null && plan.resumeChain?.length === 0, 'FULLV2_HISTORY_CHECKPOINT_REQUIRED');
  await verifyFullV2RunAuthority(api, q);
  const inputs = await verifyFullV2Inputs(api, q.ciRunId, qualify);
  deny(inputs.source.sha === q.sha && inputs.source.ciRunAttempt === q.ciRunAttempt &&
    inputs.m60CatalogSha256 === m60Handoff.catalogSha256, 'FULLV2_M60_EVIDENCE_MISMATCH');
}

// An unedited issue comment is an authenticated operator statement, not provider
// telemetry. Bind it to this attempt, exact deployment/instance, and readiness.
async function readFullV2SqlObservation(api, q, phase, locator, earliest, now) {
  const comments = await api.executor(`${issue}/comments?per_page=100`);
  deny(Array.isArray(comments) && comments.length < 100, 'FULLV2_WITNESS_INVENTORY_INCOMPLETE');
  const candidates = comments.flatMap(row => {
    if (!matches(row?.user, sqlCustodian) || row.issue_url !== `https://api.github.com/repos/${q.executorRepository}${issue}` ||
      typeof row.body !== 'string' || row.body.length > 8192) return [];
    let v;
    try { v = JSON.parse(row.body); } catch { return []; }
    if (v?.contract !== 'aqua.fullv2-sql-observation-v1' || v.releaseRunId !== q.releaseRunId || v.phase !== phase) return [];
    return [{ row, v }];
  });
  if (candidates.length === 0) return null;
  deny(candidates.length === 1, 'FULLV2_WITNESS_AMBIGUOUS');
  const [{ row, v }] = candidates, at = time(v.observedAt);
  deny(Number.isSafeInteger(row.id) && row.id > 0 && row.created_at === row.updated_at &&
    v.releaseRunAttempt === 1 && v.executorSha === q.executorSha &&
    Object.entries(locator).every(([k, expected]) => v[k] === expected) &&
    earliest <= at && at < time(row.created_at) + 1000 && at <= now && time(row.created_at) <= now,
  'FULLV2_WITNESS_IDENTITY_MISMATCH');
  return { id: row.id, value: v };
}

export function validateFullV2Sql(v, before) {
  deny(v?.databaseId === m60Handoff.databaseId && v.catalogSha256 === m60Handoff.catalogSha256 &&
    v.migrationCount === 60 && v.readOnlyTransaction === true && v.receiptIntegrityVerified === true &&
    ['receiptsSha256', 'heldInboxSha256', 'paymentsSha256', 'cutoverSha256'].every(k => digest(v[k])),
  'FULLV2_SQL_M60_AND_RECEIPT_INTEGRITY_REQUIRED');
  if (before) deny(v.beforeObservationSha256 === objectDigest(before) && v.paymentsSha256 === before.paymentsSha256 &&
    v.cutoverSha256 === before.cutoverSha256 && v.existingReceiptRowsUnchanged === true &&
    v.existingHeldInboxRowsUnchanged === true && v.interveningActivity === 'VERIFIED_HELD_RECEIPT_APPEND_ONLY' &&
    digest(v.interveningActivitySha256), 'FULLV2_SQL_RECEIPT_CONTINUITY_MISMATCH');
}

function checkedView(view, deployId, sha, rolloutCreatedAt) {
  const deploy = verifyFullV2RenderInventory(view, deployId, sha), instance = view.instances?.[0];
  if (sha === fullV2Source) deny(deploy.trigger === 'api' && deploy.createdAt === rolloutCreatedAt,
    'FULLV2_RENDER_ROLLOUT_PROVENANCE_MISMATCH');
  deny(view.instances?.length === 1 && new RegExp(`^${m60Handoff.serviceId}-[a-z0-9]{5}$`).test(instance?.id ?? '') &&
    time(deploy.createdAt) <= time(deploy.finishedAt) && time(deploy.startedAt) <= time(deploy.finishedAt) &&
    time(deploy.createdAt) <= time(instance.createdAt) && time(deploy.startedAt) <= time(instance.createdAt) &&
    time(instance.createdAt) <= time(deploy.finishedAt) && time(deploy.finishedAt) <= time(view.observedAt),
  'FULLV2_INSTANCE_NOT_BOUND_TO_ROLLOUT');
  return objectDigest({ deployId, sha, deployCreatedAt: deploy.createdAt, instanceId: instance.id, instanceCreatedAt: instance.createdAt });
}

export async function deployFullV2(api, q, report, options) {
  deny(q?.qualificationOnly === false, 'QUALIFICATION_ONLY_CANNOT_DEPLOY');
  validateFullV2Build(options.fullV2Build, q);
  const assurance = fullV2RuntimeAudit();
  const { guard, waitFor, deploymentHistory, validateRender } = options;
  const now = options.now ?? Date.now;
  const pause = options.pause ?? (() => new Promise(resolve => setTimeout(resolve, 5000)));
  const render = api.fullV2;
  const servicePath = `/services/${m60Handoff.serviceId}`;
  const history = () => deploymentHistory(api, 'render');
  const view = async () => ({ serviceId: m60Handoff.serviceId, deployments: await history(),
    instances: await render.instances(), observedAt: new Date(now()).toISOString() });
  const configuration = async artifact => {
    const { service, blueprintPaused, envGroupFallbackAbsent, commissioningEvidenceAbsent, databaseVerified, settings } =
      await render.configuration();
    validateRender(service, Object.entries(settings).filter(([, value]) => value !== null).map(([key, value]) =>
      ({ envVar: { key, value } })), false, Object.fromEntries(Object.entries(heldSettings).filter(([, v]) => v !== null)
      .map(([key, value]) => [key, [key === fullV2Backend.selector ? artifact : value]])));
    verifyFullV2HeldConfiguration({ serviceId: service.id, databaseId: databaseVerified ? m60Handoff.databaseId : undefined,
      autoDeploy: service.autoDeployTrigger, preDeployCommand: service.serviceDetails?.envSpecificDetails?.preDeployCommand,
      blueprintPaused, envGroupFallbackAbsent, commissioningEvidenceAbsent, settings }, artifact);
  };
  const alias = async () => verifyFullV2Alias(await render.alias(), m60Handoff.productionId);
  const ready = async phase => {
    const pre = phase === 'before';
    const sha = pre ? receiverSourceSha : fullV2Source;
    verifyFullV2HeldHealth(await api.health(), pre ? 'M57-M60' : 'FullV2', sha);
    const result = pre ? await api.receiverReadiness(sha, receiverAssemblySha256) : await api.readiness(sha);
    if (pre) validateM60ReceiptStoreReadiness(result);
    else validateReadiness(result, sha);
    return objectDigest(result.body);
  };
  const observe = async (phase, id, first, beforeSql, rolloutCreatedAt) => {
    const pre = phase === 'before', sha = pre ? receiverSourceSha : fullV2Source;
    const fingerprint = checkedView(first, id, sha, rolloutCreatedAt);
    const locator = { deployId: id, instanceId: first.instances[0].id, serviceId: m60Handoff.serviceId,
      sourceSha: sha, readinessSha256: await ready(phase) };
    const earliest = now();
    report({ phase: `fullv2-waiting-${phase}`, ...locator, ...assurance, earliestObservedAt: new Date(earliest).toISOString(),
      ...(beforeSql ? { beforeObservationSha256: objectDigest(beforeSql) } : {}) });
    for (let attempts = 0; attempts < 96 && now() - earliest <= 8 * 60_000; attempts++) {
      const sql = await readFullV2SqlObservation(api, q, phase, locator, earliest, now());
      const current = await view();
      deny(checkedView(current, id, sha, rolloutCreatedAt) === fingerprint, 'FULLV2_SERVING_INSTANCE_CHANGED');
      if (sql) {
        validateFullV2Sql(sql.value, beforeSql);
        const sqlAt = time(sql.value.observedAt);
        deny(now() - sqlAt <= 120_000 && await ready(phase) === locator.readinessSha256, 'FULLV2_SQL_READINESS_WINDOW_INVALID');
        report({ phase: `fullv2-observed-${phase}`, ...locator, sqlEvidenceId: sql.id, sqlEvidenceSha256: objectDigest(sql.value) });
        return { sql: sql.value, fingerprint, sqlId: sql.id };
      }
      await pause();
    }
    throw new FullV2Denied('FULLV2_WITNESS_TIMEOUT_INSPECT_RELEASE_REPORT');
  };
  await guard();
  await configuration('M57-M60');
  await alias();
  const baseline = await view();
  deny(baseline.deployments.every(row => row.commit?.id !== fullV2Source), 'FULLV2_PRIOR_DEPLOYMENT_REQUIRES_RECONCILIATION');
  const before = await observe('before', m60ReceiverDeployId, baseline);
  const checkPre = async artifact => {
    await configuration(artifact);
    await alias();
    deny(await ready('before') === before.sql.readinessSha256 &&
      checkedView(await view(), m60ReceiverDeployId, receiverSourceSha) === before.fingerprint &&
      now() - time(before.sql.observedAt) <= 120_000, 'FULLV2_M60_BASELINE_CHANGED_BEFORE_DEPLOY');
  };
  await guard();
  await checkPre('M57-M60');
  report({ phase: 'fullv2-selector-requesting' });
  await render.setSelector();
  await checkPre('FullV2');
  report({ phase: 'fullv2-render-requesting' });
  const requestedAt = now(), target = await render.deploy();
  deny(deployIdPattern.test(target?.id ?? '') && !baseline.deployments.some(row => row.id === target.id) &&
    (target.commit === undefined || target.commit?.id === fullV2Source), 'FULLV2_DEPLOYMENT_ACKNOWLEDGEMENT_MISMATCH');
  report({ phase: 'fullv2-render-requested', renderDeployId: target.id });
  const rollout = await waitFor(async () => {
    const row = await api.render(`${servicePath}/deploys/${target.id}`);
    deny(row?.id === target.id && (row.commit?.id === fullV2Source || row.commit === undefined && pendingDeploys.has(row.status)),
      'FULLV2_DEPLOYMENT_IDENTITY_DRIFT');
    return row;
  }, row => row.status, 'live', pendingDeploys, options);
  deny(rollout.trigger === 'api' && requestedAt - 5000 <= time(rollout.createdAt) && time(rollout.createdAt) <= now() &&
    (target.createdAt === undefined || target.createdAt === rollout.createdAt), 'FULLV2_RENDER_ROLLOUT_PROVENANCE_MISMATCH');
  await configuration('FullV2');
  await alias();
  const running = await view();
  deny(running.deployments.some(row => row.id === m60ReceiverDeployId && row.status === 'deactivated'),
    'FULLV2_RECEIVER_NOT_DRAINED');
  const after = await observe('after', target.id, running, before.sql, rollout.createdAt);
  await configuration('FullV2');
  await alias();
  deny(await ready('after') === after.sql.readinessSha256 &&
    checkedView(await view(), target.id, fullV2Source, rollout.createdAt) === after.fingerprint, 'FULLV2_FINAL_READBACK_DRIFT');
  report({ phase: 'fullv2-backend-verified', renderDeployId: target.id, instanceId: running.instances[0].id,
    renderSha: fullV2Source, renderTrigger: rollout.trigger, renderCreatedAt: rollout.createdAt, ...assurance,
    sqlEvidenceId: after.sqlId, sqlEvidenceSha256: objectDigest(after.sql), frontendPromotionAuthorized: false });
}
