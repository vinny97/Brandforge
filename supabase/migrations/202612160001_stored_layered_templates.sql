-- Seed 5 ready-to-use, data-driven layered templates into public.templates and public.template_slots.
-- Each template renders via Sharp (sharp-svg-v2 / stored_layered) at $0 external API cost
-- and opens as a fully editable multi-layer document in Brandforge's Fabric.js editor.

insert into public.templates (
  template_key, name, family, version, status, description,
  supported_channels, supported_formats, supported_pillars,
  layout_engine, renderer_key, risk_level, autopilot_eligible,
  supports_brand_colors, supports_logo, min_assets, max_assets,
  slot_schema, render_schema
) values (
  'editorial-hero-card', 'Editorial Hero Card', 'editorial-hero', 1, 'APPROVED', 'Full-bleed photo with a dark readability scrim, eyebrow badge, bold headline, supporting copy, and CTA pill.',
  ARRAY['INSTAGRAM', 'FACEBOOK', 'LINKEDIN']::text[], ARRAY['INSTAGRAM_PORTRAIT', 'INSTAGRAM_SQUARE', 'INSTAGRAM_STORY']::text[], ARRAY['PRODUCT', 'STORY', 'LIFESTYLE']::text[],
  'SHARP_SVG', 'stored_layered', 'LOW', true,
  true, true, 1, 1,
  '{"primaryPhoto":{"type":"IMAGE","required":true},"logo":{"type":"LOGO","required":false},"badge":{"type":"BADGE","required":false},"headline":{"type":"TEXT","required":true},"supportingText":{"type":"TEXT","required":false},"cta":{"type":"CALLOUT","required":true}}'::jsonb, '{"schemaVersion":1,"rendererKey":"stored_layered","variant":"NIGHT","safeMarginRatio":0.05,"layers":[{"kind":"SHAPE","elementKey":"canvasBackground","name":"Canvas background","semanticRole":"BACKGROUND","rect":{"x":0,"y":0,"width":1,"height":1},"shapeType":"RECTANGLE","fillColourToken":"brand.background","strokeWidth":0,"opacity":1,"cornerRadius":0,"editable":false},{"kind":"IMAGE","elementKey":"heroPhoto","name":"Hero photo","semanticRole":"PRODUCT_IMAGE","slot":"primaryPhoto","rect":{"x":0,"y":0,"width":1,"height":1},"fit":"COVER","clipShape":"RECTANGLE","opacity":1,"required":true},{"kind":"SHAPE","elementKey":"bottomScrim","name":"Bottom readability scrim","semanticRole":"SHAPE","rect":{"x":0,"y":0.48,"width":1,"height":0.52},"shapeType":"RECTANGLE","fillColourToken":"brand.background","strokeWidth":0,"opacity":0.78,"cornerRadius":0,"editable":false},{"kind":"TEXT","elementKey":"brandWordmark","name":"Brand name","semanticRole":"LOGO","slot":"brandName","rect":{"x":0.07,"y":0.06,"width":0.5,"height":0.05},"fontSizeRatio":0.028,"minFontSizeRatio":0.02,"weight":700,"lineHeight":1.15,"letterSpacing":1.5,"alignment":"LEFT","verticalAlignment":"TOP","maximumLines":1,"colourToken":"fixed.white","required":false,"hideable":true},{"kind":"IMAGE","elementKey":"brandLogo","name":"Brand logo","semanticRole":"LOGO","slot":"logo","rect":{"x":0.72,"y":0.055,"width":0.21,"height":0.07},"fit":"CONTAIN","clipShape":"RECTANGLE","opacity":1,"required":false},{"kind":"TEXT","elementKey":"eyebrowBadge","name":"Eyebrow badge","semanticRole":"BADGE","slot":"badge","rect":{"x":0.07,"y":0.53,"width":0.36,"height":0.048},"fontSizeRatio":0.022,"minFontSizeRatio":0.016,"weight":700,"lineHeight":1.1,"letterSpacing":1,"alignment":"CENTER","verticalAlignment":"CENTER","maximumLines":1,"colourToken":"brand.background","backgroundColourToken":"brand.accent","required":false,"hideable":true,"defaultText":"FEATURED"},{"kind":"TEXT","elementKey":"headline","name":"Headline","semanticRole":"HEADLINE","slot":"headline","rect":{"x":0.07,"y":0.6,"width":0.86,"height":0.16},"fontSizeRatio":0.062,"minFontSizeRatio":0.036,"weight":700,"lineHeight":1.12,"letterSpacing":0,"alignment":"LEFT","verticalAlignment":"TOP","maximumLines":3,"colourToken":"fixed.white","required":true,"hideable":false},{"kind":"TEXT","elementKey":"supportingText","name":"Supporting copy","semanticRole":"BODY_TEXT","slot":"supportingText","rect":{"x":0.07,"y":0.77,"width":0.84,"height":0.085},"fontSizeRatio":0.028,"minFontSizeRatio":0.02,"weight":400,"lineHeight":1.3,"letterSpacing":0,"alignment":"LEFT","verticalAlignment":"TOP","maximumLines":2,"colourToken":"brand.foreground","required":false,"hideable":true},{"kind":"TEXT","elementKey":"cta","name":"Call to action","semanticRole":"CTA","slot":"cta","rect":{"x":0.07,"y":0.875,"width":0.44,"height":0.062},"fontSizeRatio":0.026,"minFontSizeRatio":0.018,"weight":700,"lineHeight":1.1,"letterSpacing":0.5,"alignment":"CENTER","verticalAlignment":"CENTER","maximumLines":1,"colourToken":"fixed.white","backgroundColourToken":"brand.primary","required":true,"hideable":true,"defaultText":"Learn more"}]}'::jsonb
) on conflict (template_key) do update set
  name = excluded.name,
  family = excluded.family,
  version = excluded.version,
  status = excluded.status,
  description = excluded.description,
  supported_channels = excluded.supported_channels,
  supported_formats = excluded.supported_formats,
  supported_pillars = excluded.supported_pillars,
  layout_engine = excluded.layout_engine,
  renderer_key = excluded.renderer_key,
  autopilot_eligible = excluded.autopilot_eligible,
  supports_logo = excluded.supports_logo,
  min_assets = excluded.min_assets,
  max_assets = excluded.max_assets,
  slot_schema = excluded.slot_schema,
  render_schema = excluded.render_schema,
  updated_at = now();

insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'primaryPhoto', 'IMAGE', true
from public.templates where template_key = 'editorial-hero-card'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'logo', 'LOGO', false
from public.templates where template_key = 'editorial-hero-card'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'badge', 'BADGE', false
from public.templates where template_key = 'editorial-hero-card'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'headline', 'TEXT', true
from public.templates where template_key = 'editorial-hero-card'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'supportingText', 'TEXT', false
from public.templates where template_key = 'editorial-hero-card'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'cta', 'CALLOUT', true
from public.templates where template_key = 'editorial-hero-card'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();

insert into public.templates (
  template_key, name, family, version, status, description,
  supported_channels, supported_formats, supported_pillars,
  layout_engine, renderer_key, risk_level, autopilot_eligible,
  supports_brand_colors, supports_logo, min_assets, max_assets,
  slot_schema, render_schema
) values (
  'split-product-showcase', 'Split Product Showcase', 'product-showcase', 1, 'APPROVED', 'Crisp rounded product photo in the upper frame paired with a clean branded copy panel and CTA below.',
  ARRAY['INSTAGRAM', 'FACEBOOK', 'LINKEDIN']::text[], ARRAY['INSTAGRAM_PORTRAIT', 'INSTAGRAM_SQUARE', 'INSTAGRAM_STORY']::text[], ARRAY['PRODUCT', 'OFFER', 'EDUCATION']::text[],
  'SHARP_SVG', 'stored_layered', 'LOW', true,
  true, true, 1, 1,
  '{"primaryPhoto":{"type":"IMAGE","required":true},"logo":{"type":"LOGO","required":false},"headline":{"type":"TEXT","required":true},"supportingText":{"type":"TEXT","required":false},"cta":{"type":"CALLOUT","required":true}}'::jsonb, '{"schemaVersion":1,"rendererKey":"stored_layered","variant":"WARM","safeMarginRatio":0.05,"layers":[{"kind":"SHAPE","elementKey":"canvasBackground","name":"Canvas background","semanticRole":"BACKGROUND","rect":{"x":0,"y":0,"width":1,"height":1},"shapeType":"RECTANGLE","fillColourToken":"brand.foreground","strokeWidth":0,"opacity":1,"cornerRadius":0,"editable":false},{"kind":"IMAGE","elementKey":"productPhoto","name":"Product photo","semanticRole":"PRODUCT_IMAGE","slot":"primaryPhoto","rect":{"x":0.06,"y":0.06,"width":0.88,"height":0.5},"fit":"COVER","clipShape":"ROUNDED_RECTANGLE","opacity":1,"required":true},{"kind":"SHAPE","elementKey":"accentDivider","name":"Accent divider","semanticRole":"DECORATION","rect":{"x":0.07,"y":0.6,"width":0.16,"height":0.008},"shapeType":"RECTANGLE","fillColourToken":"brand.primary","strokeWidth":0,"opacity":1,"cornerRadius":4,"editable":true},{"kind":"TEXT","elementKey":"brandWordmark","name":"Brand name","semanticRole":"LOGO","slot":"brandName","rect":{"x":0.52,"y":0.585,"width":0.41,"height":0.04},"fontSizeRatio":0.023,"minFontSizeRatio":0.017,"weight":700,"lineHeight":1.15,"letterSpacing":1.2,"alignment":"RIGHT","verticalAlignment":"TOP","maximumLines":1,"colourToken":"brand.primary","required":false,"hideable":true},{"kind":"IMAGE","elementKey":"brandLogo","name":"Brand logo","semanticRole":"LOGO","slot":"logo","rect":{"x":0.72,"y":0.875,"width":0.21,"height":0.065},"fit":"CONTAIN","clipShape":"RECTANGLE","opacity":1,"required":false},{"kind":"TEXT","elementKey":"headline","name":"Headline","semanticRole":"HEADLINE","slot":"headline","rect":{"x":0.07,"y":0.635,"width":0.86,"height":0.13},"fontSizeRatio":0.054,"minFontSizeRatio":0.032,"weight":700,"lineHeight":1.14,"letterSpacing":0,"alignment":"LEFT","verticalAlignment":"TOP","maximumLines":2,"colourToken":"brand.background","required":true,"hideable":false},{"kind":"TEXT","elementKey":"supportingText","name":"Supporting copy","semanticRole":"BODY_TEXT","slot":"supportingText","rect":{"x":0.07,"y":0.775,"width":0.84,"height":0.08},"fontSizeRatio":0.027,"minFontSizeRatio":0.019,"weight":400,"lineHeight":1.3,"letterSpacing":0,"alignment":"LEFT","verticalAlignment":"TOP","maximumLines":2,"colourToken":"brand.background","required":false,"hideable":true},{"kind":"TEXT","elementKey":"cta","name":"Call to action","semanticRole":"CTA","slot":"cta","rect":{"x":0.07,"y":0.875,"width":0.44,"height":0.062},"fontSizeRatio":0.026,"minFontSizeRatio":0.018,"weight":700,"lineHeight":1.1,"letterSpacing":0.5,"alignment":"CENTER","verticalAlignment":"CENTER","maximumLines":1,"colourToken":"fixed.white","backgroundColourToken":"brand.primary","required":true,"hideable":true,"defaultText":"Shop now"}]}'::jsonb
) on conflict (template_key) do update set
  name = excluded.name,
  family = excluded.family,
  version = excluded.version,
  status = excluded.status,
  description = excluded.description,
  supported_channels = excluded.supported_channels,
  supported_formats = excluded.supported_formats,
  supported_pillars = excluded.supported_pillars,
  layout_engine = excluded.layout_engine,
  renderer_key = excluded.renderer_key,
  autopilot_eligible = excluded.autopilot_eligible,
  supports_logo = excluded.supports_logo,
  min_assets = excluded.min_assets,
  max_assets = excluded.max_assets,
  slot_schema = excluded.slot_schema,
  render_schema = excluded.render_schema,
  updated_at = now();

insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'primaryPhoto', 'IMAGE', true
from public.templates where template_key = 'split-product-showcase'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'logo', 'LOGO', false
from public.templates where template_key = 'split-product-showcase'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'headline', 'TEXT', true
from public.templates where template_key = 'split-product-showcase'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'supportingText', 'TEXT', false
from public.templates where template_key = 'split-product-showcase'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'cta', 'CALLOUT', true
from public.templates where template_key = 'split-product-showcase'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();

insert into public.templates (
  template_key, name, family, version, status, description,
  supported_channels, supported_formats, supported_pillars,
  layout_engine, renderer_key, risk_level, autopilot_eligible,
  supports_brand_colors, supports_logo, min_assets, max_assets,
  slot_schema, render_schema
) values (
  'bold-promo-offer', 'Bold Promo & Offer', 'promo-offer', 1, 'APPROVED', 'High-contrast promotional announcement with brand-primary backdrop, offer badge, oversized headline, and white CTA button. Works with or without a photo.',
  ARRAY['INSTAGRAM', 'FACEBOOK', 'LINKEDIN']::text[], ARRAY['INSTAGRAM_PORTRAIT', 'INSTAGRAM_SQUARE', 'INSTAGRAM_STORY', 'FACEBOOK_LANDSCAPE']::text[], ARRAY['OFFER', 'ANNOUNCEMENT', 'PROMO']::text[],
  'SHARP_SVG', 'stored_layered', 'LOW', true,
  true, true, 0, 1,
  '{"badge":{"type":"BADGE","required":false},"headline":{"type":"TEXT","required":true},"supportingText":{"type":"TEXT","required":false},"cta":{"type":"CALLOUT","required":true},"logo":{"type":"LOGO","required":false}}'::jsonb, '{"schemaVersion":1,"rendererKey":"stored_layered","variant":"NIGHT","safeMarginRatio":0.05,"layers":[{"kind":"SHAPE","elementKey":"canvasBackground","name":"Canvas background","semanticRole":"BACKGROUND","rect":{"x":0,"y":0,"width":1,"height":1},"shapeType":"RECTANGLE","fillColourToken":"brand.primary","strokeWidth":0,"opacity":1,"cornerRadius":0,"editable":false},{"kind":"SHAPE","elementKey":"accentCard","name":"Inner frame","semanticRole":"SHAPE","rect":{"x":0.055,"y":0.055,"width":0.89,"height":0.89},"shapeType":"RECTANGLE","fillColourToken":"brand.background","strokeWidth":0,"opacity":0.22,"cornerRadius":36,"editable":false},{"kind":"TEXT","elementKey":"brandWordmark","name":"Brand name","semanticRole":"LOGO","slot":"brandName","rect":{"x":0.1,"y":0.1,"width":0.8,"height":0.045},"fontSizeRatio":0.026,"minFontSizeRatio":0.018,"weight":700,"lineHeight":1.15,"letterSpacing":2,"alignment":"CENTER","verticalAlignment":"TOP","maximumLines":1,"colourToken":"fixed.white","required":false,"hideable":true},{"kind":"TEXT","elementKey":"offerBadge","name":"Offer badge","semanticRole":"BADGE","slot":"badge","rect":{"x":0.28,"y":0.21,"width":0.44,"height":0.055},"fontSizeRatio":0.024,"minFontSizeRatio":0.016,"weight":700,"lineHeight":1.1,"letterSpacing":1.4,"alignment":"CENTER","verticalAlignment":"CENTER","maximumLines":1,"colourToken":"brand.background","backgroundColourToken":"brand.accent","required":false,"hideable":true,"defaultText":"LIMITED OFFER"},{"kind":"TEXT","elementKey":"headline","name":"Headline","semanticRole":"HEADLINE","slot":"headline","rect":{"x":0.09,"y":0.31,"width":0.82,"height":0.28},"fontSizeRatio":0.076,"minFontSizeRatio":0.04,"weight":700,"lineHeight":1.1,"letterSpacing":0,"alignment":"CENTER","verticalAlignment":"CENTER","maximumLines":3,"colourToken":"fixed.white","required":true,"hideable":false},{"kind":"TEXT","elementKey":"supportingText","name":"Supporting copy","semanticRole":"BODY_TEXT","slot":"supportingText","rect":{"x":0.12,"y":0.62,"width":0.76,"height":0.12},"fontSizeRatio":0.03,"minFontSizeRatio":0.02,"weight":400,"lineHeight":1.32,"letterSpacing":0,"alignment":"CENTER","verticalAlignment":"TOP","maximumLines":3,"colourToken":"brand.foreground","required":false,"hideable":true},{"kind":"TEXT","elementKey":"cta","name":"Call to action","semanticRole":"CTA","slot":"cta","rect":{"x":0.24,"y":0.79,"width":0.52,"height":0.072},"fontSizeRatio":0.028,"minFontSizeRatio":0.019,"weight":700,"lineHeight":1.1,"letterSpacing":0.6,"alignment":"CENTER","verticalAlignment":"CENTER","maximumLines":1,"colourToken":"brand.background","backgroundColourToken":"fixed.white","required":true,"hideable":true,"defaultText":"Claim offer"}]}'::jsonb
) on conflict (template_key) do update set
  name = excluded.name,
  family = excluded.family,
  version = excluded.version,
  status = excluded.status,
  description = excluded.description,
  supported_channels = excluded.supported_channels,
  supported_formats = excluded.supported_formats,
  supported_pillars = excluded.supported_pillars,
  layout_engine = excluded.layout_engine,
  renderer_key = excluded.renderer_key,
  autopilot_eligible = excluded.autopilot_eligible,
  supports_logo = excluded.supports_logo,
  min_assets = excluded.min_assets,
  max_assets = excluded.max_assets,
  slot_schema = excluded.slot_schema,
  render_schema = excluded.render_schema,
  updated_at = now();

insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'badge', 'BADGE', false
from public.templates where template_key = 'bold-promo-offer'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'headline', 'TEXT', true
from public.templates where template_key = 'bold-promo-offer'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'supportingText', 'TEXT', false
from public.templates where template_key = 'bold-promo-offer'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'cta', 'CALLOUT', true
from public.templates where template_key = 'bold-promo-offer'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'logo', 'LOGO', false
from public.templates where template_key = 'bold-promo-offer'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();

insert into public.templates (
  template_key, name, family, version, status, description,
  supported_channels, supported_formats, supported_pillars,
  layout_engine, renderer_key, risk_level, autopilot_eligible,
  supports_brand_colors, supports_logo, min_assets, max_assets,
  slot_schema, render_schema
) values (
  'customer-quote-proof', 'Customer Proof & Quote', 'social-proof', 1, 'APPROVED', 'Trust-building testimonial card with accent bar, bold quote headline, attribution line, and optional circular photo.',
  ARRAY['INSTAGRAM', 'FACEBOOK', 'LINKEDIN']::text[], ARRAY['INSTAGRAM_PORTRAIT', 'INSTAGRAM_SQUARE', 'INSTAGRAM_STORY']::text[], ARRAY['PROOF', 'TESTIMONIAL', 'TRUST']::text[],
  'SHARP_SVG', 'stored_layered', 'LOW', true,
  true, true, 0, 1,
  '{"primaryPhoto":{"type":"IMAGE","required":false},"badge":{"type":"BADGE","required":false},"headline":{"type":"TEXT","required":true},"supportingText":{"type":"TEXT","required":false},"cta":{"type":"CALLOUT","required":true}}'::jsonb, '{"schemaVersion":1,"rendererKey":"stored_layered","variant":"NIGHT","safeMarginRatio":0.05,"layers":[{"kind":"SHAPE","elementKey":"canvasBackground","name":"Canvas background","semanticRole":"BACKGROUND","rect":{"x":0,"y":0,"width":1,"height":1},"shapeType":"RECTANGLE","fillColourToken":"brand.background","strokeWidth":0,"opacity":1,"cornerRadius":0,"editable":false},{"kind":"SHAPE","elementKey":"quoteAccentBar","name":"Quote accent bar","semanticRole":"DECORATION","rect":{"x":0.08,"y":0.25,"width":0.015,"height":0.34},"shapeType":"RECTANGLE","fillColourToken":"brand.accent","strokeWidth":0,"opacity":1,"cornerRadius":8,"editable":true},{"kind":"TEXT","elementKey":"proofBadge","name":"Review badge","semanticRole":"BADGE","slot":"badge","rect":{"x":0.08,"y":0.09,"width":0.42,"height":0.05},"fontSizeRatio":0.022,"minFontSizeRatio":0.016,"weight":700,"lineHeight":1.1,"letterSpacing":1.2,"alignment":"CENTER","verticalAlignment":"CENTER","maximumLines":1,"colourToken":"brand.background","backgroundColourToken":"brand.accent","required":false,"hideable":true,"defaultText":"CLIENT REVIEW"},{"kind":"TEXT","elementKey":"headline","name":"Quote headline","semanticRole":"HEADLINE","slot":"headline","rect":{"x":0.125,"y":0.24,"width":0.79,"height":0.34},"fontSizeRatio":0.056,"minFontSizeRatio":0.032,"weight":700,"lineHeight":1.2,"letterSpacing":0,"alignment":"LEFT","verticalAlignment":"TOP","maximumLines":4,"colourToken":"fixed.white","required":true,"hideable":false},{"kind":"TEXT","elementKey":"supportingText","name":"Attribution","semanticRole":"BODY_TEXT","slot":"supportingText","rect":{"x":0.125,"y":0.61,"width":0.62,"height":0.09},"fontSizeRatio":0.027,"minFontSizeRatio":0.019,"weight":400,"lineHeight":1.3,"letterSpacing":0,"alignment":"LEFT","verticalAlignment":"TOP","maximumLines":2,"colourToken":"brand.foreground","required":false,"hideable":true},{"kind":"IMAGE","elementKey":"proofAvatar","name":"Featured photo","semanticRole":"PRODUCT_IMAGE","slot":"primaryPhoto","rect":{"x":0.74,"y":0.68,"width":0.18,"height":0.145},"fit":"COVER","clipShape":"ELLIPSE","opacity":1,"required":false},{"kind":"TEXT","elementKey":"brandWordmark","name":"Brand name","semanticRole":"LOGO","slot":"brandName","rect":{"x":0.08,"y":0.76,"width":0.56,"height":0.045},"fontSizeRatio":0.024,"minFontSizeRatio":0.017,"weight":700,"lineHeight":1.15,"letterSpacing":1.5,"alignment":"LEFT","verticalAlignment":"TOP","maximumLines":1,"colourToken":"brand.accent","required":false,"hideable":true},{"kind":"TEXT","elementKey":"cta","name":"Call to action","semanticRole":"CTA","slot":"cta","rect":{"x":0.08,"y":0.855,"width":0.44,"height":0.064},"fontSizeRatio":0.026,"minFontSizeRatio":0.018,"weight":700,"lineHeight":1.1,"letterSpacing":0.5,"alignment":"CENTER","verticalAlignment":"CENTER","maximumLines":1,"colourToken":"fixed.white","backgroundColourToken":"brand.primary","required":true,"hideable":true,"defaultText":"Book now"}]}'::jsonb
) on conflict (template_key) do update set
  name = excluded.name,
  family = excluded.family,
  version = excluded.version,
  status = excluded.status,
  description = excluded.description,
  supported_channels = excluded.supported_channels,
  supported_formats = excluded.supported_formats,
  supported_pillars = excluded.supported_pillars,
  layout_engine = excluded.layout_engine,
  renderer_key = excluded.renderer_key,
  autopilot_eligible = excluded.autopilot_eligible,
  supports_logo = excluded.supports_logo,
  min_assets = excluded.min_assets,
  max_assets = excluded.max_assets,
  slot_schema = excluded.slot_schema,
  render_schema = excluded.render_schema,
  updated_at = now();

insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'primaryPhoto', 'IMAGE', false
from public.templates where template_key = 'customer-quote-proof'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'badge', 'BADGE', false
from public.templates where template_key = 'customer-quote-proof'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'headline', 'TEXT', true
from public.templates where template_key = 'customer-quote-proof'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'supportingText', 'TEXT', false
from public.templates where template_key = 'customer-quote-proof'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'cta', 'CALLOUT', true
from public.templates where template_key = 'customer-quote-proof'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();

insert into public.templates (
  template_key, name, family, version, status, description,
  supported_channels, supported_formats, supported_pillars,
  layout_engine, renderer_key, risk_level, autopilot_eligible,
  supports_brand_colors, supports_logo, min_assets, max_assets,
  slot_schema, render_schema
) values (
  'minimal-photo-frame', 'Minimal Photo Frame', 'minimal-gallery', 1, 'APPROVED', 'Gallery-style framed photo with generous brand mat border, centered wordmark, crisp minimal headline, and subtle CTA.',
  ARRAY['INSTAGRAM', 'FACEBOOK', 'LINKEDIN']::text[], ARRAY['INSTAGRAM_PORTRAIT', 'INSTAGRAM_SQUARE', 'INSTAGRAM_STORY']::text[], ARRAY['LIFESTYLE', 'PRODUCT', 'BRAND']::text[],
  'SHARP_SVG', 'stored_layered', 'LOW', true,
  true, true, 1, 1,
  '{"primaryPhoto":{"type":"IMAGE","required":true},"logo":{"type":"LOGO","required":false},"headline":{"type":"TEXT","required":true},"supportingText":{"type":"TEXT","required":false},"cta":{"type":"CALLOUT","required":true}}'::jsonb, '{"schemaVersion":1,"rendererKey":"stored_layered","variant":"WARM","safeMarginRatio":0.05,"layers":[{"kind":"SHAPE","elementKey":"canvasBackground","name":"Canvas background","semanticRole":"BACKGROUND","rect":{"x":0,"y":0,"width":1,"height":1},"shapeType":"RECTANGLE","fillColourToken":"brand.foreground","strokeWidth":0,"opacity":1,"cornerRadius":0,"editable":false},{"kind":"TEXT","elementKey":"brandWordmark","name":"Brand name","semanticRole":"LOGO","slot":"brandName","rect":{"x":0.14,"y":0.055,"width":0.72,"height":0.045},"fontSizeRatio":0.025,"minFontSizeRatio":0.017,"weight":700,"lineHeight":1.15,"letterSpacing":2.2,"alignment":"CENTER","verticalAlignment":"TOP","maximumLines":1,"colourToken":"brand.background","required":false,"hideable":true},{"kind":"IMAGE","elementKey":"galleryPhoto","name":"Framed photo","semanticRole":"PRODUCT_IMAGE","slot":"primaryPhoto","rect":{"x":0.09,"y":0.12,"width":0.82,"height":0.56},"fit":"COVER","clipShape":"ROUNDED_RECTANGLE","opacity":1,"required":true},{"kind":"TEXT","elementKey":"headline","name":"Headline","semanticRole":"HEADLINE","slot":"headline","rect":{"x":0.09,"y":0.715,"width":0.82,"height":0.11},"fontSizeRatio":0.048,"minFontSizeRatio":0.028,"weight":700,"lineHeight":1.16,"letterSpacing":0,"alignment":"CENTER","verticalAlignment":"TOP","maximumLines":2,"colourToken":"brand.background","required":true,"hideable":false},{"kind":"TEXT","elementKey":"supportingText","name":"Supporting copy","semanticRole":"BODY_TEXT","slot":"supportingText","rect":{"x":0.12,"y":0.825,"width":0.76,"height":0.055},"fontSizeRatio":0.024,"minFontSizeRatio":0.017,"weight":400,"lineHeight":1.25,"letterSpacing":0,"alignment":"CENTER","verticalAlignment":"TOP","maximumLines":2,"colourToken":"brand.background","required":false,"hideable":true},{"kind":"TEXT","elementKey":"cta","name":"Call to action","semanticRole":"CTA","slot":"cta","rect":{"x":0.3,"y":0.895,"width":0.4,"height":0.052},"fontSizeRatio":0.023,"minFontSizeRatio":0.016,"weight":700,"lineHeight":1.1,"letterSpacing":0.6,"alignment":"CENTER","verticalAlignment":"CENTER","maximumLines":1,"colourToken":"fixed.white","backgroundColourToken":"brand.primary","required":true,"hideable":true,"defaultText":"Explore"}]}'::jsonb
) on conflict (template_key) do update set
  name = excluded.name,
  family = excluded.family,
  version = excluded.version,
  status = excluded.status,
  description = excluded.description,
  supported_channels = excluded.supported_channels,
  supported_formats = excluded.supported_formats,
  supported_pillars = excluded.supported_pillars,
  layout_engine = excluded.layout_engine,
  renderer_key = excluded.renderer_key,
  autopilot_eligible = excluded.autopilot_eligible,
  supports_logo = excluded.supports_logo,
  min_assets = excluded.min_assets,
  max_assets = excluded.max_assets,
  slot_schema = excluded.slot_schema,
  render_schema = excluded.render_schema,
  updated_at = now();

insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'primaryPhoto', 'IMAGE', true
from public.templates where template_key = 'minimal-photo-frame'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'logo', 'LOGO', false
from public.templates where template_key = 'minimal-photo-frame'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'headline', 'TEXT', true
from public.templates where template_key = 'minimal-photo-frame'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'supportingText', 'TEXT', false
from public.templates where template_key = 'minimal-photo-frame'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
insert into public.template_slots (template_id, slot_key, slot_type, required)
select id, 'cta', 'CALLOUT', true
from public.templates where template_key = 'minimal-photo-frame'
on conflict (template_id, slot_key) do update set
  slot_type = excluded.slot_type,
  required = excluded.required,
  updated_at = now();
