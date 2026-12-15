import { useEffect, useMemo } from "react";
import { ExternalLink, FileText, ImagePlus, X } from "lucide-react";
import { LIMITS, type MenuFileItem } from "@dineout/shared";
import { Button } from "./button";

/** Multi-file picker supporting images (JPG/PNG/WebP) and PDFs with live previews. */
export function MenuFilesPicker({
  files,
  onChange,
  maxFiles = LIMITS.maxMenuFiles,
  emptyTitle = "Pilih gambar atau PDF menu",
  emptyHint = "Bisa pilih lebih dari 1 file (JPG, PNG, WebP, PDF)",
}: {
  files: File[];
  onChange: (next: File[]) => void;
  maxFiles?: number;
  emptyTitle?: string;
  emptyHint?: string;
}) {
  const previews = useMemo(
    () =>
      files.map((file) => ({
        file,
        url: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      })),
    [files],
  );

  useEffect(() => {
    return () => {
      for (const item of previews) {
        if (item.url) URL.revokeObjectURL(item.url);
      }
    };
  }, [previews]);

  const handleSelect = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const merged = [...files];
    for (const file of Array.from(fileList)) {
      if (merged.length >= maxFiles) break;
      const exists = merged.some(
        (f) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified,
      );
      if (!exists) merged.push(file);
    }
    onChange(merged);
  };

  const removeAt = (index: number) => {
    onChange(files.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-2.5">
      {previews.length > 0 ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {previews.map(({ file, url }, index) =>
            url ? (
              <div
                key={`${file.name}-${file.size}-${index}`}
                className="relative overflow-hidden rounded-md border border-border bg-muted/30"
              >
                <img src={url} alt={file.name} className="h-36 w-full object-contain" />
                <div className="flex items-center justify-between gap-2 border-t border-border bg-card px-2.5 py-1.5">
                  <span className="truncate text-2xs text-muted-foreground">{file.name}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 shrink-0"
                    onClick={() => removeAt(index)}
                    aria-label={`Hapus ${file.name}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ) : (
              <div
                key={`${file.name}-${file.size}-${index}`}
                className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-primary" />
                  <span className="truncate text-[13px] font-medium">{file.name}</span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  onClick={() => removeAt(index)}
                  aria-label={`Hapus ${file.name}`}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            ),
          )}
        </div>
      ) : null}

      {files.length < maxFiles ? (
        <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border bg-muted/30 px-4 py-5 text-center transition-colors hover:border-primary/40">
          <ImagePlus className="h-5 w-5 text-muted-foreground" />
          <span className="text-[13px] font-medium">
            {files.length > 0 ? `Tambah file menu (${files.length}/${maxFiles})` : emptyTitle}
          </span>
          <span className="text-2xs text-muted-foreground">{emptyHint}</span>
          <input
            type="file"
            multiple
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(event) => {
              handleSelect(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
      ) : null}
    </div>
  );
}

/** Displays one or more uploaded menu images and PDF attachments. */
export function MenuFilesViewer({
  files,
  storeName,
  compact = false,
}: {
  files: MenuFileItem[];
  storeName: string;
  compact?: boolean;
}) {
  if (files.length === 0) return null;
  const images = files.filter((f) => f.fileType === "image");
  const pdfs = files.filter((f) => f.fileType === "pdf");

  return (
    <div className="space-y-2.5">
      {images.length > 0 ? (
        <div className={images.length > 1 ? "grid gap-2.5 sm:grid-cols-2" : ""}>
          {images.map((file, index) => (
            <a
              key={file.id}
              href={file.url}
              target="_blank"
              rel="noreferrer"
              className="t-media-zoom block overflow-hidden rounded-lg border border-border bg-muted/30"
            >
              <img
                src={file.url}
                alt={`Menu ${storeName}${images.length > 1 ? ` (${index + 1})` : ""}`}
                className={compact ? "max-h-48 w-full object-contain" : "max-h-96 w-full object-contain"}
              />
            </a>
          ))}
        </div>
      ) : null}

      {pdfs.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {pdfs.map((file) => (
            <a
              key={file.id}
              href={file.url}
              target="_blank"
              rel="noreferrer"
              className="t-btn inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-3 py-2 text-[13px] font-medium text-foreground hover:bg-muted"
            >
              <FileText className="h-4 w-4 text-primary" />
              <span className="max-w-[220px] truncate">{file.fileName || "Menu PDF"}</span>
              <ExternalLink className="h-3 w-3 text-muted-foreground" />
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}
