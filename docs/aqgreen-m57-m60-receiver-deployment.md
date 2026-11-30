# AQGreen M57-M60 receiver deployment mode

`aqgreen-m57-m60-receiver-v1` extends the existing protected `deploy.yml`
workflow and release controller for the single approved application source
`7b1884822d7fbef20f7c958ac06dfab9a149cc29`. It retains normal current-main
CI, merged-source provenance, mandatory security evidence, admission receipts,
release history, protected-main checks and single-flight serialization.

The receiver build job consumes the authenticated immutable source archive,
builds the existing API Dockerfile with `AQUA_API_ARTIFACT=M57-M60` and records
the SHA-256 of the published `AqualLifeStyle.Web.Host.dll`. It has no GitHub
evidence or provider credentials. The production controller accepts only that
mode, source and artifact identity. It changes only the existing Render API
service, through the existing Render environment-variable API. It sets the
receiver selector and operational worker/financial holds, leaves Yoco signing
settings and receipt storage untouched, requires the Render pre-deploy command
to remain empty, and issues no migrator job or Vercel operation. The Vercel
credential is not passed to this mode.

The controller requires healthy API status with `paymentAvailability=Held`,
protected OIDC readiness bound to the source revision and published assembly
SHA-256, migration count exactly 57, verified writable receipt storage and
`ReceiptOnly` restrictions. It also requires the exact prior Render deployment
to become `deactivated` and no active Render deployment to remain. A health,
readiness, configuration or drain failure stops with a fixed controller audit
code. A source or build failure prevents admission and leaves production skipped.
The mode does not automatically roll back. Any separately authorized fallback
must first prove the receiver's exact M57 compatibility; unknown schema state is
a stop condition.

This workflow code does not execute a production deployment, change production
configuration, apply a database migration, deploy the frontend, activate
payments or import data. Those actions remain separately authorized.
