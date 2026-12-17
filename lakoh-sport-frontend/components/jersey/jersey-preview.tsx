"use client";
// PRATONTON JERSI YANG SELAMAT: cuba 3D dahulu; jika 3D gagal (pelayar tiada WebGL,
// kad grafik bermasalah), tunjuk corak rata supaya pelanggan masih boleh simpan dan beli.

import { Component, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { CustomJersey3D } from "./custom-jersey-3d";
import { renderTemplate } from "./template/render-template";

type PreviewProps = ComponentProps<typeof CustomJersey3D>;

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("3D preview failed:", error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const FLAT_WIDTH = 1200;

/** The flat pattern in place of the shirt; also the picture saved with the design. */
function FlatPreview({ template, design, images, assetsVersion, player, captureRef, onRetry }: PreviewProps & { onRetry: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx) return;
    const scale = FLAT_WIDTH / template.width;
    element.width = FLAT_WIDTH;
    element.height = Math.round(template.height * scale);
    renderTemplate(ctx, { template, design, images, player, transform: [scale, 0, 0, scale, 0, 0], mode: "editor" });
  }, [template, design, images, assetsVersion, player]);

  useEffect(() => {
    if (!captureRef) return;
    captureRef.current = () =>
      new Promise<Blob>((resolve, reject) => {
        if (!canvas.current) return reject(new Error("Unable to create preview"));
        canvas.current.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Unable to create preview"))), "image/png");
      });
    return () => {
      captureRef.current = null;
    };
  }, [captureRef]);

  return (
    <div className="flex size-full flex-col items-center justify-center gap-3 bg-[#1f2430] px-4 pb-4 pt-16 text-center text-white">
      <canvas ref={canvas} aria-label="Flat view of your jersey design" className="min-h-0 max-w-full flex-1 object-contain" />
      <p className="text-xs text-white/80">
        The 3D view isn&apos;t available in this browser right now. Your design is safe, and you can keep designing, save it or order it.
      </p>
      <Button size="sm" variant="secondary" onClick={onRetry}>
        Try 3D again
      </Button>
    </div>
  );
}

export function JerseyPreview(props: PreviewProps) {
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt((current) => current + 1);
  return (
    <Boundary key={attempt} fallback={<FlatPreview {...props} onRetry={retry} />}>
      <CustomJersey3D {...props} onContextLost={retry} />
    </Boundary>
  );
}
