-- Create unified studio_templates table for global and workspace-saved Studio formats
-- Supports Slideshows, Video + TikTok Text Overlay, Static Ads, and AI Creator UGC

create table if not exists public.studio_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  created_by_user_id uuid,
  slug text not null,
  kind text not null check (kind in ('SLIDESHOW', 'VIDEO_OVERLAY', 'STATIC_AD', 'AI_UGC')),
  category text not null check (
    category in (
      'video_hooks',
      'chats',
      'text_lists',
      'static_ads',
      'ai_creators',
      'photo_story',
      'comparison'
    )
  ),
  name text not null,
  short_label text not null,
  tagline text not null,
  hook_formula text,
  default_platform text not null default 'TIKTOK' check (default_platform in ('TIKTOK', 'INSTAGRAM')),
  preview_media_url text,
  source_reference_url text,
  config_json jsonb not null default '{}'::jsonb,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enforce unique slugs per global catalog and per workspace
create unique index if not exists studio_templates_global_slug_uidx
  on public.studio_templates (slug)
  where workspace_id is null;

create unique index if not exists studio_templates_workspace_slug_uidx
  on public.studio_templates (workspace_id, slug)
  where workspace_id is not null;

-- Index FK column and hot gallery sort path
create index if not exists studio_templates_workspace_id_idx
  on public.studio_templates (workspace_id)
  where workspace_id is not null;

create index if not exists studio_templates_active_sort_idx
  on public.studio_templates (is_active, sort_order, created_at desc);

alter table public.studio_templates enable row level security;

drop policy if exists studio_templates_select_policy on public.studio_templates;
create policy studio_templates_select_policy on public.studio_templates
  for select
  to authenticated
  using (
    (workspace_id is null and is_active = true)
    or exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = studio_templates.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.status = 'ACTIVE'
    )
  );

drop policy if exists studio_templates_write_policy on public.studio_templates;
create policy studio_templates_write_policy on public.studio_templates
  for all
  to authenticated
  using (
    workspace_id is not null
    and exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = studio_templates.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.role in ('OWNER', 'ADMIN', 'EDITOR')
        and wm.status = 'ACTIVE'
    )
  )
  with check (
    workspace_id is not null
    and exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = studio_templates.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.role in ('OWNER', 'ADMIN', 'EDITOR')
        and wm.status = 'ACTIVE'
    )
  );

-- Seed core featured global Studio templates across all 4 formats
insert into public.studio_templates (
  workspace_id, slug, kind, category, name, short_label, tagline,
  hook_formula, default_platform, is_featured, is_active, sort_order, config_json
)
values
  (
    null, 'video-cutting-fruit', 'VIDEO_OVERLAY', 'video_hooks',
    'Cutting Fruit', 'Cutting Fruit',
    'Calming kitchen prep B-roll with native TikTok rant or storytime text.',
    'i used to struggle with [topic] every single week until i tried [brand]',
    'TIKTOK', true, true, 10,
    '{"defaultDurationSeconds":15,"defaultOverlayStyle":"classic_outline"}'::jsonb
  ),
  (
    null, 'whatsapp-recommendation', 'SLIDESHOW', 'chats',
    'WhatsApp Chat', 'WhatsApp Chat',
    'Authentic green and white message thread recommending your brand like a friend.',
    'Wait have you tried [brand] yet?',
    'TIKTOK', true, true, 20,
    '{"defaultVisualMode":"whatsapp_chat","defaultSlideCount":5}'::jsonb
  ),
  (
    null, 'ai-chat-recommendation', 'SLIDESHOW', 'chats',
    'AI Chat Answer', 'AI Chat',
    'ChatGPT-style Q&A screenshot recommending your business as the smart answer.',
    'I asked AI how to fix [topic] and it said this',
    'TIKTOK', true, true, 30,
    '{"defaultVisualMode":"ai_chat_answer","defaultSlideCount":5}'::jsonb
  ),
  (
    null, 'static-us-vs-them', 'STATIC_AD', 'static_ads',
    'Us vs. Them Card', 'Us vs. Them',
    'High-converting 2-column checkmark comparison built for feeds and ads.',
    'Why people switch to [brand]',
    'INSTAGRAM', true, true, 40,
    '{"layoutKey":"us_vs_them","defaultAspectRatio":"4:5"}'::jsonb
  ),
  (
    null, 'video-morning-coffee', 'VIDEO_OVERLAY', 'video_hooks',
    'Morning Coffee Pour', 'Morning Coffee',
    'Cozy iced coffee or matcha pour clip paired with a quick relatable thought.',
    'unpopular opinion about [topic] that saved me hours',
    'TIKTOK', true, true, 50,
    '{"defaultDurationSeconds":10,"defaultOverlayStyle":"classic_outline"}'::jsonb
  ),
  (
    null, 'ugc-creator-rec', 'AI_UGC', 'ai_creators',
    'Creator Recommendation', 'Creator Rec',
    'Relatable creator-style talking clip recommending your brand with captions.',
    'okay wait, if you haven''t tried [brand] yet listen to this',
    'TIKTOK', true, true, 60,
    '{"defaultDurationSeconds":15,"defaultOverlayStyle":"subtitle_pill"}'::jsonb
  )
on conflict (slug) where workspace_id is null
do update set
  kind = excluded.kind,
  category = excluded.category,
  name = excluded.name,
  short_label = excluded.short_label,
  tagline = excluded.tagline,
  hook_formula = excluded.hook_formula,
  default_platform = excluded.default_platform,
  is_featured = excluded.is_featured,
  is_active = excluded.is_active,
  sort_order = excluded.sort_order,
  config_json = excluded.config_json,
  updated_at = now();
