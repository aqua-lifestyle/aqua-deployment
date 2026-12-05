# AQGreen M57-M60 receiver deployment mode

`aqgreen-m57-m60-receiver-v1` extends the existing protected `deploy.yml`
workflow and release controller for the single approved application source
`a52af868e11e46e32fda4df5936e9f76682a1625`. The source pin was requalified
from `7b1884822d7fbef20f7c958ac06dfab9a149cc29`; the added M58-M60 command is
in the Migrator assembly, and an exact-archive build reproduced the existing
Web Host assembly digest below. It retains normal current-main
CI, merged-source provenance, mandatory security evidence, admission receipts,
release history, protected-main checks and single-flight serialization.
Receiver admission also reuses the existing authenticated reconciliation of
failed release `45373150714/1` and its two preceding successor attempts. The
proof carries those executions as failed historical facts only: it grants no
successful predecessor, continuation, replay, migration or deployment
authority. It leaves current provider state unverified, so the receiver's
pinned incumbent and live Render baseline checks must still pass before any
configuration write.

The evidence plan also retains successful full release `43429695806/1` as its
authenticated historical release baseline. That plan field is not the receiver's
current Render baseline and does not select the deployment to replace. The
receiver admission and execution paths validate this successful-release
descriptor together with the reconciled failure record, then independently
require the live Render deployment to match the receiver's pinned incumbent
`dep-dc3skenf3r2c739j7f00` at `3de9821abed8bc57d8f86401f123f911641b734a`.
Every receiver audit phase records both historical references separately from
the incumbent deployment fields, so an audit cannot reinterpret the historical
release as the current provider baseline.

The receiver build job consumes the authenticated immutable source archive,
builds the existing API Dockerfile with `AQUA_API_ARTIFACT=M57-M60` and records
the SHA-256 of the published `AqualLifeStyle.Web.Host.dll`; the approved digest
is `9a27b24803ec77894848d9733c113a9882bd4c6328256d4c29e81b57ec19df67`. The
committed M58–M60 SQL command is in the Migrator assembly, not the Web Host
assembly; a build from the exact receiver archive reproduced this host digest
while the Migrator contains `--aqgreen-m58-m60-sql` and its two target
environment-variable checks. The
credential-free admission job validates that identity before issuing its
purpose-bound receipt, and production validates it again. Receiver admission
uses the reconciled M57 history and pinned no-migration baseline rather than
the separate completed-M55 schema-first and legacy frontend-retention checks.
Those checks remain in the release modes for which they were defined. The
receiver build job has no GitHub evidence or provider credentials. The
production controller accepts only that mode, source and artifact identity.
It changes only the existing Render API service, through the existing Render
environment-variable API. It sets the
receiver selector and operational worker/financial holds, leaves Yoco signing
settings and receipt storage untouched, clears the Yoco cutover operator ID,
requires the Render pre-deploy command
to remain empty, and issues no migrator job or Vercel operation. The Vercel
credential is not passed to this mode.
Production credential validation requires Render only for this receiver path;
the existing full and frontend release modes still require both provider
credentials.

The only accepted incumbent is Render deployment `dep-dc3skenf3r2c739j7f00`
at revision `3de9821abed8bc57d8f86401f123f911641b734a`. Admission checks the
matching successful Render-created GitHub deployment record `8077727073` and
status `23198523948`. The baseline health response must identify `FullV2`, that
revision, healthy infrastructure, no recovery suspension, and
`paymentAvailability=Unavailable`. `Unavailable` is not treated as proof of a
financial hold; it is accepted only for this pinned incumbent. The baseline is
also bound into the audit to read-only M57 evidence `AQG-REC-45373150714-1` for
database `dpg-d9f0jne1a83c73d8m780-a`, including its identity, migration-history
and schema digests. The receiver rechecks the live migration count after it
starts.

The Render environment updates are staged values. They are not considered
effective until the receiver deployment is running. The controller then
requires healthy receiver status with `paymentAvailability=Held`, protected
OIDC readiness bound to the source revision and published assembly SHA-256,
migration count exactly 57, verified writable receipt storage and
`ReceiptOnly` restrictions. That readiness also validates the receiver's
runtime hold settings. The same API service drains the exact incumbent; success
requires it to be `deactivated` and no active Render deployment to remain.
Existing receipt rows are preserved and remain held for reconciliation; the
executor does not resolve or discard outstanding financial work.

