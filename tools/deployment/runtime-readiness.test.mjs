import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {fixture,source,previous,runnerEnv} from './fixtures/provider.mjs';
import {clients,targets,standingPolicy} from './release-control.mjs';
import {runtimeSettings,protectedReadiness,validateReadiness,readinessUrl} from './runtime-readiness.mjs';

const response=sha=>({status:200,body:{contract:'aqua.production-readiness',version:1,status:'Ready',buildId:sha,
  birdConfiguration:'StartupValidated',yocoConfiguration:'StartupValidated',profile:'normal-integrated',restrictedOperations:'ConfigurationHeld'}});

test('normal runtime permits required Bird/Yoco configuration without fetching their values',async()=>{
  const f=fixture(),reads=[],read=f.api.render;f.api.render=async(route,body)=>{if(!body)reads.push(route);return read(route,body);};
  await f.execute();assert.deepEqual(f.posts.map(x=>x.provider),['render','vercel']);
  assert.equal(standingPolicy.profile,'normal-integrated');assert.equal(standingPolicy.version,7);
  for(const route of reads.filter(x=>x.includes('/env-vars'))){const key=route.split('/env-vars/')[1];assert.ok(Object.hasOwn(runtimeSettings,key));}
  assert.ok(!reads.some(x=>/ApiKey|SecretKey|WebhookSecret|secret-files|env-vars\?/.test(x)));
});

test('bootstrap never asks the legacy API for the new endpoint and always checks it before Vercel',async()=>{
  const f=fixture(),events=[],render=f.api.render,vercel=f.api.vercel;
  f.api.render=async(route,body)=>{if(body)events.push('render');return render(route,body);};
  f.api.vercel=async(route,body)=>{if(body)events.push('vercel');return vercel(route,body);};
  f.api.readiness=async sha=>{assert.equal(sha,source);assert.equal(f.state.newRender?.status,'live');events.push('ready');return response(sha);};
  await f.execute();assert.deepEqual(events,['render','ready','ready','vercel','ready']);
});

test('missing, unauthorized, contradictory, wrong-revision or secret-bearing readiness stops before Vercel',async()=>{
  for(const mutate of [r=>r.status=404,r=>r.status=401,r=>r.body.buildId=previous,r=>r.body.birdConfiguration='Unavailable',
    r=>r.body.yocoConfiguration='Unavailable',r=>r.body.restrictedOperations='Unknown',r=>r.body.profile='recovery-only',
    r=>r.body.apiKey='secret-canary']){
    const f=fixture();f.api.readiness=async()=>{const r=response(source);mutate(r);return r;};
    await assert.rejects(f.execute());assert.deepEqual(f.posts.map(x=>x.provider),['render']);
  }
  const f=fixture();f.api.readiness=async()=>{throw Error('unavailable');};await assert.rejects(f.execute());
  assert.deepEqual(f.posts.map(x=>x.provider),['render']);
});

test('missing/changed normal flags and unsupported rollback provenance still stop before mutation',async()=>{
  for(const key of Object.keys(runtimeSettings)){const f=fixture();f.state.vars=f.state.vars.filter(x=>x.envVar.key!==key);
    await assert.rejects(f.execute());assert.equal(f.posts.length,0);}
  const f=fixture(),read=f.api.vercel;f.api.vercel=async(route,body)=>{const r=await read(route,body);if(route.endsWith('/dpl_EwGB3apX3P5JnU5KfG3rLzn21Kgf')){delete r.gitSource;r.id='dpl_Unidentified';r.meta={aqgreenSourceCommit:previous};}return r;};
  await assert.rejects(f.execute());assert.equal(f.posts.length,0);
});

test('Render environment enumeration, secret variables and files are denied before a network request',async()=>{
  let calls=0;const api=clients(runnerEnv(),async()=>{calls++;throw Error('must not fetch');});
  for(const route of [`/services/${targets.render.id}/env-vars?limit=100`,
    ...['Bird__ApiKey','Yoco__SecretKey','Yoco__WebhookSecret','DATABASE_URL'].map(k=>`/services/${targets.render.id}/env-vars/${k}`),
    `/services/${targets.render.id}/secret-files`])assert.throws(()=>api.render(route),/SECRET_BEARING_RENDER_READ_FORBIDDEN/);
  assert.equal(calls,0);
  assert.throws(()=>api.vercel(`/v10/projects/${targets.vercel.id}/env?decrypt=true`),/FRONTEND_SECRET_ENUMERATION_FORBIDDEN/);
  assert.equal(calls,0);
});

