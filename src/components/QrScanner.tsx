import { useEffect, useRef, useState } from "react";
import { CameraOff, Loader2, SwitchCamera } from "lucide-react";

type Props = {
  /** Called once per new code read. */
  onResult: (text: string) => void;
  paused?: boolean;
};

/**
 * Camera QR scanner. Uses the browser's BarcodeDetector where available
 * (Chrome / Android / Edge) and falls back to jsQR (iPhone / Safari / Firefox).
 */
const QrScanner = ({ onResult, paused }: Props) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const pausedRef = useRef(paused);
  const [status, setStatus] = useState<"starting" | "ready" | "denied" | "unsupported">("starting");
  const [facing, setFacing] = useState<"environment" | "user">("environment");

  pausedRef.current = paused;

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    // deno-lint-ignore no-explicit-any
    let detector: any = null;
    let jsQR: typeof import("jsqr").default | null = null;

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("unsupported");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const BD = (window as any).BarcodeDetector;
        if (BD) {
          try {
            const formats: string[] = await BD.getSupportedFormats?.() ?? ["qr_code"];
            if (formats.includes("qr_code")) detector = new BD({ formats: ["qr_code"] });
          } catch { /* fall back */ }
        }
        if (!detector) jsQR = (await import("jsqr")).default;

        setStatus("ready");
        tick();
      } catch {
        if (!cancelled) setStatus("denied");
      }
    };

    const emit = (text: string) => {
      const now = Date.now();
      // ignore the same code for 3s so one QR isn't read repeatedly
      if (text === lastRef.current.text && now - lastRef.current.at < 3000) return;
      lastRef.current = { text, at: now };
      onResult(text);
    };

    let busy = false;
    const tick = async () => {
      if (cancelled) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2 && !pausedRef.current && !busy) {
        busy = true;
        try {
          if (detector) {
            const codes = await detector.detect(video);
            if (codes?.[0]?.rawValue) emit(codes[0].rawValue);
          } else if (jsQR && canvasRef.current) {
            const c = canvasRef.current;
            const w = 480;
            const h = Math.round((video.videoHeight / video.videoWidth) * w) || 360;
            c.width = w; c.height = h;
            const ctx = c.getContext("2d", { willReadFrequently: true })!;
            ctx.drawImage(video, 0, 0, w, h);
            const img = ctx.getImageData(0, 0, w, h);
            const code = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" });
            if (code?.data) emit(code.data);
          }
        } catch { /* keep scanning */ }
        busy = false;
      }
      raf = requestAnimationFrame(tick);
    };

    start();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facing, onResult]);

  if (status === "denied" || status === "unsupported") {
    return (
      <div className="flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-muted/30 p-6 text-center">
        <CameraOff className="h-10 w-10 text-muted-foreground/50" />
        <p className="text-sm font-medium">{status === "denied" ? "Camera access was blocked" : "Camera not available"}</p>
        <p className="text-xs text-muted-foreground">
          {status === "denied"
            ? "Allow camera access in your browser settings and reload, or type the code instead."
            : "This device can't open the camera here. Type the ticket code instead."}
        </p>
      </div>
    );
  }

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-black">
      <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
      <canvas ref={canvasRef} className="hidden" />

      {/* viewfinder */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="relative h-[62%] w-[62%]">
          {["left-0 top-0 border-l-4 border-t-4 rounded-tl-2xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-2xl",
            "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-2xl", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-2xl"].map((c) => (
            <span key={c} className={`absolute h-10 w-10 border-primary ${c}`} />
          ))}
          {status === "ready" && !paused && (
            <span className="absolute inset-x-2 top-0 h-0.5 animate-[scanline_2s_ease-in-out_infinite] rounded-full bg-primary shadow-[0_0_12px_2px_hsl(var(--primary))]" />
          )}
        </div>
      </div>
      <style>{`@keyframes scanline { 0%,100% { top: 4% } 50% { top: 94% } }`}</style>

      {status === "starting" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-white">
          <Loader2 className="h-6 w-6 animate-spin" />
          <p className="text-xs">Starting camera…</p>
        </div>
      )}
      {paused && status === "ready" && <div className="absolute inset-0 bg-black/50" />}

      <button
        type="button"
        onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
        className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/80"
        aria-label="Switch camera"
      >
        <SwitchCamera className="h-4 w-4" />
      </button>
    </div>
  );
};

export default QrScanner;
