# Exact M65→M66 schema-first qualification

This extends the existing schema-first qualification job for the specific approved M66 release. It does not issue provider or database credentials or authorize a deployment.

The only accepted source is application merge `5d8db847150742423faafab9d30a944334ce4429`, its protected main-push CI `48599414634/1`, and a first executor attempt. The verifier authenticates that combined backend/frontend artifact and the predecessor backend artifact from `bbd06934a6b7c6ecf164eb2e39944d3bb70c0600` (`48572182437/1`). The UI commit includes the backend read projection that the switch requires; both artifacts bind the same M66 schema fingerprint.

The [forward SQL](../tools/deployment/sql/aqgreen-m65-m66/66.sql) preserves the EF Core 8.0.8 output bytes. Its SHA-256 is `955b2a9c8b31310793de02cb9fa0bb627037610eeeb9f2718865bad5b8c59e40`. The protected record binds those bytes, the migration definition, exact ordered M65 and M66 ledgers, and before/after schema fingerprints. The release custodian must independently review the exact executor PR head and merge it on protected main.

For the existing one-database SQL operator procedure, the protected `governance/aqgreen-m65-m66-readback.json` must come from the custodian's verified evidence. It binds the existing database/API identity, compatibility and coordinated cutover (including the receipt-only fence and exclusion of concurrent writers), isolated recovery rehearsal, operator and independent after-state observer, exact SQL outcome and restricted `CanInvite` grant. Do not add placeholder records. No database identity can be inferred from the schema fingerprint.

The M66 FullV2 host checks its ledger before starting, while the ordinary additive successor job starts the new host before it runs migrations. This qualification yields no deployment authority and does not enable that job for M66. Production continuation must use the authorized schema-first handoff with a verified provider baseline; the existing production job still rejects all qualification-only runs.
