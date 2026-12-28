import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Bot, Loader2, PauseCircle, PlayCircle, Plus, QrCode, Smartphone, Trash2, Unplug } from "lucide-react";
import { lf } from "@/integrations/supabase/ligfood";
import type { BotTexts, Restaurant } from "@/lib/ligfood/types";
import { friendlyError, maskPhone } from "@/lib/ligfood/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Toggle } from "./shared";
import { cn } from "@/lib/utils";

type Contact = { phone: string; name: string | null; bot_paused_until: string | null; last_message_at: string; unread: number };
type Msg = { id: number; phone: string; direction: "in" | "out"; author: string; body: string | null; created_at: string };

async function call(restaurant_id: string, action: string, extra: Record<string, unknown> = {}) {
  const { data, error } = await lf.functions.invoke("ligfood-whatsapp", { body: { restaurant_id, action, ...extra } });
  if (error) {
    let msg = error.message;
    try { msg = (await (error as { context?: Response }).context?.json())?.error || msg; } catch { /* sem corpo */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

const STATE_LABEL: Record<string, string> = { open: "Conectado", connecting: "Aguardando leitura do QR Code", close: "Desconectado", disconnected: "Desconectado" };

export default function WhatsApp({ restaurant, onSaved }: { restaurant: Restaurant; onSaved: (r: Restaurant) => void }) {
  const [state, setState] = useState<string>("...");
  const [number, setNumber] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [phoneForCode, setPhoneForCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [botOn, setBotOn] = useState(restaurant.bot_enabled);
  const [instr, setInstr] = useState(restaurant.bot_instructions || "");
  const connecting = !!(qr || code);
  const [notifyNew, setNotifyNew] = useState(restaurant.notify_new_order ?? true);
  const [notifyCustomer, setNotifyCustomer] = useState(restaurant.notify_customer ?? true);
  const [notifyPhone, setNotifyPhone] = useState(maskPhone((restaurant.notify_phone || "").replace(/^55/, "")));

  const refresh = useCallback(async () => {
    try {
      const s = await call(restaurant.id, "status");
      setState(s.state);
      setNumber(s.number ?? null);
      if (s.state === "open") { setQr(null); setCode(null); }
    } catch (e) {
      setState("erro");
      toast.error(friendlyError(e));
    }
  }, [restaurant.id]);

  useEffect(() => void refresh(), [refresh]);
  useEffect(() => {
    if (!connecting) return;
    const s = setInterval(refresh, 4000);
    const q = qr ? setInterval(async () => { try { const r = await call(restaurant.id, "qr"); if (r.qr) setQr(r.qr); if (r.connected) void refresh(); } catch { /* tenta de novo */ } }, 25000) : null;
    return () => { clearInterval(s); if (q) clearInterval(q); };
  }, [connecting, qr, refresh, restaurant.id]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try { await fn(); } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  }

  async function saveBot(patch: Partial<Restaurant>) {
    const { data, error } = await lf.from("restaurants").update(patch).eq("id", restaurant.id).select("*").single();
    if (error) return toast.error(friendlyError(error));
    onSaved(data as Restaurant);
    toast.success("Salvo");
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr] items-start">
      <div className="space-y-6">
        <section className="surface p-4 space-y-4">
          <div className="flex items-center gap-3">
            <span className={cn("size-3 rounded-full", state === "open" ? "bg-success" : state === "connecting" ? "bg-warning animate-pulse" : "bg-muted-foreground")} />
            <div className="flex-1">
              <div className="font-bold">{STATE_LABEL[state] ?? (state === "..." ? "Verificando..." : state)}</div>
              {state === "open" && number && <div className="text-xs text-muted-foreground">+{number}</div>}
            </div>
          </div>

          {state !== "open" && !connecting && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">Conecte o WhatsApp do restaurante. Use o celular onde está o número que os clientes já conhecem.</p>
              <Button className="w-full" disabled={busy} onClick={() => run(async () => { const r = await call(restaurant.id, "qr"); if (r.connected) return refresh(); setQr(r.qr ?? null); if (!r.qr) toast("Gerando QR Code, aguarde alguns segundos..."); setState("connecting"); })}>
                {busy ? <Loader2 className="animate-spin" /> : <QrCode />} Conectar com QR Code
              </Button>
              <div className="flex gap-2">
                <Input placeholder="Número com 55 + DDD" value={phoneForCode} inputMode="tel" onChange={(e) => setPhoneForCode(e.target.value.replace(/\D/g, ""))} />
                <Button variant="outline" disabled={busy || phoneForCode.length < 12} onClick={() => run(async () => { const r = await call(restaurant.id, "code", { number: phoneForCode }); setCode(r.code ?? null); setState("connecting"); if (!r.code) toast("Código ainda não gerado, tente de novo em instantes"); })}>
                  <Smartphone /> Código
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">Sem outro aparelho para ler o QR? Use o código: no WhatsApp, vá em Aparelhos conectados → Conectar com número de telefone.</p>
            </div>
          )}

          {connecting && state !== "open" && (
            <div className="space-y-3 text-center">
              {qr && <img src={qr.startsWith("data:") ? qr : `data:image/png;base64,${qr}`} alt="QR Code do WhatsApp" className="mx-auto size-64 rounded-xl bg-white p-2" />}
              {!qr && !code && <Loader2 className="mx-auto animate-spin" />}
              {code && <div className="text-3xl font-black tracking-[0.3em]">{code}</div>}
              <p className="text-xs text-muted-foreground">
                No celular: WhatsApp → ⋮ (ou Configurações) → <strong>Aparelhos conectados</strong> → <strong>Conectar aparelho</strong>
                {code ? " → Conectar com número de telefone, e digite o código." : " e aponte para o QR Code."}
              </p>
              <Button variant="ghost" size="sm" onClick={() => { setQr(null); setCode(null); void refresh(); }}>Cancelar</Button>
            </div>
          )}

          {state === "open" && (
            <Button variant="ghost" size="sm" disabled={busy}
              onClick={() => confirm("Desconectar o WhatsApp do restaurante? O atendente para de responder.") && run(async () => { await call(restaurant.id, "logout"); await refresh(); })}>
              <Unplug /> Desconectar
            </Button>
          )}
        </section>

        <section className="surface p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Bot className="size-5 text-primary" />
            <h3 className="text-lg md:text-lg flex-1">Atendente automático</h3>
            <Toggle checked={botOn} onChange={(v) => { setBotOn(v); void saveBot({ bot_enabled: v }); }} label={botOn ? "Ligado" : "Desligado"} />
          </div>
          <p className="text-sm text-muted-foreground">
            Responde sozinho saudações, cardápio, horário, entrega e taxas, tempo médio, retirada, pagamento e andamento do pedido, sempre com o link para pedir. "Atendente", reclamação ou cancelamento chamam a equipe. Quando alguém do restaurante responde pelo celular, ele pausa por 12 horas naquela conversa.
          </p>
          <Textarea rows={5} value={instr} onChange={(e) => setInstr(e.target.value)}
            placeholder="Orientações para a IA (opcional, só vale com a chave do Gemini). Ex.: tom de voz, perguntas frequentes, regras da casa." />
          <Button size="sm" variant="secondary" onClick={() => saveBot({ bot_instructions: instr.trim() || null })}>Salvar orientações</Button>
        </section>

        <Respostas restaurant={restaurant} onSave={(t) => saveBot({ bot_texts: t })} />

        <section className="surface p-4 space-y-3">
          <h3 className="text-lg md:text-lg">Avisos automáticos</h3>
          <Toggle checked={notifyCustomer} label="Avisar o cliente (pedido recebido, aceito, saiu para entrega, pronto, entregue)"
            onChange={(v) => { setNotifyCustomer(v); void saveBot({ notify_customer: v }); }} />
          <Toggle checked={notifyNew} label="Avisar o restaurante a cada pedido novo"
            onChange={(v) => { setNotifyNew(v); void saveBot({ notify_new_order: v }); }} />
          {notifyNew && (
            <div className="space-y-1">
              <div className="flex gap-2">
                <Input placeholder="Celular que recebe o aviso" value={notifyPhone} inputMode="tel" onChange={(e) => setNotifyPhone(maskPhone(e.target.value))} />
                <Button size="sm" variant="secondary" onClick={() => {
                  const d = notifyPhone.replace(/\D/g, "");
                  if (d && (d.length < 10 || d.length > 11)) return toast.error("Celular com DDD, ex.: (21) 99999-9999");
                  void saveBot({ notify_phone: d ? `55${d}` : null });
                }}>Salvar</Button>
              </div>
              <p className="text-[11px] text-muted-foreground">Use um número diferente do WhatsApp conectado (ex.: o celular do dono). Mensagem para o próprio número não toca alerta.</p>
            </div>
          )}
          <p className="text-[11px] text-muted-foreground">Os avisos só saem com o WhatsApp conectado.</p>
        </section>
      </div>

      <Conversas restaurantId={restaurant.id} />
    </div>
  );
}

function Conversas({ restaurantId }: { restaurantId: string }) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const bottom = useRef<HTMLDivElement>(null);
  const selRef = useRef(sel);
  selRef.current = sel;

  const loadContacts = useCallback(async () => {
    const { data } = await lf.from("wa_contacts").select("*").eq("restaurant_id", restaurantId).order("last_message_at", { ascending: false }).limit(100);
    setContacts((data as Contact[]) || []);
  }, [restaurantId]);
  const loadMsgs = useCallback(async (phone: string) => {
    const { data } = await lf.from("wa_messages").select("*").eq("restaurant_id", restaurantId).eq("phone", phone).order("id", { ascending: false }).limit(80);
    setMsgs(((data as Msg[]) || []).reverse());
    setTimeout(() => bottom.current?.scrollIntoView({ block: "end" }), 50);
  }, [restaurantId]);

  useEffect(() => {
    void loadContacts();
    const ch = lf.channel(`wa-${restaurantId}`)
      .on("postgres_changes", { event: "*", schema: "ligfood", table: "wa_messages", filter: `restaurant_id=eq.${restaurantId}` }, (p) => {
        void loadContacts();
        const row = p.new as Msg;
        if (row?.phone && row.phone === selRef.current) void loadMsgs(row.phone);
      })
      .subscribe();
    const t = setInterval(loadContacts, 30000);
    return () => { void lf.removeChannel(ch); clearInterval(t); };
  }, [restaurantId, loadContacts, loadMsgs]);

  async function open(c: Contact) {
    setSel(c.phone);
    void loadMsgs(c.phone);
    if (c.unread) await lf.from("wa_contacts").update({ unread: 0 }).eq("restaurant_id", restaurantId).eq("phone", c.phone);
    void loadContacts();
  }

  async function setPause(c: Contact, pause: boolean) {
    const until = pause ? new Date(Date.now() + 12 * 3600 * 1000).toISOString() : null;
    const { error } = await lf.from("wa_contacts").update({ bot_paused_until: until }).eq("restaurant_id", restaurantId).eq("phone", c.phone);
    if (error) toast.error(friendlyError(error));
    void loadContacts();
  }

  const current = contacts.find((c) => c.phone === sel);
  const paused = (c: Contact) => !!c.bot_paused_until && new Date(c.bot_paused_until) > new Date();

  return (
    <section className="surface overflow-hidden grid md:grid-cols-[260px_1fr] min-h-[480px]">
      <ul className={cn("border-r border-border divide-y divide-border overflow-y-auto max-h-[70vh]", sel && "hidden md:block")}>
        {contacts.map((c) => (
          <li key={c.phone}>
            <button onClick={() => open(c)} className={cn("w-full text-left px-3 py-3 hover:bg-secondary/50", sel === c.phone && "bg-secondary/60")}>
              <div className="flex items-center gap-2">
                <span className="font-semibold truncate flex-1">{c.name || maskPhone(c.phone.replace(/^55/, ""))}</span>
                {c.unread > 0 && <span className="text-[10px] font-black bg-primary text-white rounded-full px-1.5">{c.unread}</span>}
              </div>
              <div className="text-[11px] text-muted-foreground flex gap-2">
                {new Date(c.last_message_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                {paused(c) && <span className="text-warning">robô pausado</span>}
              </div>
            </button>
          </li>
        ))}
        {!contacts.length && <li className="p-6 text-sm text-muted-foreground text-center">As conversas do WhatsApp aparecem aqui depois de conectar.</li>}
      </ul>

      <div className={cn("flex flex-col", !sel && "hidden md:flex")}>
        {current ? (
          <>
            <header className="flex items-center gap-2 px-4 py-3 border-b border-border">
              <button className="md:hidden text-sm text-muted-foreground" onClick={() => setSel(null)}>←</button>
              <div className="flex-1 min-w-0">
                <div className="font-bold truncate">{current.name || "Cliente"}</div>
                <div className="text-xs text-muted-foreground">+{current.phone}</div>
              </div>
              {paused(current) ? (
                <Button size="sm" variant="outline" onClick={() => setPause(current, false)}><PlayCircle /> Religar robô</Button>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setPause(current, true)}><PauseCircle /> Pausar robô</Button>
              )}
            </header>
            <div className="flex-1 overflow-y-auto max-h-[60vh] p-4 space-y-2">
              {msgs.map((m) => (
                <div key={m.id} className={cn("max-w-[80%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap",
                  m.direction === "in" ? "bg-secondary" : m.author === "bot" ? "ml-auto bg-primary/15 border border-primary/30" : m.author === "sistema" ? "mx-auto text-xs text-muted-foreground bg-transparent" : "ml-auto bg-success/15 border border-success/30")}>
                  {m.direction === "out" && m.author !== "sistema" && <div className="text-[10px] font-bold uppercase opacity-60 mb-0.5">{m.author === "bot" ? "Atendente IA" : "Restaurante"}</div>}
                  {m.body || <em className="opacity-60">(mensagem sem texto)</em>}
                  <div className="text-[10px] opacity-50 mt-1 text-right">{new Date(m.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</div>
                </div>
              ))}
              <div ref={bottom} />
            </div>
            <p className="text-[11px] text-muted-foreground px-4 py-2 border-t border-border">Para responder você mesmo, use o WhatsApp no celular. O robô pausa sozinho nessa conversa.</p>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground p-6">Escolha uma conversa</div>
        )}
      </div>
    </section>
  );
}

function Respostas({ restaurant, onSave }: { restaurant: Restaurant; onSave: (t: BotTexts) => void }) {
  const [t, setT] = useState<BotTexts>(restaurant.bot_texts ?? {});
  const faq = t.faq ?? [];
  const setFaq = (f: BotTexts["faq"]) => setT((x) => ({ ...x, faq: f }));
  const area = (key: "saudacao" | "atendente" | "fallback", label: string, ph: string) => (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <Textarea rows={3} className="mt-1" value={t[key] ?? ""} placeholder={ph} onChange={(e) => setT((x) => ({ ...x, [key]: e.target.value }))} />
    </label>
  );
  return (
    <section className="surface p-4 space-y-3">
      <h3 className="text-lg md:text-lg">Respostas prontas</h3>
      <p className="text-xs text-muted-foreground">Deixe em branco para usar o texto padrão. Use <code>{"{link}"}</code> para o link do cardápio e <code>{"{nome}"}</code> para o nome do restaurante. Horários, taxas e status do pedido continuam automáticos.</p>
      {area("saudacao", "Saudação (oi, cardápio, preço...)", "Olá! 👋 Aqui é o {nome}. Veja o cardápio e peça por aqui: {link}")}
      {area("atendente", "Quando pedem atendente ou reclamam", "Certo! Já chamei alguém da equipe para te responder por aqui. Só um instante 🙏")}
      {area("fallback", "Quando o atendente não entende", "Olá! Para pedir, é só abrir o cardápio: {link}. Se preferir falar com alguém, digite atendente.")}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">Perguntas da casa</span>
          <Button size="sm" variant="secondary" onClick={() => setFaq([...faq, { keywords: "", answer: "" }])}><Plus /> Pergunta</Button>
        </div>
        {faq.map((f, i) => (
          <div key={i} className="rounded-xl border border-border p-3 space-y-2">
            <div className="flex gap-2">
              <Input value={f.keywords} placeholder="Palavras, separadas por vírgula (ex.: estacionamento, vaga)"
                onChange={(e) => setFaq(faq.map((x, k) => (k === i ? { ...x, keywords: e.target.value } : x)))} />
              <Button size="icon" variant="ghost" aria-label="Remover" onClick={() => setFaq(faq.filter((_, k) => k !== i))}><Trash2 /></Button>
            </div>
            <Textarea rows={2} value={f.answer} placeholder="Resposta (ex.: Temos estacionamento gratuito na frente 🚗)"
              onChange={(e) => setFaq(faq.map((x, k) => (k === i ? { ...x, answer: e.target.value } : x)))} />
          </div>
        ))}
        {!faq.length && <p className="text-xs text-muted-foreground">Ex.: estacionamento, aceita encomenda, tem opção sem lactose, aceita vale-refeição...</p>}
      </div>
      <Button size="sm" onClick={() => onSave({
        saudacao: t.saudacao?.trim() || undefined, atendente: t.atendente?.trim() || undefined, fallback: t.fallback?.trim() || undefined,
        faq: faq.filter((f) => f.keywords.trim() && f.answer.trim()),
      })}>Salvar respostas</Button>
    </section>
  );
}