A failed or uncertain configuration PUT, per-key GET readback, deployment,
health, readiness or drain stops the one attempt. The audit records each fixed
key's PUT intent, redacted HTTP outcome and GET result without recording values.
Acknowledgements for earlier keys remain in the durable audit if a later key
fails. There is no retry, rollback, migration, frontend operation or automatic
fallback. Any separately authorized fallback must first prove the receiver's
exact M57 compatibility; unknown schema state is a stop condition.

This workflow code does not execute a production deployment, change production
configuration, apply a database migration, deploy the frontend, activate
payments or import data. Those actions remain separately authorized.

## Exact reconciliation of receiver configuration attempt 46639602592/1

The original attempt remains failed, with individual write outcomes unknown. The
receiver history verifier binds the original audit, producing code and the complete
December 2 readback to one reconciliation. The verifier preserves the custodian's
original exact-head approval of PR #91, including its empty body and pre-merge
timestamp. It separately authenticates the custodian's post-merge GitHub comment
`7350113483` against the exact reconciliation, approved executor revision, Render
service and readback. The current executor revision still requires a protected merge.

Admission remains GitHub-only. Immediately before the first receiver write, the
protected execution checks the observed setting and deployment digests again.
The approved credential staging is a separate requirement: the staged URL must
match the replacement issued by Render for this database, with the original login
retained, no connection-string override and Blueprint sync paused. Only a boolean
binding result leaves the connection-string check. Drift stops the run.

## Unset operator ID and the rejected staging attempt

An absent `App__YocoCutover__OperatorUserId` grants no operator authority. Only
that setting uses a single-variable Render DELETE (204) followed by a GET proving
absence (404). The controller checks for environment-group fallback and paused
Blueprint sync before writing and again before deployment. Every other key keeps
the existing PUT and exact value readback. Missing acknowledgements or ambiguous
outcomes stop the attempt.