test('runtime credential names in frontend metadata deny before values are fetched or providers mutate',async()=>{
  const f=fixture(),read=f.api.vercel;let valueReads=0;
  f.state.publicVars.push({id:'forbidden',key:'NEXT_PUBLIC_YOCO_SECRET_KEY',target:['production'],type:'sensitive'});
  f.api.vercel=async(route,body)=>{if(route.startsWith('/v1/'))valueReads++;return read(route,body);};
  await assert.rejects(f.execute(),/RUNTIME_CREDENTIAL_IN_FRONTEND_CONFIGURATION/);
  assert.equal(valueReads,0);assert.equal(f.posts.length,0);
});

test('OIDC is requested for the fixed audience and never forwarded to GitHub, providers or a redirect',async()=>{
  const calls=[];const env={...runnerEnv(),GITHUB_EVENT_NAME:'workflow_dispatch',ACTIONS_ID_TOKEN_REQUEST_URL:'https://pipelines.actions.githubusercontent.com/fixture/token?api-version=2',ACTIONS_ID_TOKEN_REQUEST_TOKEN:'request-canary'};
  const fetcher=async(url,options)=>{calls.push({url,options});return calls.length===1?new Response(JSON.stringify({value:'oidc-canary'})):new Response(JSON.stringify(response(source).body));};
  validateReadiness(await protectedReadiness(env,source,fetcher),source);
  assert.equal(new URL(calls[0].url).searchParams.get('audience'),readinessUrl);
  assert.equal(calls[0].options.headers.Authorization,'Bearer request-canary');
  assert.equal(new URL(calls[1].url).origin,'https://aqualifestyle-api.onrender.com');
  assert.equal(calls[1].options.headers.Authorization,'Bearer oidc-canary');assert.ok(calls.every(x=>x.options.redirect==='error'));
  for(const changes of [{ACTIONS_ID_TOKEN_REQUEST_URL:'https://attacker.invalid/token'},
    {ACTIONS_ID_TOKEN_REQUEST_TOKEN:''},{GITHUB_REF:'refs/heads/feature/untrusted'}]){
    let requests=0;await assert.rejects(protectedReadiness({...env,...changes},source,async()=>{requests++;}));assert.equal(requests,0);
  }
  await assert.rejects(protectedReadiness(env,source,async()=>new Response('',{status:403})));
  assert.equal(env.RENDER_API_KEY,'synthetic-render-key'); // No provider credential enters either OIDC request.
  assert.ok(!JSON.stringify(calls).includes(env.RENDER_API_KEY));assert.ok(!JSON.stringify(calls).includes(env.VERCEL_TOKEN));
});

const nativeResponse=sha=>{const r=response(sha);r.body.version=2;r.body.d10Bindings={
  requiredAssemblyDigest:'1'.repeat(64),requiredRuntimeAssemblyDigest:'2'.repeat(64),
  currentConfigurationDigest:'3'.repeat(64),intendedConfigurationDigest:'4'.repeat(64),
  intendedEnvironmentId:'production-release',intendedBuildId:sha};return r;};

test('native version2 readiness records hash-only bindings in the full release audit',async()=>{
  const f=fixture();f.api.readiness=async sha=>nativeResponse(sha);
  await f.execute();const last=f.reports.at(-1);
  assert.equal(last.phase,'verified');assert.deepEqual(last.d10RuntimeBindings,nativeResponse(source).body.d10Bindings);
  assert.ok(f.reports.some(r=>r.phase==='provider-read'&&r.scope==='readiness-bindings'));
  assert.deepEqual(f.posts.map(p=>p.provider),['render','vercel']);
});

