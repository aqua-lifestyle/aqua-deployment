START TRANSACTION;

DROP INDEX "IX_AQGreenHistoricalTreeReviews_TenantId_ScopeId";

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD "CancellationEvidenceReference" character varying(128);

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD "CancellationReason" character varying(500);

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD "CancelledAt" timestamp with time zone;

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD "CancelledBy" bigint;

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD "PlacementCountAtOpen" bigint;

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD "ProtectedAt" timestamp with time zone;

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD "RosterDigest" character varying(64);

CREATE UNIQUE INDEX "IX_AQGreenHistoricalTreeReviews_TenantId_ScopeId" ON "AQGreenHistoricalTreeReviews" ("TenantId", "ScopeId") WHERE "CancelledAt" IS NULL;

CREATE UNIQUE INDEX "IX_AQGreenHistoricalTreeReviews_TenantId_ScopeId_EvidenceRefer~" ON "AQGreenHistoricalTreeReviews" ("TenantId", "ScopeId", "EvidenceReference");

ALTER TABLE "AQGreenHistoricalTreeReviews" ADD CONSTRAINT "CK_AQGHistory_Cancellation" CHECK (("PlacementCountAtOpen" IS NULL OR "PlacementCountAtOpen" > 0) AND ("ProtectedAt" IS NULL OR "ProtectedAt" >= "OpenedAt") AND (("CancelledAt" IS NULL AND "CancelledBy" IS NULL AND "CancellationReason" IS NULL AND "CancellationEvidenceReference" IS NULL) OR ("CancelledAt" IS NOT NULL AND "CancelledAt" >= "OpenedAt" AND "CancelledBy" IS NOT NULL AND "CancelledBy" > 0 AND "ClearedAt" IS NULL AND "ProtectedAt" IS NULL AND "PlacementCountAtOpen" IS NOT NULL AND "CancellationReason" IS NOT NULL AND length(trim("CancellationReason")) > 0 AND "CancellationEvidenceReference" IS NOT NULL AND length(trim("CancellationEvidenceReference")) > 0)));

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
               AND to_jsonb(NEW) - 'RosterDigest' = to_jsonb(OLD) - 'RosterDigest'
            THEN RETURN NEW; END IF;
            IF OLD."ProtectedAt" IS NULL AND NEW."ProtectedAt" IS NOT NULL
               AND to_jsonb(NEW) - 'ProtectedAt' = to_jsonb(OLD) - 'ProtectedAt'
            THEN RETURN NEW; END IF;
            IF OLD."RosterDigest" IS NOT NULL AND OLD."ProtectedAt" IS NOT NULL
               AND NEW."ClearedAt" IS NOT NULL AND NEW."ClearedAt" >= OLD."ProtectedAt"
               AND (to_jsonb(NEW) - 'ClearedBy' - 'ClearedAt') = (to_jsonb(OLD) - 'ClearedBy' - 'ClearedAt')
               AND (SELECT count(*) FROM public."AQGreenHistoricalMemberReferences" r
                    WHERE r."TenantId" = NEW."TenantId" AND r."ReviewId" = NEW."Id") = NEW."ExpectedMembers"
            THEN RETURN NEW; END IF;
            IF OLD."PlacementCountAtOpen" IS NOT NULL AND OLD."ProtectedAt" IS NULL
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
CREATE TRIGGER "TR_AQGHistoryReference_OpenOnly" BEFORE INSERT ON public."AQGreenHistoricalMemberReferences"
    FOR EACH ROW EXECUTE FUNCTION public."ProtectAQGreenHistoricalReview"();
ALTER TABLE public."AQGreenHistoricalMemberReferences" ENABLE ALWAYS TRIGGER "TR_AQGHistoryReference_OpenOnly";

INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
VALUES ('20261128142657_GuardAQGreenHistoricalReviewCancellation', '8.0.8');

COMMIT;

