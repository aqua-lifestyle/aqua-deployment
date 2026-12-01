import { readFileSync } from 'node:fs';
import { reconcileReceiverPriorHistory } from '../exact-schema-qualification.mjs';
import { validateFailedSuccessorRenderRecord, validateInterruptedSuccessorRecord } from '../historical-release-reconciliation.mjs';

const failedExecutorSha = 'd86ae6d326d5f3b4070b70140e216d6eb5b73f9c';
const archive = name => Buffer.from(readFileSync(new URL(`./${name}`, import.meta.url), 'utf8').trim(), 'base64');
const records = JSON.parse(readFileSync(new URL('./receiver-prior-release-readback.json', import.meta.url), 'utf8'));
const artifacts = new Map([
  ['14910512012', archive('receiver-prior-release-audit.zip.b64')],
  ['14909133666', archive('receiver-prior-release-admission.zip.b64')]
]);
const metadata = new Map([
  ['14910512012', { id: 14910512012, name: 'production-release-audit-45373150714-1', size_in_bytes: 2323,
    expired: false, digest: 'sha256:b8aa760b8d4f9f36c341bfd25150cdc1eba75aab4a8f8de58b50ec0b3a7f2c9d',
    workflow_run: { id: 45373150714, repository_id: 1423239668, head_repository_id: 1423239668,
      head_branch: 'main', head_sha: failedExecutorSha } }],
  ['14909133666', { id: 14909133666, name: 'verified-admission-45373150714-1', size_in_bytes: 4261,
    expired: false, digest: 'sha256:71db9ed31f22be78fe19e284a1b5c29b8ef56673b12040362f7c0c56c88cbab2',
    workflow_run: { id: 45373150714, repository_id: 1423239668, head_repository_id: 1423239668,
      head_branch: 'main', head_sha: failedExecutorSha } }]
]);

function executions() {
  const stage = validateInterruptedSuccessorRecord(), failed = validateFailedSuccessorRenderRecord();
  return [stage.originalRun, failed.run].map(pin => {
    const id = Number(pin.id), repo = { full_name: 'aqua-lifestyle/aqua-deployment' };
    return { attempt: 1, run: { id, run_number: pin.number, run_attempt: 1, head_sha: pin.executorSha,
      status: 'completed', conclusion: 'failure', created_at: pin.createdAt, actor: pin.actor,
      repository: repo, head_repository: repo, head_branch: 'main', event: 'workflow_dispatch',
      path: '.github/workflows/deploy.yml', name: 'Qualified production executor' },
    production: { id: Number(pin.productionJobId), run_id: id, run_attempt: 1, status: 'completed',
      conclusion: 'failure', name: 'Unattended recovery release', steps: [{ conclusion: 'failure',
        name: 'Revalidate policy, provenance, providers and recovery before automatic deployment' }] } };
  });
}

export async function authenticatedReceiverHistory(candidate) {
  const rows = [...executions(), { attempt: 1,
    run: { id: 45373150714, run_number: 90, run_attempt: 1, head_sha: failedExecutorSha,
      status: 'completed', conclusion: 'failure', created_at: '2026-11-24T10:16:08Z' },
    production: { id: 138373327199, run_id: 45373150714, run_attempt: 1, status: 'completed',
      conclusion: 'failure', name: 'Unattended recovery release', steps: [{ conclusion: 'failure',
        name: 'Revalidate policy, provenance, providers and recovery before automatic deployment' }] } }];
  const byId = new Map(rows.map(row => [String(row.run.id), row]));
  const api = {
    executor: async route => {
      if (route === '') return { id: 1423239668, full_name: 'aqua-lifestyle/aqua-deployment' };
      const artifactId = route.match(/^\/actions\/artifacts\/(\d+)$/)?.[1];
      if (artifactId && metadata.has(artifactId)) return metadata.get(artifactId);
      throw Error(`Unexpected executor route: ${route}`);
    },
    gh: async route => {
      if (route === '/issues/comments/7253417051') return records.comment;
      const match = route.match(/^\/contents\/.+\/(Program\.cs|MultiTenantMigrateExecuter\.cs|AqualLifeStyleMigratorModule\.cs)\?ref=58b18b2f5a76769a660c2ae834bd6e0c02263ebf$/);
      if (match) return records.migratorSources[match[1]];
      throw Error(`Unexpected application route: ${route}`);
    },
    artifact: async (owner, id) => {
      if (owner !== 'executor' || !artifacts.has(String(id))) throw Error('Unexpected artifact access');
      return artifacts.get(String(id));
    }
  };
  return reconcileReceiverPriorHistory(api, candidate, async id => byId.get(String(id)) ?? null,
    async (run, attempt) => ({ artifactId: '14910512012', runId: String(run.id), sha: run.head_sha }));
}
