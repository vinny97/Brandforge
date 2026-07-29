import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const projectPage = readFileSync(
  new URL("../../app/app/projects/[projectId]/page.tsx", import.meta.url),
  "utf8",
);
const inspector = readFileSync(
  new URL("../../components/projects/project-inspector.tsx", import.meta.url),
  "utf8",
);
const styles = readFileSync(
  new URL("../../app/globals.css", import.meta.url),
  "utf8",
);

describe("project editor workspace", () => {
  it("keeps the visual and inspector together in the primary workspace", () => {
    expect(projectPage).toContain("project-editor-workspace");
    expect(projectPage).toContain("project-editor-preview");
    expect(projectPage).toContain("ProjectInspector");
  });

  it("groups editing controls into compact copy, design and publish sections", () => {
    expect(inspector).toContain('label: "Copy"');
    expect(inspector).toContain('label: "Design"');
    expect(inspector).toContain('label: "Publish"');
    expect(inspector).toContain("Regenerate options");
    expect(inspector).toContain("Save as new version");
    expect(inspector).toContain("templateOptions");
    expect(inspector).not.toContain('from "@/lib/rendering/renderer"');
  });

  it("contains inspector scrolling on desktop while preserving a usable mobile flow", () => {
    expect(styles).toContain(
      "grid-template-columns: minmax(0, 1fr) minmax(360px, 420px)",
    );
    expect(styles).toContain(".project-inspector-scroll");
    expect(styles).toContain("overflow-y: auto");
  });

  it("shows a failed visual's actual reason and a direct retry action", () => {
    expect(projectPage).toContain("BrandForge could not validate this design");
    expect(projectPage).toContain("Retry visual");
    expect(projectPage).toContain('"REGENERATE_VISUAL"');
  });
});