test('native readiness refuses missing, extra, zero, drifting or wrong-source bindings',async()=>{
  for(const edit of [r=>delete r.body.d10Bindings,r=>r.body.d10Bindings.extra='secret-canary',
    r=>r.body.d10Bindings.requiredAssemblyDigest='0'.repeat(64),r=>r.body.d10Bindings.intendedBuildId=previous,
    r=>r.body.d10Bindings.currentConfigurationDigest=r.body.d10Bindings.intendedConfigurationDigest,
    r=>r.body.version=3]){
    const f=fixture();f.api.readiness=async sha=>{const r=nativeResponse(sha);edit(r);return r;};
    await assert.rejects(f.execute());assert.equal(f.posts.some(p=>p.provider==='vercel'),false);
  }
  const f=fixture();let reads=0;f.api.readiness=async sha=>{const r=nativeResponse(sha);if(++reads>1)r.body.d10Bindings.requiredAssemblyDigest='5'.repeat(64);return r;};
  await assert.rejects(f.execute());assert.equal(f.posts.some(p=>p.provider==='vercel'),false);
});

test('private operator evidence names cannot appear in frontend project configuration',async()=>{
  for(const key of ['App__AQGreenV2__Commissioning__DecisionJsonBase64','App__AQGreenV2__Commissioning__VerifiedAuthorityJsonBase64',
    'App__AQGreenV2__Commissioning__CleanStartEvidenceJsonBase64','App__YocoCutover__ReconciliationJsonBase64']){
    const f=fixture();f.state.publicVars.push({id:'private-evidence',key,target:['production'],type:'sensitive'});
    await assert.rejects(f.execute(),/RUNTIME_CREDENTIAL_IN_FRONTEND_CONFIGURATION/);assert.equal(f.posts.length,0);
  }
});

test('OIDC stays within the protected baseline and provider release jobs',()=>{
  const workflow=readFileSync(new URL('../../.github/workflows/deploy.yml',import.meta.url),'utf8');
  const production=workflow.slice(workflow.indexOf('\n  production:'));
  const baseline=workflow.slice(workflow.indexOf('\n  baseline:'),workflow.indexOf('\n  admission:'));
  assert.match(baseline,/environment: production-release/);
  assert.match(baseline,/id-token: write/);
  const permissions=baseline.split('    permissions:\n')[1]?.split('    steps:\n')[0];
  assert.equal(permissions?.split('\n').map(line=>line.trim()).filter(Boolean).join('\n'),
    'actions: read\nchecks: read\ncontents: read\nid-token: write\nissues: read\npull-requests: read');
  assert.match(baseline,/AQGREEN_EVIDENCE_READ_TOKEN: \$\{\{ secrets\.AQGREEN_EVIDENCE_READ_TOKEN \}\}/);
  assert.match(baseline,/prospective_mode == 'capture-baseline'/);
  assert.match(baseline,/node tools\/deployment\/release-control\.mjs capture-baseline/);
  assert.match(baseline,/D10_RUNTIME_EVIDENCE_OUTPUT: \$\{\{ runner\.temp \}\}\/d10-runtime-evidence\.json/);
  const runtimeArtifact=baseline.slice(baseline.indexOf('Retain authenticated D10 runtime evidence independently'),
    baseline.indexOf('id: upload'));
  assert.match(runtimeArtifact,/if: always\(\)/);
  assert.match(runtimeArtifact,/name: d10-runtime-readiness-\$\{\{ inputs\.sha \}\}-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}/);
  assert.match(runtimeArtifact,/if-no-files-found: ignore/);
  assert.match(runtimeArtifact,/retention-days: 90/);
  assert.match(production,/id-token: write/);assert.match(production,/environment: production-release/);
  assert.match(production,/qualification_only == 'false'/);
  assert.match(production,/prospective_mode != 'capture-baseline'/);
  const candidate=workflow.slice(0,workflow.indexOf('\n  baseline:'));
  const admission=workflow.slice(workflow.indexOf('\n  admission:'),workflow.indexOf('\n  production:'));
  assert.doesNotMatch(candidate,/id-token: write/);
  assert.doesNotMatch(admission,/id-token: write/);
});
