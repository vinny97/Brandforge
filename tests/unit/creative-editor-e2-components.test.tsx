// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EditorFallback } from "@/components/creative-editor/editor-fallback";
import { EditorSidebar } from "@/components/creative-editor/editor-sidebar";
import { EditorToolbar } from "@/components/creative-editor/editor-toolbar";
import { LayerPanel } from "@/components/creative-editor/layer-panel";
import { MobileEditorTabs } from "@/components/creative-editor/mobile-editor-tabs";
import type { EditableCreativeLayerV1 } from "@/lib/creative-editor/contracts";
import { unsupportedEditorEligibility } from "@/lib/creative-editor/eligibility";

const IDS = {
  project: "30000000-0000-4000-8000-000000000004",
};

const sourceLayers: EditableCreativeLayerV1[] = [
  {
    id: "layer-headline-accessible-preview",
    semanticRole: "HEADLINE",
    type: "TEXT",
    name: "Headline",
    geometry: {
      x: 80,
      y: 100,
      width: 800,
      height: 180,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      origin: "TOP_LEFT",
      rotationOrigin: "CENTRE",
    },
    zIndex: 1,
    visible: true,
    locked: false,
    constraints: {
      movable: true,
      resizable: true,
      rotatable: false,
      deletable: false,
      hideable: false,
      reorderable: false,
      replaceable: false,
      permanentlyLocked: false,
      required: true,
      allowedFontTokens: ["system-arial"],
      allowedColourTokens: ["brand.foreground"],
    },
    binding: {
      templateElementKey: "headline",
      copyField: "headline",
    },
    text: {
      value: "Simple structure",
      fontToken: "system-arial",
      fontSize: 64,
      minimumFontSize: 32,
      weight: 700,
      lineHeight: 1.1,
      letterSpacing: 0,
      alignment: "LEFT",
      verticalAlignment: "TOP",
      maximumLines: 2,
      overflowStrategy: "FIT_WITHIN_LIMITS",
      colourToken: "brand.foreground",
      measuredLines: ["Simple structure"],
      measuredWidth: 500,
      measuredHeight: 72,
      overflow: false,
    },
  },
];

afterEach(cleanup);

describe("E2 read-only editor components", () => {
  it("renders a keyboard-accessible layer list and synchronizes selection", () => {
    const source = sourceLayers;
    const onSelect = vi.fn();
    const { rerender } = render(
      <LayerPanel layers={source} selectedLayerId={null} onSelect={onSelect} />,
    );
    const headline = screen.getByRole("option", { name: /Headline/i });
    headline.focus();
    fireEvent.click(headline);
    expect(onSelect).toHaveBeenCalledWith(
      source.find((layer) => layer.semanticRole === "HEADLINE")!.id,
    );
    rerender(
      <LayerPanel
        layers={source}
        selectedLayerId={
          source.find((layer) => layer.semanticRole === "HEADLINE")!.id
        }
        onSelect={onSelect}
      />,
    );
    expect(screen.getByRole("option", { name: /Headline/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("shows textual selected-layer details and a disabled chat placeholder", () => {
    const source = sourceLayers;
    const headline = source.find((layer) => layer.semanticRole === "HEADLINE")!;
    render(<EditorSidebar layer={headline} />);
    expect(screen.getByRole("heading", { name: "Headline" })).toBeVisible();
    expect(screen.getByText("Simple structure")).toBeVisible();
    expect(
      screen.getByRole("textbox", { name: "Ask BrandForge" }),
    ).toBeDisabled();
  });

  it("exposes zoom, fit and back controls while save and compare stay disabled", () => {
    const zoomOut = vi.fn();
    render(
      <EditorToolbar
        projectId={IDS.project}
        title="Preview"
        versionNumber={2}
        zoom={0.5}
        onZoomOut={zoomOut}
        onZoomIn={vi.fn()}
        onFit={vi.fn()}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(zoomOut).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("button", { name: "Fit canvas to view" }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Compare/ })).toBeDisabled();
    expect(
      screen.getByRole("link", { name: "Back to project" }),
    ).toHaveAttribute("href", `/app/projects/${IDS.project}`);
  });

  it("provides mobile panels with touch-sized tab actions", () => {
    const onChange = vi.fn();
    render(<MobileEditorTabs active="LAYERS" onChange={onChange} />);
    const layersTab = screen.getByRole("button", { name: "Layers" });
    expect(layersTab).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Info" }));
    expect(onChange).toHaveBeenCalledWith("INFO");
  });

  it("keeps the existing project inspector as the unsupported fallback", () => {
    render(
      <EditorFallback
        eligibility={unsupportedEditorEligibility(
          "EDITOR_TEMPLATE_NOT_QUALIFIED",
        )}
        fallbackPath={`/app/projects/${IDS.project}`}
      />,
    );
    expect(
      screen.getByText(/template has not yet been qualified/i),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: /Return to project/i }),
    ).toHaveAttribute("href", `/app/projects/${IDS.project}`);
  });
});
