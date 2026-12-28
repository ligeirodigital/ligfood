import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Plus, Trash2 } from "lucide-react";
import { lf } from "@/integrations/supabase/ligfood";
import type { Coupon, Restaurant } from "@/lib/ligfood/types";
import { brl, friendlyError } from "@/lib/ligfood/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Toggle, selectCls } from "./shared";

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "");

export default function Cupons({ restaurant }: { restaurant: Restaurant }) {
  const [list, setList] = useState<Coupon[]>([]);
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const [value, setValue] = useState("10");
  const [min, setMin] = useState("");
  const [ends, setEnds] = useState("");
  const [maxUses, setMaxUses] = useState("");

  const load = useCallback(async () => {
    const { data } = await lf.from("coupons").select("*").eq("restaurant_id", restaurant.id).order("created_at", { ascending: false });
    setList((data as Coupon[]) || []);
  }, [restaurant.id]);
  useEffect(() => void load(), [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const c = code.trim().toUpperCase().replace(/\s+/g, "");
    if (!/^[A-Z0-9_-]{3,30}$/.test(c)) return toast.error("Código com 3 a 30 letras ou números, sem espaço");
    const v = Number(value.replace(",", "."));
    if (!(v > 0) || (kind === "percent" && v > 100)) return toast.error("Valor do desconto inválido");
    const { error } = await lf.from("coupons").insert({
      restaurant_id: restaurant.id, code: c, kind, value: v,
      min_subtotal: Number(min.replace(",", ".")) || 0,
      ends_at: ends ? new Date(`${ends}T23:59:59-03:00`).toISOString() : null,
      max_uses: maxUses ? Number(maxUses) : null,
    });
    if (error) return toast.error(/duplicate|unique/i.test(error.message) ? "Já existe um cupom com esse código" : friendlyError(error));
    toast.success(`Cupom ${c} criado`);
    setCode("");
    void load();
  }

  return (
    <div className="max-w-3xl space-y-6">
      <form onSubmit={create} className="surface p-4 grid gap-3 sm:grid-cols-3 items-end">
        <Field label="Código"><Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="EX.: VITOR10" /></Field>
        <Field label="Tipo">
          <select className={selectCls} value={kind} onChange={(e) => setKind(e.target.value as "percent" | "amount")}>
            <option value="percent">% de desconto</option>
            <option value="amount">R$ de desconto</option>
          </select>
        </Field>
        <Field label={kind === "percent" ? "Desconto (%)" : "Desconto (R$)"}><Input value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d,.]/g, ""))} inputMode="decimal" /></Field>
        <Field label="Pedido mínimo (R$)" hint="Opcional"><Input value={min} onChange={(e) => setMin(e.target.value.replace(/[^\d,.]/g, ""))} inputMode="decimal" /></Field>
        <Field label="Válido até" hint="Opcional"><Input type="date" value={ends} onChange={(e) => setEnds(e.target.value)} /></Field>
        <Field label="Limite de usos" hint="Opcional"><Input type="number" min={1} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} /></Field>
        <Button type="submit" className="sm:col-span-3"><Plus /> Criar cupom</Button>
      </form>

      <ul className="surface divide-y divide-border">
        {list.map((c) => {
          const expired = c.ends_at && new Date(c.ends_at) < new Date();
          const out = c.max_uses !== null && c.uses >= c.max_uses;
          return (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="flex-1 min-w-[180px]">
                <div className="font-black tracking-wide">{c.code}</div>
                <div className="text-xs text-muted-foreground">
                  {c.kind === "percent" ? `${Number(c.value)}% de desconto` : `${brl(c.value)} de desconto`}
                  {Number(c.min_subtotal) ? ` · acima de ${brl(c.min_subtotal)}` : ""}
                  {c.ends_at ? ` · até ${fmtDate(c.ends_at)}` : ""}
                  {` · ${c.uses}${c.max_uses ? `/${c.max_uses}` : ""} usos`}
                  {expired ? " · expirado" : out ? " · esgotado" : ""}
                </div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => navigator.clipboard.writeText(`Use o cupom *${c.code}* no cardápio: ${location.origin}/${restaurant.slug}`).then(() => toast.success("Texto de divulgação copiado"))}>
                <Copy /> Divulgar
              </Button>
              <Toggle checked={c.active} onChange={async (v) => { await lf.from("coupons").update({ active: v }).eq("id", c.id); void load(); }} />
              <Button size="icon" variant="ghost" className="size-8" aria-label="Excluir"
                onClick={async () => { if (!confirm(`Excluir o cupom ${c.code}?`)) return; await lf.from("coupons").delete().eq("id", c.id); void load(); }}>
                <Trash2 />
              </Button>
            </li>
          );
        })}
        {!list.length && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Nenhum cupom criado.</li>}
      </ul>
    </div>
  );
}