Run `46921319420/1` remains failed: two PUTs were acknowledged and read back,
the operator-ID PUT returned HTTP 400, and there was no deploy request. The
executor authenticates the retained audit and [custodian recovery attestation](https://github.com/aqua-lifestyle/aqua-deployment/pull/92#issuecomment-7351773308).
Unproven effects stay unknown; the verified recovery state is the same baseline
that the protected executor rechecks before its first write.

## Exact reconciliation of receiver health failure 46964921979/1

Run `46964921979/1` remains failed. Its authenticated audit records all 13
configuration acknowledgements and the failed Render deployment
`dep-dc8867qjnfac73e4a97g`, with no verified receiver or replacement-login use.
The independent custodian's [recovery attestation](https://github.com/aqua-lifestyle/aqua-deployment/pull/93#issuecomment-7360034117)
binds the runtime health exception and Save-only correction to the current
readback. The incumbent and the failed deployment remain separate records.

Before a new receiver write, the recovered path requires the complete deployment
history and staged settings to match, with all six commissioning evidence keys
absent, commissioning disabled, and the replacement database binding intact. It
rechecks that the operator key is already absent and records that no write was
needed. This recognition does not grant production authority.

## Verify the already-live receiver without deploying

`deploy.yml` mode `aqgreen-verify-live-receiver-v1` uses the existing baseline
job's `production-release` OIDC identity. It skips candidate build, release
admission and production. A separate approval to dispatch once is required.
Use protected `main`, attempt 1, `qualification_only=true`, `prospective_mode=none`,
application source `a52af868e11e46e32fda4df5936e9f76682a1625`, CI run `46833011083`
and CI attempt `1` to identify the receiver build being verified.

The check pins the latest successful application-repository Render App deployment
record and its exact link to `dep-dc8e6vk9v7es738tjs4g`, checks authenticated live
readiness and public payment Held health, then rechecks the Render App record.
GitHub Actions environment records in the executor repository are not Render
evidence. The custodian separately checks the sole live deployment in the Render
control plane before and after the run; the job receives no Render credentials.
Its `live-receiver-verification` artifact is an observation only and is not a
deployment receipt. No database-login revocation or migration authority is granted.

## Exact M60-to-FullV2 preflight

For application merge `103d9602fd92894ce805a879a3b8c4ed8f7be33a`, the same
verification-only mode accepts the exact application `main` push CI run and
attempt (`47223512921/1` for the recorded merge). It authenticates that merge and
its exact-head approval, the 60-migration custodian readback, and the prior failed
receiver workflow as separate facts. The live challenge requires the M57–M60
receiver's exact assembly, deployment identity, `ReceiptOnly`, a writable receipt
store, `Held`, and exactly 60 migrations. The older receiver-only source path
still requires M57.

The `aqua.m60-fullv2-preflight` artifact records the intended `FullV2` selector
and local Web Host SHA-256. With the exact receiver, M60, Vercel candidate
provenance and scoped recovery acceptance authenticated it reports
`PRE-DEPLOYMENT READY`; otherwise it is `BLOCKED`. It cannot issue an admission
receipt and has no provider write credentials. The historical GitHub CI job
inventory is checked here; fresh CI and mandatory security artifact verification
remain required by release admission. The failed receiver workflow is not adopted
as a successful predecessor.

The owner accepted the documented limitations of the existing native Render
recovery mechanisms for this exact handoff in
`governance/m60-fullv2-native-recovery-authority-20261205.json`. That scoped
record preserves `exactBuildRetention=NOT_VERIFIED`,
`cachedArtifactEligibility=NOT_VERIFIED`, `rebuildReproducibility=UNKNOWN` and
`recoveryTime=UNKNOWN`, sets `rollbackVerified=false`, and does not assert that
an artifact was retained. Controlled recovery remains, when separately
authorized, the exact approved M57-M60 receiver source rebuilt on the same
service, same M60 database, all holds and the existing frontend; no migration
or automatic fallback is added. A retained-pair readback is still preferred
when present.

For this exact backend handoff the owner accepted the runtime assurance standard
in `governance/m60-fullv2-runtime-assurance-authority-20261205.json`. It requires
authenticated source and build provenance, authenticated Render rollout and
protected held runtime checks, plus independent M60 and receipt continuity.
The serving-instance DLL checksum is **NOT_VERIFIED**. The local or CI build
hash is not cryptographic proof of running bytes. This decision does not grant
frontend authority; any subsequent Vercel operation still has its own gates.

### Write-blocked handoff sequence

`tools/deployment/m60-fullv2-handoff.mjs` checks the exact incumbent and models
the subsequent writes as audit intents against simulated acknowledgements. It
has no provider mutation client, deployment entry point, or authority to issue
an admission receipt. It does not replace the production controller's GitHub
security, release history or replay gates. The protected preflight reads only
the exact custodian's unedited, versioned provider readbacks on executor PR #96
and records missing inputs; the existing M55 and receiver paths are unchanged.

The two readback contracts are `aqua.m60-fullv2-preview-static-capture` and
`aqua.m60-fullv2-retained-rollback-readback`. Both bind `version: 1`, the exact
FullV2 `sourceSha`, and UTC `observedAt`. The Preview observation records exact
`deploymentId`, `origin`, static `path`, `httpStatus: 200`, `assetSha256`,
`compiledInputsSha256`, and `configurationEvidence` of
`compiled-literals-from-frozen-public-env-module`. Record hashes only after an
authenticated capture and literal comparison; do not publish the chunk, a
cookie, or an access token on GitHub. The rollback observation binds the exact
provider retention and held configuration readbacks to the receiver deployment,
its assembly, the M60 database, and the existing Vercel rollback target via
the `render` and `web` evidence fields. A dashboard link alone is not retention
evidence. If that readback is absent, this exact handoff may instead use the
scoped 2026-12-05 acceptance; that records an accepted limitation, not a verified
rollback, and adds no automatic rebuild or fallback.

For the one owner-approved sealed prebuilt output, the same independent
custodian may instead post an unedited `aqua.vercel-prebuilt-preview-receipt-v1`
receipt after verifying the complete sealed upload inventory, authenticated
upload/create transcript and provider READY readback. The verifier pins the
manifest, compiled input and asset hashes, exact project, team, unchanged
production baseline and receipt-bound Preview ID/host. Admission also matches
the authenticated deployment readback against that receipt. This evidence
does not substitute for verification of the distinct staged production build.

The historical combined handoff rehearsal remains write-blocked, with its own
stricter fixed-instance and frontend evidence. It checks these operations:

1. Admit the current `M57-M60` receiver, M60, receipt-only readiness, exact held
   configuration, existing Vercel production alias, rollback pair, Preview
   provenance and compiled inputs, and the exact application's fresh CI evidence.
2. Record selection of the single `AQUA_API_ARTIFACT=FullV2` key. Require the
   selector readback without configuration drift, before the intent to deploy
   the exact FullV2 commit to the same Render service. No migration is included.
3. Bind the acknowledged Render deployment to the unchanged sole instance and
   matching Web Host digest using authenticated observations before and after a
   fixed-instance read. Verify `Held`, no commissioning or payment capabilities,
   M60 receipt continuity, and the unchanged Vercel alias and rollback pair.
4. [Preview-to-Production promotion rebuilds with production inputs](https://vercel.com/docs/deployments/promoting-a-deployment#promote-a-deployment-from-preview-to-production).
   Use the provider's [staged production build without domain assignment](https://vercel.com/docs/cli/deploying-from-cli#deploying-a-staged-production-build)
   once separately authorized. Bind its new deployment ID to the approved
   file manifest and its own compiled public inputs; never promote the Preview
   ID. Recheck the Render instance, holds, and rollback pair before the intent
   to promote the staged ID. Verify the final alias and unchanged backend.

`REHEARSED` attests only to the simulated sequence. Actual release admission
requires all independent provider evidence and a protected execution binding.

### Held FullV2 backend operation (`aqgreen-fullv2-v1`)

The backend mode of `deploy.yml` requires an independently exact-head-approved
executor merge and a **separate, first-attempt owner dispatch** (`aqualifestyleclub`,
protected `main`). Supply `release_mode=aqgreen-fullv2-v1`,
`sha=103d9602fd92894ce805a879a3b8c4ed8f7be33a`, the fresh exact application
`ci_run_id` and `ci_run_attempt`, `qualification_only=false`, and
`prospective_mode=none`. A local build, this document, and a workflow merge do
not authorize that dispatch. Refreshing application CI may trigger the ordinary
automatic dispatcher; account for that before refreshing the source run.

For a protected, write-blocked admission use the same pinned FullV2 inputs
with `qualification_only=true`. Either `aqualifestyleclub` or `Xolani-M` may
start a first qualification attempt on protected executor `main`. The build
and authenticated GitHub admission run without provider credentials; production
is skipped. The receipt binds the qualification-only purpose and cannot be used
for a release. Live SQL and provider pre/post checks remain part of a separately
authorized release.

The production alias guard requires the pinned canonical alias and project
production target to agree, `READY` / `PROMOTED`, no active rolling release,
and a complete production deployment inventory with no conflicting or pending
rollout. `lastAliasRequest` is optional historical metadata; a reported
unsettled job still denies. GitHub admission recognizes only the authenticated
`47575947667/1` alias-guard failure and audit `15955783448` as a failed pre-write
stop. This record neither substitutes for live readback nor authorizes retry.

1. Build the exact source's `runtime` image without provider credentials and
   verify the approved Web Host DLL hash. GitHub-only admission authenticates the
   required CI report, the scoped M60 and recovery evidence, and the original
   receiver admission/audit through failed run `47027739582/1`. This checkpoint
   is not a successful release or a claim about current production.
2. The protected job checks the exact pinned receiver rollout, sole instance,
   service selector, held settings, database binding, health, M60 receipt
   readiness and unchanged frontend alias. It publishes the `fullv2-waiting-before`
   locator and requires an independent, current M60 and receipt-integrity SQL
   observation before any write.
3. Stage only `AQUA_API_ARTIFACT=FullV2` via Render's single-key `PUT`. Recheck
   the selector and incumbent, then `POST /v1/services/{serviceId}/deploys` with
   the exact FullV2 commit. Retain the acknowledgement and wait for that deploy
   to be uniquely live and newest, with the old receiver drained. Any missing,
   ambiguous or failed provider acknowledgement stops for readback; do not rerun
   this workflow or undo the selector automatically.
4. Recheck held settings, protected runtime readiness, health and the unchanged
   frontend alias. The `fullv2-waiting-after` locator requests the independent
   SQL continuity evidence. The last Render readback must still match the
   API-triggered rollout and instance. The `fullv2-backend-verified` audit
   records the build hash and the separately disclosed serving checksum status
   `NOT_VERIFIED`, with `rollbackVerified=false`. This mode cannot promote a
   frontend; the receipt has `frontendPromotionAuthorized=false`.

#### Independent SQL observations (no raw database or credential data)

While the production step is running, use the exact locator emitted in the live
workflow log. Post an unedited JSON comment to executor issue #96 for each
observation. The common fields are `releaseRunId` (string), `releaseRunAttempt`
(`1`), `executorSha`, `phase` (`before` or `after`), `deployId`, `instanceId`,
`serviceId`, `sourceSha`, `readinessSha256` copied from the locator, and
`observedAt` (UTC observation timestamp). The job brackets the measurement with
authenticated Render reads; it rejects instance drift, late evidence, and
duplicates. Each phase waits at most eight minutes; take and publish the SQL
snapshot near the deployment boundary. Do not edit or reuse a comment from a
different run.

- **Independent SQL custodian (`aqualifestyleclub`):** use contract
  `aqua.fullv2-sql-observation-v1`. Use the existing read-only SQL observation
  method to report `databaseId`, `catalogSha256`, `migrationCount` (`60`),
  `readOnlyTransaction` and `receiptIntegrityVerified` (both `true`), and
  `receiptsSha256`, `heldInboxSha256`, `paymentsSha256`, `cutoverSha256`. For
  `after`, also include the locator's `beforeObservationSha256`,
  `existingReceiptRowsUnchanged` and `existingHeldInboxRowsUnchanged` (both
  `true`), `interveningActivity` equal to `VERIFIED_HELD_RECEIPT_APPEND_ONLY`,
  and `interveningActivitySha256` (digest of the redacted reconciliation, which
  may record no activity). Compare the baseline rows and explain any legitimate
  held-receipt appends; payment and cutover digests must remain unchanged.

## Post-receiver M58-M60 one-off job

The receiver controller remains migration- and job-free. The M58-M60 step is a
separate, separately authorized Render one-off job created against the verified
receiver service. It must not be added to `deployReceiver` or to the receiver
release mode.

Preconditions are: the receiver is the single live deployment at
`a52af868e11e46e32fda4df5936e9f76682a1625`; its protected readiness reports
`M57-M60`, assembly
`9a27b24803ec77894848d9733c113a9882bd4c6328256d4c29e81b57ec19df67`, migration
count `57`, writable receipt storage and `ReceiptOnly`; the receiver's latest
successful build is that same source; the exact Render target host and database
have been independently approved; and the one-database operation, job spend and
execution are authorized.

The job inherits the receiver service's most recent successful build and all of
its configured environment variables, including `DATABASE_URL`. Render does not
accept per-job environment variables. Use the target variables in the command
prefix and do not write persistent service configuration for this job:

```text
/bin/sh -c 'AQGREEN_M58_M60_EXPECTED_HOST=<verified-host> AQGREEN_M58_M60_EXPECTED_DATABASE=aqualifestyle exec dotnet migrator/AqualLifeStyle.Migrator.dll --aqgreen-m58-m60-sql'
```

Do not provide a `planId`; the job inherits the receiver's Starter compute plan
and is billed per second for its duration. Render retains the job status and
logs. The job is one attempt only. A rejected or uncertain create, a
`failed`/`canceled`/unknown terminal status, a readiness response that is not
`Ready` with count `60`, or any target/schema error is a stop condition. Do not
retry, restart the receiver, deploy FullV2, run a rollback, or reinterpret a
partial schema as success without separate recovery authorization.

The command checks the configured PostgreSQL host and database against the
supplied values, opens the connection, and verifies `current_database()` plus a
non-null server address and port before applying the ordered M58-M60 migrations.
Each migration SQL is checked against its pinned digest and explicit transaction
before execution, and migration history is read back after each commit. The
command does not enumerate tenants or use the general Migrator path.

The protected readiness endpoint returns `appliedMigrationCount=60` after the
job. `validateReceiverReadiness` intentionally requires `57` for receiver
admission and must not be loosened for this readback; a separate post-job
validator or custodian readback is required before automation. The receiver
process is not restarted by the one-off job. Final FullV2 deployment and any
business or payment activation remain separately authorized.
