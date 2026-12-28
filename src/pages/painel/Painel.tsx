import { useCallback, useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import type { Session } from "@supabase/supabase-js";
import { toast } from "sonner";
import { BarChart3, ClipboardList, LogOut, MapPin, MessageCircle, Settings, Shield, Ticket, UtensilsCrossed } from "lucide-react";
import { lf } from "@/integrations/supabase/ligfood";
import type { Restaurant } from "@/lib/ligfood/types";
import { friendlyError } from "@/lib/ligfood/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import Login from "./Login";
import Pedidos from "./Pedidos";
import CardapioEditor from "./CardapioEditor";
import Entrega from "./Entrega";
import Loja from "./Loja";
import Admin from "./Admin";
import WhatsApp from "./WhatsApp";
import Cupons from "./Cupons";
import Vendas from "./Vendas";
import { selectCls } from "./shared";
import { registerPanelApp } from "./kitchen";

type Tab = "pedidos" | "cardapio" | "entrega" | "whatsapp" | "cupons" | "vendas" | "loja" | "admin";
const SEL_KEY = "ligfood_painel_restaurante";

export default function Painel() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => registerPanelApp(), []);
  useEffect(() => {
    void lf.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = lf.auth.onAuthStateChange((ev, s) => {
      setSession(s);
      if (ev === "PASSWORD_RECOVERY") setRecovery(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <>
      <Helmet>
        <title>Painel — LigFood</title>
        <meta name="robots" content="noindex" />
        <meta name="theme-color" content="#1A1A1A" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="LigFood" />
      </Helmet>
      {session === undefined ? (
        <div className="min-h-screen flex items-center justify-center"><div className="size-5 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
      ) : recovery && session ? (
        <NewPassword onDone={() => setRecovery(false)} />
      ) : session ? (
        <Dashboard session={session} />
      ) : (
        <Login />
      )}
    </>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <form className="surface p-6 w-full max-w-sm space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const { error } = await lf.auth.updateUser({ password: pw });
          if (error) return toast.error(friendlyError(error));
          toast.success("Senha alterada");
          onDone();
        }}>
        <h1 className="text-2xl md:text-2xl">Nova senha</h1>
        <Input type="password" minLength={6} required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
        <Button className="w-full" type="submit">Salvar</Button>
      </form>
    </div>
  );
}

function Dashboard({ session }: { session: Session }) {
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [roles, setRoles] = useState<Record<string, string>>({});
  const [selId, setSelId] = useState<string>(() => localStorage.getItem(SEL_KEY) || "");
  const [tab, setTab] = useState<Tab>("pedidos");

  const load = useCallback(async () => {
    await lf.rpc("claim_invites"); // convites feitos pelo admin para este e-mail viram acesso
    const [{ data: adm }, { data: mem }] = await Promise.all([
      lf.rpc("is_admin"),
      lf.from("members").select("restaurant_id, role").eq("user_id", session.user.id),
    ]);
    const admin = adm === true;
    const roleMap = Object.fromEntries(((mem as { restaurant_id: string; role: string }[]) || []).map((m) => [m.restaurant_id, m.role]));
    let q = lf.from("restaurants").select("*").order("name");
    if (!admin) q = q.in("id", Object.keys(roleMap).length ? Object.keys(roleMap) : ["00000000-0000-0000-0000-000000000000"]);
    const { data } = await q;
    const list = (data as Restaurant[]) || [];
    setIsAdmin(admin);
    setRoles(roleMap);
    setRestaurants(list);
    setSelId((cur) => (list.some((r) => r.id === cur) ? cur : list[0]?.id || ""));
    setLoading(false);
  }, [session.user.id]);
  useEffect(() => void load(), [load]);
  // Atualiza o status do WhatsApp (e o resto dos dados da loja) a cada minuto.
  useEffect(() => {
    const t = setInterval(async () => {
      const { data } = await lf.from("restaurants").select("id, wa_instance, wa_status, wa_down_since").in("id", restaurants.map((r) => r.id));
      if (data) setRestaurants((l) => l.map((r) => ({ ...r, ...((data as Partial<Restaurant>[]).find((d) => d.id === r.id) ?? {}) })));
    }, 60000);
    return () => clearInterval(t);
  }, [restaurants.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (selId) localStorage.setItem(SEL_KEY, selId); }, [selId]);

  const current = restaurants.find((r) => r.id === selId) || null;
  const role = isAdmin ? "owner" : current ? roles[current.id] : undefined;
  const tabs: { id: Tab; label: string; icon: typeof ClipboardList; show: boolean }[] = [
    { id: "pedidos", label: "Pedidos", icon: ClipboardList, show: !!current },
    { id: "cardapio", label: "Cardápio", icon: UtensilsCrossed, show: !!current && role !== "kitchen" },
    { id: "entrega", label: "Entrega", icon: MapPin, show: !!current && role !== "kitchen" },
    { id: "whatsapp", label: "WhatsApp", icon: MessageCircle, show: !!current && role === "owner" },
    { id: "cupons", label: "Cupons", icon: Ticket, show: !!current && role === "owner" },
    { id: "vendas", label: "Vendas", icon: BarChart3, show: !!current && role === "owner" },
    { id: "loja", label: "Loja", icon: Settings, show: !!current && role === "owner" },
    { id: "admin", label: "Restaurantes", icon: Shield, show: isAdmin },
  ];
  const visible = tabs.filter((t) => t.show);
  const activeTab = visible.some((t) => t.id === tab) ? tab : visible[0]?.id;

  if (loading) return <div className="min-h-screen flex items-center justify-center"><div className="size-5 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="max-w-[1500px] mx-auto px-4 h-14 flex items-center gap-3">
          <img src="/logo-ligfood-dark.svg" alt="LigFood" className="h-7" />
          {restaurants.length > 1 ? (
            <select className={cn(selectCls, "h-9 max-w-[220px]")} value={selId} onChange={(e) => setSelId(e.target.value)}>
              {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          ) : (
            current && <span className="font-bold truncate">{current.name}</span>
          )}
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden sm:block text-xs text-muted-foreground truncate max-w-[200px]">{session.user.email}</span>
            <Button size="icon" variant="ghost" aria-label="Sair" onClick={() => lf.auth.signOut()}><LogOut /></Button>
          </div>
        </div>
        <nav className="max-w-[1500px] mx-auto px-4 flex gap-1 overflow-x-auto no-scrollbar">
          {visible.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={cn("flex items-center gap-1.5 px-3 py-2.5 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap",
                activeTab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
              <t.icon className="size-4" /> {t.label}
            </button>
          ))}
        </nav>
      </header>

      {current?.wa_instance && current.wa_status !== "open" && current.wa_status !== "connecting" && (
        <button onClick={() => setTab("whatsapp")}
          className="w-full bg-destructive text-white text-sm font-bold py-2.5 px-4 flex items-center justify-center gap-2">
          ⚠️ WhatsApp desconectado{current.wa_down_since ? ` desde ${new Date(current.wa_down_since).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : ""}: atendente e avisos parados. Toque para reconectar.
        </button>
      )}
      <main className="max-w-[1500px] mx-auto px-4 py-6">
        {!visible.length && (
          <div className="surface max-w-md mx-auto p-6 text-center space-y-2">
            <h1 className="text-xl md:text-xl">Conta criada ✅</h1>
            <p className="text-sm text-muted-foreground">
              Seu acesso ainda não foi ligado a um restaurante. Envie o e-mail <strong className="text-foreground">{session.user.email}</strong> para a equipe LigFood liberar.
            </p>
          </div>
        )}
        {current && activeTab === "pedidos" && <Pedidos key={current.id} restaurant={current} />}
        {current && activeTab === "cardapio" && <CardapioEditor key={current.id} restaurant={current} />}
        {current && activeTab === "entrega" && <Entrega key={current.id} restaurant={current} />}
        {current && activeTab === "loja" && (
          <Loja key={current.id + current.name} restaurant={current} onSaved={(r) => setRestaurants((l) => l.map((x) => (x.id === r.id ? r : x)))} />
        )}
        {current && activeTab === "whatsapp" && (
          <WhatsApp key={current.id} restaurant={current} onSaved={(r) => setRestaurants((l) => l.map((x) => (x.id === r.id ? r : x)))} />
        )}
        {current && activeTab === "cupons" && <Cupons key={current.id} restaurant={current} />}
        {current && activeTab === "vendas" && <Vendas key={current.id} restaurant={current} />}
        {activeTab === "admin" && <Admin onChanged={load} />}
      </main>
    </div>
  );
}
