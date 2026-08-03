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
| T1 inventory | Complete | 952 private references, thumbnails, and automated tags imported |
| T2 clustering | Complete | 25 deterministic clusters and 16 internal rebuild candidates |
| T3 structured schema | Complete | Catalog/slot migrations, family vocabulary and eligibility rules deployed |
| T4 family rebuilds | Complete | Five renderer-backed editable families: product showcase, benefit checklist, menu/product feature, seasonal callout, and offer callout |
| T5–T8 | Complete for manual production | Square/portrait variants, production selection wiring, editor QA, catalog slots, and approved manual release set |

## Safe deployment order

1. Deploy `202608020004_template_reference_library.sql` and `202608020005_structured_template_catalog.sql`. Completed 2026-08-02.
2. Run `scripts/import-template-references.ts --apply` with the Supabase service-role environment available.
3. Run `scripts/cluster-template-references.ts --apply`.
4. Review candidates at `/app/admin/template-shortlist`; approval only authorises a rebuild task, not customer use.
5. Implement and qualify the release families through the existing renderer, QA and editor path. Completed 2026-08-03.

## Production release status

- The five rebuilt families are available to the production planner only after code qualification.
- Each has an approved catalog record and structured editable slots.
- Reference artwork remains private and cannot be selected as customer media.
- Autopilot remains disabled for this release set; the templates are approved for manual production workflows while automated evidence policy is expanded independently.
