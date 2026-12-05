import { appendFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { receiverSourceSha, receiverAssemblySha256, validateReceiverHealth, validateM60ReceiptStoreReadiness, validateReceiverReadiness } from './receiver-release.mjs';
import { protectedReceiverReadiness } from './runtime-readiness.mjs';
import { fullV2Source, fullV2PreflightRecord, verifyFullV2Inputs, m60ReceiverDeployId } from './m60-fullv2-preflight.mjs';
import { readHeldM60ProviderWitnesses } from './m60-fullv2-handoff.mjs';
import { qualify } from './release-control.mjs';

export const liveReceiverVerificationMode = 'aqgreen-verify-live-receiver-v1';
const executorRepo = 'aqua-lifestyle/aqua-deployment';
const sourceApi = 'https://api.github.com/repos/aqua-lifestyle/aqua-lifestyle';
const healthUrl = 'https://aqualifestyle-api.onrender.com/api/health';
const renderEnvironment = 'main - aqualifestyle-api';
const renderDeployId = m60ReceiverDeployId;
const githubDeploymentId = 8245736389, githubStatusId = 23800854157;
const renderUrl = `https://dashboard.render.com/web/srv-d9f0k8e1a83c73d8n1b0/deploys/${renderDeployId}`;
const latestUrl = `${sourceApi}/deployments?environment=${encodeURIComponent(renderEnvironment)}&per_page=1`;
const statusesUrl = `${sourceApi}/deployments/${githubDeploymentId}/statuses?per_page=1`;
const isSha = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
const isId = value => typeof value === 'string' && /^[1-9][0-9]*$/.test(value);
const custodian = value => value?.id === 307076734 && value.login === 'aqualifestyleclub';
const check = (ok, code) => { if (!ok) throw Error(code); };

function verifyContext(env) {
  const m60 = env.SOURCE_SHA === fullV2Source;
  check(env.GITHUB_ACTIONS === 'true' && env.GITHUB_REPOSITORY === executorRepo && env.GITHUB_REPOSITORY_ID === '1423239668' &&
    env.GITHUB_EVENT_NAME === 'workflow_dispatch' && env.GITHUB_REF === 'refs/heads/main' && env.GITHUB_REF_PROTECTED === 'true' &&
    env.GITHUB_WORKFLOW_REF === `${executorRepo}/.github/workflows/deploy.yml@refs/heads/main` &&
    isSha(env.GITHUB_SHA) && env.GITHUB_WORKFLOW_SHA === env.GITHUB_SHA && isId(env.GITHUB_RUN_ID) && env.GITHUB_RUN_ATTEMPT === '1' &&
    env.AQGREEN_RELEASE_MODE === liveReceiverVerificationMode && env.AQGREEN_QUALIFICATION_ONLY === 'true' &&
    env.AQGREEN_PROSPECTIVE_MODE === 'none' && (m60 ? isId(env.SOURCE_CI_RUN) && isId(env.SOURCE_CI_ATTEMPT) :
      env.SOURCE_SHA === receiverSourceSha && env.SOURCE_CI_RUN === '46833011083' && env.SOURCE_CI_ATTEMPT === '1'),
  'LIVE_RECEIVER_VERIFICATION_CONTEXT_DENIED');
  check(typeof env.AQGREEN_EVIDENCE_READ_TOKEN === 'string' && env.AQGREEN_EVIDENCE_READ_TOKEN.length > 0 &&
    !env.RENDER_API_KEY && !env.VERCEL_TOKEN && (!m60 || typeof env.GH_TOKEN === 'string' && env.GH_TOKEN.length > 0),
  'LIVE_RECEIVER_VERIFICATION_CREDENTIAL_SCOPE_INVALID');
  return m60;
}

function validateRenderDeployment(rows, statuses) {
  const deployment = rows?.[0], status = statuses?.[0];
  check(Array.isArray(rows) && rows.length === 1 && deployment?.id === githubDeploymentId && deployment.sha === receiverSourceSha &&
    deployment.ref === 'main' && deployment.task === 'deploy' && deployment.environment === renderEnvironment &&
    deployment.original_environment === renderEnvironment && deployment.production_environment === true &&
    deployment.transient_environment === false && deployment.created_at === '2026-12-03T03:35:26Z' &&
    deployment.performed_via_github_app?.id === 14658 && deployment.performed_via_github_app.slug === 'render' &&
    custodian(deployment.creator) && Array.isArray(statuses) && statuses.length === 1 && status?.id === githubStatusId &&
    status.state === 'success' && status.environment === renderEnvironment && status.target_url === renderUrl &&
    status.created_at === '2026-12-03T03:36:13Z' && custodian(status.creator), 'LIVE_RECEIVER_RENDER_EVIDENCE_MISMATCH');
}

export async function verifyLiveReceiver(env, fetcher = fetch) {
  const m60 = verifyContext(env);
  const readOnly = (url, options = {}) => {
    check((options.method ?? 'GET') === 'GET' && options.body === undefined && options.redirect === 'error',
      'LIVE_RECEIVER_GET_ONLY_REQUIRED');
    return fetcher(url, { ...options, method: 'GET' });
  };
  const readGithub = async (url, token = env.AQGREEN_EVIDENCE_READ_TOKEN) => {
    try {
      const r = await readOnly(url, { redirect: 'error', signal: AbortSignal.timeout(15000), headers: {
        Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28', 'Cache-Control': 'no-cache'
      } });
      check(r.status === 200, 'LIVE_RECEIVER_RENDER_EVIDENCE_UNAVAILABLE');
      return await r.json();
    } catch { throw Error('LIVE_RECEIVER_RENDER_EVIDENCE_UNAVAILABLE'); }
  };
  const verifyRender = async () => {
    const [deployment, statuses] = await Promise.all([readGithub(latestUrl), readGithub(statusesUrl)]);
    validateRenderDeployment(deployment, statuses);
  };
  const github = {
    gh: route => readGithub(sourceApi + route),
    executor: route => readGithub(`https://api.github.com/repos/${executorRepo}${route}`, env.GH_TOKEN)
  };
  const inputs = m60 ? await verifyFullV2Inputs(github, env.SOURCE_CI_RUN, qualify) : undefined;
  check(!m60 || String(inputs.source.ciRunAttempt) === env.SOURCE_CI_ATTEMPT, 'FULLV2_CI_ATTEMPT_MISMATCH');
  await verifyRender();
  const response = await protectedReceiverReadiness(env, receiverSourceSha, receiverAssemblySha256, readOnly);
  if (m60) validateM60ReceiptStoreReadiness(response);
  else validateReceiverReadiness(response, receiverSourceSha, receiverAssemblySha256);
  let health;
  try {
    const r = await readOnly(healthUrl, { redirect: 'error', signal: AbortSignal.timeout(15000), headers: { 'Cache-Control': 'no-store' } });
    health = validateReceiverHealth({ status: r.status, receiver: r.headers.get('x-aqua-yoco-receiver'),
      recovery: r.headers.get('x-aqua-recovery-suspended'), body: await r.json() }, receiverSourceSha);
  } catch { throw Error('LIVE_RECEIVER_HEALTH_FAILED'); }
  await verifyRender();
  const observation = {
    contract: 'aqua.live-receiver-verification', version: 1, mode: liveReceiverVerificationMode,
    verificationRunId: env.GITHUB_RUN_ID, verificationRunAttempt: 1, executorSha: env.GITHUB_SHA,
    observedAt: new Date().toISOString(), renderDeployId, githubDeploymentId, githubStatusId,
    deploymentEvidence: 'MATCHED_RENDER_GITHUB_APP_RECORD',
    readiness: response.body, health: { status: health.status, buildId: health.buildId, paymentAvailability: health.paymentAvailability }
  };
  if (!m60) return observation;
  const providerWitnesses = await readHeldM60ProviderWitnesses(github.executor);
  return { ...fullV2PreflightRecord(inputs, observation, providerWitnesses), providerWitnesses };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const evidence = await verifyLiveReceiver(process.env);
    writeFileSync(process.env.RECEIVER_VERIFICATION_OUTPUT, JSON.stringify(evidence, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    if (evidence.contract === 'aqua.m60-fullv2-preflight' && process.env.GITHUB_STEP_SUMMARY) {
      const detail = evidence.status === 'PRE-DEPLOYMENT READY'
        ? 'Receiver, M60, Vercel candidate and the scoped native-recovery limitation are authenticated. The serving-instance DLL checksum is NOT_VERIFIED. The scoped alternative requires authenticated rollout, protected Held runtime and independent M60 receipt continuity. No deployment or promotion is authorized.'
        : 'Receiver and M60 observation only; no release admission.';
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `FullV2 preflight: **${evidence.status}**. ${detail}\n`);
    }
  } catch (error) {
    // Never report a provider body, URL or token on error.
    const safe = /^(?:(?:LIVE_RECEIVER|FULLV2|CI)_[A-Z_]+|PROTECTED_RUNTIME_READINESS_FAILED|RECEIVER_READINESS_FAILED)$/;
    console.error(safe.test(error.message) ? error.message : 'LIVE_RECEIVER_VERIFICATION_FAILED');
    process.exitCode = 1;
  }
}
