START TRANSACTION;

ALTER TABLE "AQGreenRecruitmentAttributions" DROP CONSTRAINT "CK_AQGRecruitAttr_Kind";

ALTER TABLE "AQGreenRecruitmentAttributions" DROP CONSTRAINT "CK_AQGRecruitAttr_Source";

ALTER TABLE "AQGreenRecruitmentAttributions" DROP CONSTRAINT "CK_AQGRecruitAttr_SourceShape";

ALTER TABLE "AQGreenRecruitmentAttributionConfirmations" DROP CONSTRAINT "CK_AQGRecruitConfirm_Method";

CREATE TABLE "AQGreenHistoricalTreeReviews" (
    "Id" uuid NOT NULL,
    "TenantId" integer NOT NULL,
    "ScopeId" uuid NOT NULL,
    "EvidenceReference" character varying(128) NOT NULL,
    "ExpectedMembers" integer NOT NULL,
    "OpenedBy" bigint NOT NULL,
    "OpenedAt" timestamp with time zone NOT NULL,
    "ClearedBy" bigint,
    "ClearedAt" timestamp with time zone,
    CONSTRAINT "PK_AQGreenHistoricalTreeReviews" PRIMARY KEY ("Id"),
    CONSTRAINT "AK_AQGreenHistoricalTreeReviews_TenantId_Id" UNIQUE ("TenantId", "Id"),
    CONSTRAINT "CK_AQGHistory_Review" CHECK ("ExpectedMembers" BETWEEN 1 AND 1000 AND "OpenedBy" > 0 AND (("ClearedBy" IS NULL AND "ClearedAt" IS NULL) OR ("ClearedBy" IS NOT NULL AND "ClearedBy" > 0 AND "ClearedAt" IS NOT NULL AND "ClearedAt" >= "OpenedAt"))),
    CONSTRAINT "FK_AQGreenHistoricalTreeReviews_AQGreenPlacementTreeScopes_Ten~" FOREIGN KEY ("TenantId", "ScopeId") REFERENCES "AQGreenPlacementTreeScopes" ("TenantId", "Id") ON DELETE RESTRICT
);

CREATE TABLE "AQGreenHistoricalMemberReferences" (
    "Id" uuid NOT NULL,
    "TenantId" integer NOT NULL,
    "ReviewId" uuid NOT NULL,
    "ParticipantId" uuid NOT NULL,
    "OriginalReference" character varying(128) NOT NULL,
    "ReferenceKey" character varying(128) NOT NULL,
    CONSTRAINT "PK_AQGreenHistoricalMemberReferences" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_AQGreenHistoricalMemberReferences_AQGreenHistoricalTreeRevi~" FOREIGN KEY ("TenantId", "ReviewId") REFERENCES "AQGreenHistoricalTreeReviews" ("TenantId", "Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_AQGreenHistoricalMemberReferences_EntryParticipations_Tenan~" FOREIGN KEY ("TenantId", "ParticipantId") REFERENCES "EntryParticipations" ("TenantId", "Id") ON DELETE RESTRICT
);

ALTER TABLE "AQGreenRecruitmentAttributions" ADD CONSTRAINT "CK_AQGRecruitAttr_Kind" CHECK ("AttributionKind" IN (1, 2, 3));

ALTER TABLE "AQGreenRecruitmentAttributions" ADD CONSTRAINT "CK_AQGRecruitAttr_Source" CHECK ("AcquisitionSource" IN (1, 2, 3));

ALTER TABLE "AQGreenRecruitmentAttributions" ADD CONSTRAINT "CK_AQGRecruitAttr_SourceShape" CHECK (("AttributionKind" = 1 AND "AcquisitionSource" = 1 AND "CreditedSponsorParticipantId" IS NOT NULL AND "AssignmentReason" IS NULL) OR ("AttributionKind" = 2 AND "AcquisitionSource" = 2 AND "CreditedSponsorParticipantId" IS NULL AND "AttributedByUserId" IS NOT NULL AND "AssignmentReason" IS NOT NULL AND length(trim("AssignmentReason")) > 0) OR ("AttributionKind" = 3 AND "AcquisitionSource" = 3 AND "CreditedSponsorParticipantId" IS NULL AND "AttributedByUserId" IS NOT NULL AND "AssignmentReason" IS NOT NULL AND length(trim("AssignmentReason")) > 0));

ALTER TABLE "AQGreenRecruitmentAttributionConfirmations" ADD CONSTRAINT "CK_AQGRecruitConfirm_Method" CHECK ("ConfirmationMethod" IN (1, 2, 3));

CREATE UNIQUE INDEX "IX_AQGreenHistoricalMemberReferences_TenantId_ParticipantId" ON "AQGreenHistoricalMemberReferences" ("TenantId", "ParticipantId");

CREATE UNIQUE INDEX "IX_AQGreenHistoricalMemberReferences_TenantId_ReferenceKey" ON "AQGreenHistoricalMemberReferences" ("TenantId", "ReferenceKey");

CREATE INDEX "IX_AQGreenHistoricalMemberReferences_TenantId_ReviewId" ON "AQGreenHistoricalMemberReferences" ("TenantId", "ReviewId");

CREATE UNIQUE INDEX "IX_AQGreenHistoricalTreeReviews_TenantId_ScopeId" ON "AQGreenHistoricalTreeReviews" ("TenantId", "ScopeId");

