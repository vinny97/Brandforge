import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  BrandRepository,
  CreativeRepository,
} from "@/lib/domain/services";
import type { Brand } from "@/lib/domain/types";
import { calculateNextVersionNumber } from "@/lib/domain/policies";

export class SupabaseBrandRepository implements BrandRepository {
  async findById(brandId: string) {
    const { data, error } = await createSupabaseAdminClient()
      .from("brands")
      .select("*")
      .eq("id", brandId)
      .maybeSingle();
    if (error) throw error;
    return data as Brand | null;
  }

  async listForWorkspace(workspaceId: string) {
    const { data, error } = await createSupabaseAdminClient()
      .from("brands")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as Brand[];
  }

  async update(brandId: string, values: Partial<Brand>) {
    const safeValues = { ...values };
    delete safeValues.id;
    delete safeValues.workspace_id;
    const { data, error } = await createSupabaseAdminClient()
      .from("brands")
      .update(safeValues)
      .eq("id", brandId)
      .select("*")
      .single();
    if (error) throw error;
    return data as Brand;
  }
}

export class SupabaseCreativeRepository implements CreativeRepository {
  async nextVersionNumber(projectId: string) {
    const { data, error } = await createSupabaseAdminClient()
      .from("creative_versions")
      .select("version_number")
      .eq("project_id", projectId)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return calculateNextVersionNumber(data ? [data] : []);
  }

  async listForWorkspace(workspaceId: string) {
    const { data, error } = await createSupabaseAdminClient()
      .from("creative_projects")
      .select("*, brands(name), creative_versions(*)")
      .eq("workspace_id", workspaceId)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  }
}
