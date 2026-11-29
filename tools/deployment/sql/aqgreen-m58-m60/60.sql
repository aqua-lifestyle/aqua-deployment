START TRANSACTION;

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD "ConflictProtectedAt" timestamp with time zone;

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD "RosterBindingReason" character varying(500);

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD "RosterBoundAt" timestamp with time zone;

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD "RosterBoundBy" bigint;

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD "VerifiedMemberCount" integer;

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD CONSTRAINT "CK_AQGHistory_RosterBinding" CHECK (("ConflictProtectedAt" IS NULL OR ("ConflictProtectedAt" >= "OpenedAt" AND "CancelledAt" IS NULL)) AND (("VerifiedMemberCount" IS NULL AND "RosterBoundBy" IS NULL AND "RosterBoundAt" IS NULL AND "RosterBindingReason" IS NULL) OR ("VerifiedMemberCount" IS NOT NULL AND "VerifiedMemberCount" BETWEEN 1 AND 1000 AND "RosterDigest" IS NOT NULL AND "RosterBoundBy" IS NOT NULL AND "RosterBoundBy" > 0 AND "RosterBoundAt" IS NOT NULL AND "RosterBoundAt" >= "OpenedAt" AND "RosterBindingReason" IS NOT NULL AND length(trim("RosterBindingReason")) > 0)));

CREATE OR REPLACE FUNCTION public."ProtectAQGreenHistoricalReview"() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $body$
BEGIN
    IF TG_OP = 'INSERT' AND TG_TABLE_NAME = 'AQGreenHistoricalMemberReferences' THEN
        PERFORM 1 FROM public."AQGreenHistoricalTreeReviews" r
            WHERE r."TenantId" = NEW."TenantId" AND r."Id" = NEW."ReviewId"
              AND r."CancelledAt" IS NULL AND r."ClearedAt" IS NULL FOR UPDATE;
        IF FOUND THEN RETURN NEW; END IF;
    ELSIF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'AQGreenHistoricalTreeReviews' THEN
        IF OLD."CancelledAt" IS NULL AND OLD."ClearedAt" IS NULL THEN
            IF OLD."RosterDigest" IS NULL AND NEW."RosterDigest" ~ '^[0-9a-f]{64}$'
               AND OLD."ProtectedAt" IS NULL AND NEW."VerifiedMemberCount" IS NOT NULL
AND (to_jsonb(NEW) - 'RosterDigest' - 'VerifiedMemberCount' - 'RosterBoundBy' - 'RosterBoundAt' - 'RosterBindingReason') =
    (to_jsonb(OLD) - 'RosterDigest' - 'VerifiedMemberCount' - 'RosterBoundBy' - 'RosterBoundAt' - 'RosterBindingReason')
AND NOT EXISTS (SELECT 1 FROM public."AQGreenHistoricalMemberReferences" r
    WHERE r."TenantId" = OLD."TenantId" AND r."ReviewId" = OLD."Id")
AND (OLD."PlacementCountAtOpen" IS NOT NULL OR NEW."VerifiedMemberCount" = OLD."ExpectedMembers")
AND (OLD."PlacementCountAtOpen" IS NULL OR (SELECT count(*) FROM public."AQGreenNetworkPlacements" p
    WHERE p."TenantId" = OLD."TenantId" AND p."PlacementTreeScopeId" = OLD."ScopeId") = OLD."PlacementCountAtOpen")
            THEN RETURN NEW; END IF;
            IF OLD."ConflictProtectedAt" IS NULL AND NEW."ConflictProtectedAt" IS NOT NULL
   AND to_jsonb(NEW) - 'ConflictProtectedAt' = to_jsonb(OLD) - 'ConflictProtectedAt'
THEN RETURN NEW; END IF;
            IF OLD."ProtectedAt" IS NULL AND NEW."ProtectedAt" IS NOT NULL
               AND to_jsonb(NEW) - 'ProtectedAt' = to_jsonb(OLD) - 'ProtectedAt'
            THEN RETURN NEW; END IF;
            IF OLD."RosterDigest" IS NOT NULL AND OLD."ProtectedAt" IS NOT NULL
               AND NEW."ClearedAt" IS NOT NULL AND NEW."ClearedAt" >= OLD."ProtectedAt"
               AND (to_jsonb(NEW) - 'ClearedBy' - 'ClearedAt') = (to_jsonb(OLD) - 'ClearedBy' - 'ClearedAt')
               AND (SELECT count(*) FROM public."AQGreenHistoricalMemberReferences" r
                    WHERE r."TenantId" = NEW."TenantId" AND r."ReviewId" = NEW."Id") = COALESCE(OLD."VerifiedMemberCount", OLD."ExpectedMembers")
            THEN RETURN NEW; END IF;
            IF OLD."PlacementCountAtOpen" IS NOT NULL AND OLD."ProtectedAt" IS NULL
               AND OLD."ConflictProtectedAt" IS NULL
               AND NEW."CancelledAt" IS NOT NULL AND NEW."CancellationEvidenceReference" <> OLD."EvidenceReference"
               AND (to_jsonb(NEW) - 'CancelledAt' - 'CancelledBy' - 'CancellationReason' - 'CancellationEvidenceReference') =
                   (to_jsonb(OLD) - 'CancelledAt' - 'CancelledBy' - 'CancellationReason' - 'CancellationEvidenceReference')
               AND NOT EXISTS (SELECT 1 FROM public."AQGreenHistoricalMemberReferences" r
                   WHERE r."TenantId" = OLD."TenantId" AND r."ReviewId" = OLD."Id")
               AND (SELECT count(*) FROM public."AQGreenNetworkPlacements" p
                   WHERE p."TenantId" = OLD."TenantId" AND p."PlacementTreeScopeId" = OLD."ScopeId") = OLD."PlacementCountAtOpen"
            THEN RETURN NEW; END IF;
        END IF;
    END IF;
    RAISE EXCEPTION 'Historical review evidence cannot be rewritten or released without its required checks';
END; $body$;

INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
VALUES ('20261128175927_BindVerifiedAQGreenHistoricalCounts', '8.0.8');

COMMIT;