CREATE FUNCTION public."ValidateAQGreenCompanyEvidence"() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $body$
BEGIN
    IF TG_TABLE_NAME = 'AQGreenRecruitmentAttributions' THEN
        IF NEW."AttributionKind" = 3 AND NOT EXISTS (
            SELECT 1 FROM public."EntryParticipations" AS p
            JOIN public."AQGreenNetworkPlacements" AS r ON r."TenantId" = p."TenantId"
            WHERE p."TenantId" = NEW."TenantId" AND p."Id" = NEW."ParticipantId"
              AND NOT p."IsDeleted" AND p."RecruiterCustomerId" IS NULL
              AND r."PlacementTreeScopeId" = NEW."SourceReferenceId" AND r."PlacementParentParticipantId" IS NULL)
        THEN RAISE EXCEPTION 'Company admission requires a same-Tenant tree, not a credited sponsor'; END IF;
    ELSE
        IF EXISTS (SELECT 1 FROM public."AQGreenRecruitmentAttributions" a
                   WHERE a."TenantId" = NEW."TenantId" AND a."Id" = NEW."AttributionId" AND a."AttributionKind" = 3)
           OR NEW."ConfirmationMethod" = 3 THEN
            IF NOT EXISTS (
                SELECT 1 FROM public."AQGreenRecruitmentAttributions" a
                JOIN public."EntryParticipations" p ON p."Id" = a."ParticipantId" AND p."TenantId" = a."TenantId"
                JOIN public."Customers" c ON c."Id" = p."CustomerId" AND c."TenantId" = p."TenantId"
                WHERE a."TenantId" = NEW."TenantId" AND a."Id" = NEW."AttributionId"
                  AND a."AttributionKind" = 3 AND NEW."ConfirmationMethod" = 3 AND NOT p."IsDeleted" AND NOT c."IsDeleted"
                  AND c."UserId" = NEW."ConfirmedByUserId" AND a."SourceReferenceId" = NEW."EvidenceReferenceId")
            THEN RAISE EXCEPTION 'Company consent must bind the member and recorded tree'; END IF;
        END IF;
    END IF;
    RETURN NEW;
END; $body$;
CREATE TRIGGER "TR_AQGCompanyAttribution" BEFORE INSERT ON public."AQGreenRecruitmentAttributions"
    FOR EACH ROW EXECUTE FUNCTION public."ValidateAQGreenCompanyEvidence"();
CREATE TRIGGER "TR_AQGCompanyConsent" BEFORE INSERT ON public."AQGreenRecruitmentAttributionConfirmations"
    FOR EACH ROW EXECUTE FUNCTION public."ValidateAQGreenCompanyEvidence"();
ALTER TABLE public."AQGreenRecruitmentAttributions" ENABLE ALWAYS TRIGGER "TR_AQGCompanyAttribution";
ALTER TABLE public."AQGreenRecruitmentAttributionConfirmations" ENABLE ALWAYS TRIGGER "TR_AQGCompanyConsent";

CREATE FUNCTION public."ProtectAQGreenHistoricalReview"() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $body$
BEGIN
    IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'AQGreenHistoricalTreeReviews' THEN
        IF OLD."ClearedAt" IS NULL AND NEW."ClearedAt" IS NOT NULL
            AND (to_jsonb(NEW) - 'ClearedBy' - 'ClearedAt') = (to_jsonb(OLD) - 'ClearedBy' - 'ClearedAt')
            AND (SELECT count(*) FROM public."AQGreenHistoricalMemberReferences" r
                WHERE r."TenantId" = NEW."TenantId" AND r."ReviewId" = NEW."Id") = NEW."ExpectedMembers"
        THEN RETURN NEW; END IF;
    END IF;
    RAISE EXCEPTION 'Historical review evidence can only be cleared once, with a complete roster';
END; $body$;
CREATE TRIGGER "TR_AQGHistoryReview_Protect" BEFORE UPDATE OR DELETE ON public."AQGreenHistoricalTreeReviews"
    FOR EACH ROW EXECUTE FUNCTION public."ProtectAQGreenHistoricalReview"();
CREATE TRIGGER "TR_AQGHistoryReference_Protect" BEFORE UPDATE OR DELETE ON public."AQGreenHistoricalMemberReferences"
    FOR EACH ROW EXECUTE FUNCTION public."ProtectAQGreenHistoricalReview"();
CREATE TRIGGER "TR_AQGHistoryReview_NoTruncate" BEFORE TRUNCATE ON public."AQGreenHistoricalTreeReviews"
    FOR EACH STATEMENT EXECUTE FUNCTION public."ProtectAQGreenHistoricalReview"();
CREATE TRIGGER "TR_AQGHistoryReference_NoTruncate" BEFORE TRUNCATE ON public."AQGreenHistoricalMemberReferences"
    FOR EACH STATEMENT EXECUTE FUNCTION public."ProtectAQGreenHistoricalReview"();
ALTER TABLE public."AQGreenHistoricalTreeReviews" ENABLE ALWAYS TRIGGER "TR_AQGHistoryReview_Protect";
ALTER TABLE public."AQGreenHistoricalTreeReviews" ENABLE ALWAYS TRIGGER "TR_AQGHistoryReview_NoTruncate";
ALTER TABLE public."AQGreenHistoricalMemberReferences" ENABLE ALWAYS TRIGGER "TR_AQGHistoryReference_Protect";
ALTER TABLE public."AQGreenHistoricalMemberReferences" ENABLE ALWAYS TRIGGER "TR_AQGHistoryReference_NoTruncate";

INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
VALUES ('20261128123707_AddAQGreenAdministratorAdmission', '8.0.8');

COMMIT;

