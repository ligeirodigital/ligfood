import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { lf } from "@/integrations/supabase/ligfood";
import type { Restaurant, Zone } from "@/lib/ligfood/types";
import { brl, friendlyError } from "@/lib/ligfood/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toggle } from "./shared";

export default function Entrega({ restaurant }: { restaurant: Restaurant }) {
  const [zones, setZones] = useState<Zone[]>([]);
  const [name, setName] = useState("");
  const [fee, setFee] = useState("");

  const load = useCallback(async () => {
    const { data } = await lf.from("delivery_zones").select("*").eq("restaurant_id", restaurant.id).order("name");
    setZones((data as Zone[]) || []);
  }, [restaurant.id]);
  useEffect(() => void load(), [load]);

  async function run(p: PromiseLike<{ error: unknown }>) {
    const { error } = await p;
    if (error) toast.error(friendlyError(error));
    await load();
  }

  return (
    <div className="max-w-2xl space-y-4">
      <p className="text-sm text-muted-foreground">
        Cadastre os bairros que vocês atendem e a taxa de cada um. O cliente escolhe o bairro no cardápio e a taxa entra no total.
      </p>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          await run(lf.from("delivery_zones").insert({ restaurant_id: restaurant.id, name: name.trim(), fee: Number(fee.replace(",", ".")) || 0 }));
          setName("");
          setFee("");
        }}
      >
        <Input placeholder="Bairro" value={name} onChange={(e) => setName(e.target.value)} />
        <Input placeholder="Taxa (R$)" className="w-32" value={fee} onChange={(e) => setFee(e.target.value.replace(/[^\d,.]/g, ""))} inputMode="decimal" />
        <Button type="submit"><Plus /> Adicionar</Button>
      </form>
      <ul className="surface divide-y divide-border">
        {zones.map((z) => (
          <li key={z.id} className="flex items-center gap-3 px-4 py-3">
            <span className="flex-1 font-semibold">{z.name}</span>
            <button
              className="text-sm font-bold hover:text-primary"
              onClick={() => {
                const v = prompt(`Taxa de entrega para ${z.name} (R$)`, String(z.fee).replace(".", ","));
                if (v !== null) void run(lf.from("delivery_zones").update({ fee: Number(v.replace(",", ".")) || 0 }).eq("id", z.id));
              }}
            >
              {Number(z.fee) ? brl(z.fee) : "Grátis"}
            </button>
            <Toggle checked={z.active} onChange={(v) => run(lf.from("delivery_zones").update({ active: v }).eq("id", z.id))} />
            <Button size="icon" variant="ghost" className="size-8" aria-label="Excluir"
              onClick={() => confirm(`Excluir ${z.name}?`) && run(lf.from("delivery_zones").delete().eq("id", z.id))}>
              <Trash2 />
            </Button>
          </li>
        ))}
        {!zones.length && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Nenhum bairro cadastrado.</li>}
      </ul>
    </div>
  );
}
