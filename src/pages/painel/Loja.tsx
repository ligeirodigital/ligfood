import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, ExternalLink, Plus, X } from "lucide-react";
import { lf } from "@/integrations/supabase/ligfood";
import type { Hours, PaymentMethod, Restaurant } from "@/lib/ligfood/types";
import { DAYS, PAYMENT_LABEL, friendlyError, maskPhone, onlyDigits } from "@/lib/ligfood/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, ImageInput, Toggle } from "./shared";
import { cn } from "@/lib/utils";

export default function Loja({ restaurant, onSaved }: { restaurant: Restaurant; onSaved: (r: Restaurant) => void }) {
  const [r, setR] = useState<Restaurant>(restaurant);
  const [phone, setPhone] = useState(maskPhone((restaurant.whatsapp || "").replace(/^55/, "")));
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Restaurant>) => setR((x) => ({ ...x, ...patch }));
  const url = `${location.origin}/${r.slug}`;

  function setDay(d: string, slots: { open: string; close: string }[]) {
    const h: Hours = { ...r.hours };
    if (slots.length) h[d as keyof Hours] = slots;
    else delete h[d as keyof Hours];
    set({ hours: h });
  }

  async function save() {
    const digits = onlyDigits(phone);
    if (digits && (digits.length < 10 || digits.length > 11)) return toast.error("WhatsApp com DDD, ex.: (85) 99999-9999");
    if (!r.payment_methods.length) return toast.error("Escolha ao menos uma forma de pagamento");
    if (!r.accepts_delivery && !r.accepts_pickup) return toast.error("Ative entrega ou retirada");
    setBusy(true);
    const row = {
      name: r.name.trim(),
      tagline: r.tagline?.trim() || null,
      whatsapp: digits ? `55${digits}` : null,
      address: r.address?.trim() || null,
      logo_url: r.logo_url,
      cover_url: r.cover_url,
      primary_color: r.primary_color,
      accepts_delivery: r.accepts_delivery,
      accepts_pickup: r.accepts_pickup,
      min_order: Number(r.min_order) || 0,
      free_delivery_above: r.free_delivery_above ? Number(r.free_delivery_above) : null,
      avg_minutes: r.avg_minutes ? Number(r.avg_minutes) : null,
      payment_methods: r.payment_methods,
      hours: r.hours,
      force_status: r.force_status,
    };
    const { data, error } = await lf.from("restaurants").update(row).eq("id", r.id).select("*").single();
    setBusy(false);
    if (error) return toast.error(friendlyError(error));
    toast.success("Dados salvos");
    onSaved(data as Restaurant);
  }

  return (
    <div className="max-w-3xl space-y-6">
      <section className="surface p-4 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-xs text-muted-foreground">Link do cardápio</div>
          <div className="font-bold truncate">{url}</div>
        </div>
        <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copiado"))}><Copy /> Copiar</Button>
        <Button size="sm" variant="outline" asChild><a href={`/${r.slug}`} target="_blank" rel="noreferrer"><ExternalLink /> Abrir</a></Button>
        <img
          alt="QR Code do cardápio"
          className="size-24 rounded-lg bg-white p-1"
          src={`https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=0&data=${encodeURIComponent(url)}`}
        />
      </section>

      <section className="surface p-4 space-y-4">
        <h3 className="text-lg md:text-lg">Funcionamento agora</h3>
        <div className="grid grid-cols-3 gap-2">
          {([[null, "Automático (horários)"], ["open", "Forçar aberto"], ["closed", "Forçar fechado"]] as const).map(([v, label]) => (
            <button key={String(v)} type="button" onClick={() => set({ force_status: v })}
              className={cn("h-11 rounded-xl border-2 text-sm font-bold", r.force_status === v ? "border-primary text-primary" : "border-border")}>
              {label}
            </button>
          ))}
        </div>
        <div className="space-y-2">
          <div className="text-sm font-semibold">Horários</div>
          <p className="text-xs text-muted-foreground">Sem nenhum horário cadastrado, o cardápio fica sempre aberto. Faixas que passam da meia-noite funcionam (ex.: 18:00 às 01:00).</p>
          {DAYS.map((day, i) => {
            const slots = r.hours[String(i) as keyof Hours] || [];
            return (
              <div key={day} className="flex flex-wrap items-center gap-2 py-1">
                <span className="w-20 text-sm">{day}</span>
                {slots.map((s, k) => (
                  <span key={k} className="flex items-center gap-1">
                    <Input type="time" className="w-28 h-9" value={s.open} onChange={(e) => setDay(String(i), slots.map((x, j) => (j === k ? { ...x, open: e.target.value } : x)))} />
                    <span className="text-xs">às</span>
                    <Input type="time" className="w-28 h-9" value={s.close} onChange={(e) => setDay(String(i), slots.map((x, j) => (j === k ? { ...x, close: e.target.value } : x)))} />
                    <button type="button" aria-label="Remover faixa" onClick={() => setDay(String(i), slots.filter((_, j) => j !== k))}><X className="size-4 text-muted-foreground" /></button>
                  </span>
                ))}
                {!slots.length && <span className="text-xs text-muted-foreground">{Object.keys(r.hours).length ? "Fechado" : "Livre"}</span>}
                <button type="button" className="text-xs text-primary flex items-center gap-1" onClick={() => setDay(String(i), [...slots, { open: "11:00", close: "15:00" }])}>
                  <Plus className="size-3" /> faixa
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="surface p-4 grid gap-4 sm:grid-cols-2">
        <Field label="Nome do restaurante" className="sm:col-span-2"><Input value={r.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Frase curta" hint="Aparece abaixo do nome" className="sm:col-span-2"><Input value={r.tagline || ""} maxLength={120} onChange={(e) => set({ tagline: e.target.value })} /></Field>
        <Field label="WhatsApp do restaurante"><Input value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} inputMode="tel" placeholder="(85) 99999-9999" /></Field>
        <Field label="Cor principal">
          <div className="flex gap-2">
            <input type="color" value={r.primary_color} onChange={(e) => set({ primary_color: e.target.value.toUpperCase() })} className="h-11 w-14 rounded-lg bg-transparent" />
            <Input value={r.primary_color} onChange={(e) => /^#[0-9A-Fa-f]{0,6}$/.test(e.target.value) && set({ primary_color: e.target.value })} />
          </div>
        </Field>
        <Field label="Endereço" className="sm:col-span-2"><Input value={r.address || ""} onChange={(e) => set({ address: e.target.value })} /></Field>
        <Field label="Logo"><ImageInput restaurantId={r.id} value={r.logo_url} onChange={(v) => set({ logo_url: v })} /></Field>
        <Field label="Capa"><ImageInput restaurantId={r.id} value={r.cover_url} onChange={(v) => set({ cover_url: v })} /></Field>
      </section>

      <section className="surface p-4 grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Toggle checked={r.accepts_delivery} onChange={(v) => set({ accepts_delivery: v })} label="Faz entrega" />
          <Toggle checked={r.accepts_pickup} onChange={(v) => set({ accepts_pickup: v })} label="Aceita retirada" />
        </div>
        <div>
          <div className="text-sm font-semibold mb-2">Formas de pagamento</div>
          <div className="flex flex-wrap gap-2">
            {(["pix", "cartao", "dinheiro"] as PaymentMethod[]).map((m) => {
              const on = r.payment_methods.includes(m);
              return (
                <button key={m} type="button" onClick={() => set({ payment_methods: on ? r.payment_methods.filter((x) => x !== m) : [...r.payment_methods, m] })}
                  className={cn("px-3 h-9 rounded-lg border-2 text-sm font-semibold", on ? "border-primary text-primary" : "border-border text-muted-foreground")}>
                  {PAYMENT_LABEL[m]}
                </button>
              );
            })}
          </div>
        </div>
        <Field label="Pedido mínimo (R$)"><Input type="number" min={0} step="0.01" value={r.min_order} onChange={(e) => set({ min_order: Number(e.target.value) })} /></Field>
        <Field label="Frete grátis a partir de (R$)" hint="Deixe vazio para não oferecer">
          <Input type="number" min={0} step="0.01" value={r.free_delivery_above ?? ""} onChange={(e) => set({ free_delivery_above: e.target.value ? Number(e.target.value) : null })} />
        </Field>
        <Field label="Tempo médio de preparo/entrega (min)"><Input type="number" min={5} max={240} value={r.avg_minutes ?? ""} onChange={(e) => set({ avg_minutes: e.target.value ? Number(e.target.value) : null })} /></Field>
      </section>

      <PagBank restaurantId={r.id} onToggle={(on) => set({ payment_methods: on ? Array.from(new Set([...r.payment_methods, "online" as PaymentMethod])) : r.payment_methods.filter((m) => m !== "online") })} />


      <div className="sticky bottom-4">
        <Button className="w-full h-12" onClick={save} disabled={busy}>{busy ? "Salvando..." : "Salvar alterações"}</Button>
      </div>
    </div>
  );
}

// Pagamento online pelo PagBank. O token é digitado pelo dono aqui e fica só no servidor: nunca volta para a tela.
function PagBank({ restaurantId, onToggle }: { restaurantId: string; onToggle: (on: boolean) => void }) {
  const [st, setSt] = useState<{ configured: boolean; sandbox: boolean; enabled: boolean; token_end?: string } | null>(null);
  const [token, setToken] = useState("");
  const [sandbox, setSandbox] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    lf.rpc("get_pagbank", { p_restaurant: restaurantId }).then(({ data }) => {
      const d = data as { configured: boolean; sandbox: boolean; enabled: boolean; token_end?: string } | null;
      if (d) { setSt(d); setSandbox(d.sandbox); setEnabled(d.enabled); }
    });
  }, [restaurantId]);

  async function save() {
    if (enabled && !st?.configured && !token.trim()) return toast.error("Cole o token do PagBank");
    setBusy(true);
    const { error } = await lf.rpc("set_pagbank", { p_restaurant: restaurantId, p_token: token.trim(), p_sandbox: sandbox, p_enabled: enabled });
    setBusy(false);
    if (error) return toast.error(friendlyError(error));
    setToken("");
    setSt({ configured: st?.configured || !!token.trim(), sandbox, enabled, token_end: token.trim() ? token.trim().slice(-4) : st?.token_end });
    onToggle(enabled);
    toast.success(enabled ? "Pagamento online ligado" : "Configuração salva");
  }

  return (
    <section className="rounded-2xl border border-border p-5 space-y-4">
      <div>
        <h3 className="font-bold">Pagamento online (PagBank)</h3>
        <p className="text-sm text-muted-foreground">O cliente paga por Pix ou cartão no próprio pedido e o kanban mostra “Pago online”. O dinheiro cai na conta PagBank do restaurante.</p>
      </div>
      <Field label="Token do PagBank" hint={st?.configured ? `Token salvo (termina em ${st.token_end}). Deixe vazio para manter.` : "PagBank > Venda online > Integrações > Gerar token"}>
        <Input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={st?.configured ? "••••••••" : "Cole aqui o token"} />
      </Field>
      <div className="flex flex-col gap-3">
        <Toggle checked={enabled} onChange={setEnabled} label="Oferecer “Pagar agora” no cardápio" />
        <Toggle checked={sandbox} onChange={setSandbox} label="Modo de teste (sandbox do PagBank)" />
      </div>
      <Button type="button" variant="outline" onClick={save} disabled={busy}>{busy ? "Salvando..." : "Salvar pagamento online"}</Button>
    </section>
  );
}
