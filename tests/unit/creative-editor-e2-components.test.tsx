// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EditorFallback } from "@/components/creative-editor/editor-fallback";
import { EditorMediaTray } from "@/components/creative-editor/editor-media-tray";
import { EditorSidebar } from "@/components/creative-editor/editor-sidebar";
import { EditorToolbar } from "@/components/creative-editor/editor-toolbar";
import { EditorVersionHistory } from "@/components/creative-editor/editor-version-history";
import { LayerPanel } from "@/components/creative-editor/layer-panel";
import { MobileEditorTabs } from "@/components/creative-editor/mobile-editor-tabs";
import type { EditableCreativeLayerV1 } from "@/lib/creative-editor/contracts";
import type { EditableCreativeDocumentV1 } from "@/lib/creative-editor/contracts";
import { unsupportedEditorEligibility } from "@/lib/creative-editor/eligibility";
import type { EditorAssetOption } from "@/lib/creative-editor/fabric/types";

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
    render(
      <EditorSidebar
        document={{} as EditableCreativeDocumentV1}
        layer={headline}
        directManipulation={false}
        editingLayerId={null}
        assets={[]}
        projectId={IDS.project}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onRotate={vi.fn()}
        onText={vi.fn(async () => false)}
        onFont={vi.fn(async () => false)}
        onColour={vi.fn()}
        onReplaceImage={vi.fn()}
        onCrop={vi.fn()}
        onVisibility={vi.fn()}
        onLock={vi.fn()}
        onOrder={vi.fn()}
        onResetLayer={vi.fn()}
        onResetDesign={vi.fn()}
        onAssetUploaded={vi.fn()}
      />,
    );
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
        directManipulation={false}
        dirty={false}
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
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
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

describe("E3 direct editor controls", () => {
  it("emits structured text, position and lock intents", async () => {
    const headline = sourceLayers[0];
    const onMove = vi.fn();
    const onText = vi.fn(async () => true);
    const onLock = vi.fn();
    render(
      <EditorSidebar
        document={
          {
            format: { width: 1080, height: 1350 },
            brandTokens: {
              fonts: { "system-arial": "Arial" },
              colours: { "brand.foreground": "#fff8f0" },
            },
          } as unknown as EditableCreativeDocumentV1
        }
        layer={headline}
        directManipulation
        editingLayerId={headline.id}
        assets={[]}
        projectId={IDS.project}
        onMove={onMove}
        onResize={vi.fn()}
        onRotate={vi.fn()}
        onText={onText}
        onFont={vi.fn(async () => true)}
        onColour={vi.fn()}
        onReplaceImage={vi.fn()}
        onCrop={vi.fn()}
        onVisibility={vi.fn()}
        onLock={onLock}
        onOrder={vi.fn()}
        onResetLayer={vi.fn()}
        onResetDesign={vi.fn()}
        onAssetUploaded={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("X"), { target: { value: "96" } });
    expect(onMove).toHaveBeenCalledWith({ x: 96, y: 100 });

    fireEvent.change(screen.getByLabelText("Text"), {
      target: { value: "A better headline" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply text" }));
    await waitFor(() =>
      expect(onText).toHaveBeenCalledWith("A better headline"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Lock" }));
    expect(onLock).toHaveBeenCalledWith(true);
  });

  it("filters approved replacement assets and selects one", () => {
    const assets: EditorAssetOption[] = [
      {
        id: "upload-asset",
        label: "Uploaded packshot",
        source: "UPLOAD",
        url: "https://example.test/upload.png",
        width: 800,
        height: 800,
      },
      {
        id: "website-asset",
        label: "Website packshot",
        source: "WEBSITE_IMPORT",
        url: "https://example.test/website.png",
        width: 800,
        height: 800,
      },
    ];
    const onSelect = vi.fn();
    render(
      <EditorMediaTray
        projectId={IDS.project}
        assets={assets}
        selectedAssetId="upload-asset"
        onSelect={onSelect}
        onUploaded={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Website" }));
    expect(
      screen.queryByRole("button", { name: "Use Uploaded packshot" }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Use Website packshot" }),
    );
    expect(onSelect).toHaveBeenCalledWith(assets[1]);
  });
});

describe("E4 editor reliability controls", () => {
  it("shows autosave state and exposes bounded undo and redo controls", () => {
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    render(
      <EditorToolbar
        projectId={IDS.project}
        title="Recoverable draft"
        versionNumber={3}
        zoom={1}
        directManipulation
        dirty
        autosave
        saveState="OFFLINE"
        canUndo
        canRedo={false}
        onUndo={onUndo}
        onRedo={onRedo}
        onZoomOut={vi.fn()}
        onZoomIn={vi.fn()}
        onFit={vi.fn()}
        onReset={vi.fn()}
      />,
    );
    expect(screen.getByText(/Offline changes/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Redo" })).toBeDisabled();
  });
});

describe("E5 immutable version controls", () => {
  it("enables an explicit save only when the working draft is ready", () => {
    const onSave = vi.fn();
    render(
      <EditorToolbar
        projectId={IDS.project}
        title="Ready draft"
        versionNumber={3}
        zoom={1}
        directManipulation
        dirty
        autosave
        saveState="SAVED"
        saveEnabled
        canSave
        saveBusy={false}
        onSave={onSave}
        onZoomOut={vi.fn()}
        onZoomIn={vi.fn()}
        onFit={vi.fn()}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("shows immutable history metadata and keeps selection explicit", () => {
    const onUse = vi.fn();
    const onRestore = vi.fn();
    render(
      <EditorVersionHistory
        versions={[
          {
            id: "30000000-0000-4000-8000-000000000020",
            versionNumber: 4,
            createdAt: "2026-07-29T12:00:00.000Z",
            actorLabel: "You",
            summary: "Edited 2 changes: Move headline, Change colour",
            source: "Editor",
            qaStatus: "PASSED",
            thumbnailUrl: null,
            current: false,
          },
        ]}
        busyVersionId={null}
        onUse={onUse}
        onRestore={onRestore}
      />,
    );
    expect(screen.getByText("Version 4")).toBeVisible();
    expect(screen.getByText(/Editor · You/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Use this version" }));
    expect(onUse).toHaveBeenCalledWith("30000000-0000-4000-8000-000000000020");
    fireEvent.click(screen.getByRole("button", { name: "Make current draft" }));
    expect(onRestore).toHaveBeenCalledWith(
      "30000000-0000-4000-8000-000000000020",
    );
  });
});
