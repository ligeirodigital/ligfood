import { useState } from "react";
import { toast } from "sonner";
import { ImagePlus, Loader2 } from "lucide-react";
import { LF_STORAGE_BUCKET, lf } from "@/integrations/supabase/ligfood";
import { cn } from "@/lib/utils";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="text-sm font-semibold">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="text-xs text-muted-foreground mt-1 block">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 text-sm"
    >
      <span className={cn("w-10 h-6 rounded-full p-0.5 transition-colors", checked ? "bg-primary" : "bg-muted-foreground/30")}>
        <span className={cn("block size-5 rounded-full bg-white transition-transform", checked && "translate-x-4")} />
      </span>
      {label}
    </button>
  );
}

export const selectCls = "flex h-11 w-full rounded-xl border border-border/60 bg-secondary/40 px-4 text-base md:text-sm";

/** Envia imagem para o Storage (pasta = id do restaurante) e devolve a URL pública. */
export async function uploadImage(restaurantId: string, file: File) {
  if (!file.type.startsWith("image/")) throw new Error("Escolha uma imagem");
  if (file.size > 3 * 1024 * 1024) throw new Error("Imagem maior que 3 MB");
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${restaurantId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await lf.storage.from(LF_STORAGE_BUCKET).upload(path, file, { cacheControl: "31536000", upsert: false });
  if (error) throw error;
  return lf.storage.from(LF_STORAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

export function ImageInput({
  restaurantId,
  value,
  onChange,
  className,
}: {
  restaurantId: string;
  value: string | null;
  onChange: (url: string | null) => void;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <label className="relative size-20 rounded-xl border border-dashed border-border bg-secondary/40 overflow-hidden flex items-center justify-center cursor-pointer hover:border-primary/60">
        {value ? <img src={value} alt="" className="w-full h-full object-cover" /> : busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5 text-muted-foreground" />}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setBusy(true);
            try {
              onChange(await uploadImage(restaurantId, f));
            } catch (err) {
              toast.error((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {value && (
        <button type="button" className="text-xs text-muted-foreground hover:text-destructive" onClick={() => onChange(null)}>
          Remover
        </button>
      )}
    </div>
  );
}
