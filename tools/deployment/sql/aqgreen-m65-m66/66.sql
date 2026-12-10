START TRANSACTION;

ALTER TABLE "AQGreenPlacementTreeScopes" ADD "CanInvite" boolean NOT NULL DEFAULT FALSE;

DROP TRIGGER "TR_AQGreenPlacementTreeScopes_AppendOnly" ON public."AQGreenPlacementTreeScopes";
CREATE TRIGGER "TR_AQGreenPlacementTreeScopes_AppendOnly"
BEFORE DELETE ON public."AQGreenPlacementTreeScopes" FOR EACH ROW
EXECUTE FUNCTION public."PreventAQGreenPlacementTopologyMutation"();
CREATE TRIGGER "TR_AQGreenPlacementTreeScopes_ImmutableIdentity"
BEFORE UPDATE ON public."AQGreenPlacementTreeScopes" FOR EACH ROW
WHEN ((to_jsonb(OLD) - 'CanInvite') IS DISTINCT FROM (to_jsonb(NEW) - 'CanInvite'))
EXECUTE FUNCTION public."PreventAQGreenPlacementTopologyMutation"();

INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
VALUES ('20261210113000_AddAQGreenHistoricalCanInvite', '8.0.8');

COMMIT;

