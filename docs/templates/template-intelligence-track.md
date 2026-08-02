# Template intelligence implementation track

This is a separate internal system for turning the reference library into a small, governed set of structured template families. Reference artwork is never eligible as a customer asset or production creative.

## Systems audit

### Reused

- `assets` plus the asset-selection policy remain the source of approved customer media.
- `brand_content_classifications` provides the business-model and characteristic inputs for suitability rules.
- Creative strategy already supplies content pillar, creative format, evidence needs, and autopilot review behaviour.
- `CreativeTemplateDefinition`, the Sharp/SVG renderer, render QA, and Fabric editor remain the rendering and edit path.
- Internal-admin access is used for all reference-library and shortlist screens.

### Extended

- `template_references`, tags, clusters and rebuild candidates provide an internal-only reference workflow.
- `templates` and `template_slots` provide catalog and governance metadata for structured templates.
- Explainable clustering derives initial groups from reviewable family, layout and business-model metadata.
- Eligibility rules add business, asset-permission, evidence and autopilot gates before a qualified renderer can be selected.

### Not duplicated

- No reference image is copied into the customer asset library.
- The database catalog is not a second renderer. Renderer-executable layouts remain reviewed TypeScript definitions until a later, safe declarative layout engine is introduced.
- No automatic conversion of flattened art into production templates is attempted.

## Phase status

| Phase | Status | Deliverable |
| --- | --- | --- |
| T1 inventory | Migration deployed; import pending | Private reference catalog, tags, metadata importer and review screen |
| T2 clustering | Implemented, awaiting imported records | Deterministic cluster suggestions, anchor roles and rebuild candidate queue |
| T3 structured schema | Foundation deployed | Catalog/slot migration, family vocabulary and eligibility rules |
| T4 first family rebuilds | Partially implemented | Existing product showcase pilot is structured and editable; four further families remain |
| T5–T8 | Not started | Renderer variants, production selection wiring, safety expansion and family rollout |

## Safe deployment order

1. Deploy `202608020004_template_reference_library.sql` and `202608020005_structured_template_catalog.sql`. Completed 2026-08-02.
2. Run `scripts/import-template-references.ts --apply` with the Supabase service-role environment available.
3. Run `scripts/cluster-template-references.ts --apply`.
4. Review candidates at `/app/admin/template-shortlist`; approval only authorises a rebuild task, not customer use.
5. Implement and qualify the next template family through the existing renderer, QA and editor path.
