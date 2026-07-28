import {
  isTemplateAvailable,
  validateTemplateDefinition,
  type CreativeTemplateDefinition,
} from "./contract";

export class InternalTemplateRegistry {
  private readonly templates = new Map<string, CreativeTemplateDefinition>();

  constructor(definitions: CreativeTemplateDefinition[] = []) {
    definitions.forEach((definition) => this.register(definition));
  }

  register(definition: CreativeTemplateDefinition) {
    const validated = validateTemplateDefinition(definition);
    if (!validated.success)
      throw new Error(`Invalid template ${definition.id}: ${validated.issues.map((issue) => issue.code).join(", ")}`);
    const existing = this.templates.get(validated.definition.id);
    if (existing && existing.version >= validated.definition.version)
      throw new Error(`Template ${validated.definition.id} must increase its version.`);
    this.templates.set(validated.definition.id, validated.definition);
  }

  get(id: string) {
    return this.templates.get(id) ?? null;
  }

  list() {
    return [...this.templates.values()].sort((a, b) => a.id.localeCompare(b.id));
  }

  listQualified() {
    return this.list().filter(isTemplateAvailable);
  }
}
