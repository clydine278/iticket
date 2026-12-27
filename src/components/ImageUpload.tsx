import { useRef, useState } from "react";
import { useR2Upload } from "@/hooks/use-r2-upload";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { toast } from "@/hooks/use-toast";
import { ImageIcon, X, Loader2, Info, AlertTriangle } from "lucide-react";

interface ImageUploadProps {
  value?: string;
  onChange: (url: string) => void;
  folder?: string;
  className?: string;
  aspectRatio?: string;
  placeholder?: string;
  /** Suggested size shown before upload. Other sizes are still accepted. */
  recommendedSize?: { width: number; height: number };
  /** Show the whole image in the preview instead of cropping it. */
  fit?: "cover" | "contain";
}

const readImageSize = (file: File) =>
  new Promise<{ width: number; height: number } | null>((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { resolve({ width: img.naturalWidth, height: img.naturalHeight }); URL.revokeObjectURL(url); };
    img.onerror = () => { resolve(null); URL.revokeObjectURL(url); };
    img.src = url;
  });

const ImageUpload = ({ value, onChange, folder = "uploads", className = "", aspectRatio = "16/9", placeholder = "Click to upload image", recommendedSize, fit = "cover" }: ImageUploadProps) => {
  const { upload, uploading, progress } = useR2Upload();
  const inputRef = useRef<HTMLInputElement>(null);
  const [sizeNote, setSizeNote] = useState<string | null>(null);

  const checkSize = async (file: File) => {
    if (!recommendedSize) return;
    const dims = await readImageSize(file);
    if (!dims) return setSizeNote(null);
    const want = recommendedSize.width / recommendedSize.height;
    const got = dims.width / dims.height;
    const notes: string[] = [];
    if (Math.abs(got - want) / want > 0.05) {
      notes.push(`Your image is ${dims.width}×${dims.height}, a different shape from the suggested ${recommendedSize.width}×${recommendedSize.height}. It will still show in full, with soft blurred edges filling the gap.`);
    }
    if (dims.width < recommendedSize.width * 0.5) {
      notes.push("It is quite small, so it may look blurry on large screens.");
    }
    setSizeNote(notes.length ? notes.join(" ") : null);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    checkSize(file); // advice only, never blocks the upload

    try {
      const url = await upload(file, {
        folder,
        maxSizeMB: 10,
        acceptedTypes: ["image/"],
      });
      if (url) {
        onChange(url);
        toast({ title: "Image uploaded successfully!" });
      }
    } catch (err: any) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    }

    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div className={`relative ${className}`}>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />

      {value ? (
        <div className="relative group rounded-xl overflow-hidden border border-border" style={{ aspectRatio }}>
          {fit === "contain" && <img src={value} alt="" aria-hidden className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-60 scale-110" />}
          <img src={value} alt="Uploaded image" className={`relative w-full h-full ${fit === "contain" ? "object-contain" : "object-cover"}`} />
          <div className={`absolute inset-0 bg-foreground/60 transition-opacity flex items-center justify-center gap-2 ${uploading ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
            {uploading ? (
              <div className="flex flex-col items-center gap-3 w-full px-8">
                <Loader2 className="w-8 h-8 animate-spin text-background" />
                <div className="w-full max-w-[200px] space-y-1">
                  <Progress value={progress} className="h-2" />
                  <span className="text-xs text-center text-background block">{progress}% uploading...</span>
                </div>
              </div>
            ) : (
              <>
                <Button type="button" size="sm" variant="secondary" onClick={() => inputRef.current?.click()} disabled={uploading}>
                  Change
                </Button>
                <Button type="button" size="sm" variant="destructive" onClick={() => onChange("")}>
                  <X className="w-4 h-4" />
                </Button>
              </>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="w-full rounded-xl border-2 border-dashed border-border bg-muted/30 hover:bg-muted/50 transition-colors flex flex-col items-center justify-center gap-2 text-muted-foreground cursor-pointer"
          style={{ aspectRatio }}
        >
          {uploading ? (
            <div className="flex flex-col items-center gap-3 w-full px-8">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <div className="w-full max-w-[200px] space-y-1">
                <Progress value={progress} className="h-2" />
                <span className="text-xs text-center block">{progress}% uploading...</span>
              </div>
            </div>
          ) : (
            <>
              <ImageIcon className="w-8 h-8" />
              <span className="text-sm">{placeholder}</span>
              {recommendedSize && (
                <span className="text-[11px] text-muted-foreground/80">
                  Best size: {recommendedSize.width} × {recommendedSize.height}px · JPG or PNG · max 10MB
                </span>
              )}
            </>
          )}
        </button>
      )}

      {recommendedSize && !sizeNote && (
        <p className="mt-2 flex items-start gap-1.5 text-[11px] text-muted-foreground">
          <Info className="w-3.5 h-3.5 mt-px shrink-0" />
          Tip: use a {recommendedSize.width} × {recommendedSize.height}px image (landscape) for the best look. Other sizes work too and are never cropped.
        </p>
      )}
      {sizeNote && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-700 dark:text-amber-400">
          <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" />
          {sizeNote}
        </p>
      )}
    </div>
  );
};

export default ImageUpload;
