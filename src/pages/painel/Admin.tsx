import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, UserPlus } from "lucide-react";
import { lf } from "@/integrations/supabase/ligfood";
import type { Restaurant } from "@/lib/ligfood/types";
import { friendlyError, slugify } from "@/lib/ligfood/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Toggle, selectCls } from "./shared";

type Member = { user_id: string; email: string; role: string };
type Invite = { email: string; role: string };
const ROLE: Record<string, string> = { owner: "dono", staff: "equipe", kitchen: "cozinha" };

export default function Admin({ onChanged }: { onChanged: () => void }) {
  const [list, setList] = useState<Restaurant[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  const load = useCallback(async () => {
    const { data } = await lf.from("restaurants").select("*").order("created_at");
    setList((data as Restaurant[]) || []);
  }, []);
  useEffect(() => void load(), [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const s = slugify(slug || name);
    if (!name.trim() || s.length < 3) return toast.error("Informe o nome (e um endereço com 3+ letras)");
    const { error } = await lf.from("restaurants").insert({ name: name.trim(), slug: s });
    if (error) return toast.error(/duplicate|unique/i.test(error.message) ? "Esse endereço já está em uso" : friendlyError(error));
    toast.success(`Restaurante criado: /${s}`);
    setName(""); setSlug(""); setSlugTouched(false);
    await load();
    onChanged();
  }

  return (
    <div className="max-w-3xl space-y-6">
      <form onSubmit={create} className="surface p-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end">
        <Field label="Novo restaurante">
          <Input value={name} placeholder="Nome" onChange={(e) => { setName(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }} />
        </Field>
        <Field label="Endereço do cardápio" hint={`ligfood.vercel.app/${slug || "..."}`}>
          <Input value={slug} onChange={(e) => { setSlugTouched(true); setSlug(slugify(e.target.value)); }} />
        </Field>
        <Button type="submit"><Plus /> Criar</Button>
      </form>

      {list.map((r) => <RestaurantRow key={r.id} r={r} onChanged={() => { void load(); onChanged(); }} />)}
    </div>
  );
}

function RestaurantRow({ r, onChanged }: { r: Restaurant; onChanged: () => void }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("owner");

  const load = useCallback(async () => {
    const [{ data }, { data: inv }] = await Promise.all([
      lf.rpc("list_members", { p_restaurant: r.id }),
      lf.rpc("list_invites", { p_restaurant: r.id }),
    ]);
    setMembers((data as Member[]) || []);
    setInvites((inv as Invite[]) || []);
  }, [r.id]);
  useEffect(() => void load(), [load]);

  return (
    <section className="surface p-4 space-y-3">
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <div className="font-bold">{r.name}</div>
          <a className="text-xs text-primary" href={`/${r.slug}`} target="_blank" rel="noreferrer">/{r.slug}</a>
        </div>
        <Toggle checked={r.active} label={r.active ? "No ar" : "Desativado"}
          onChange={async (v) => { const { error } = await lf.from("restaurants").update({ active: v }).eq("id", r.id); if (error) toast.error(friendlyError(error)); onChanged(); }} />
      </div>
      <ul className="text-sm space-y-1">
        {members.map((m) => (
          <li key={m.user_id} className="flex items-center gap-2">
            <span className="flex-1 truncate">{m.email}</span>
            <span className="text-xs text-muted-foreground">{ROLE[m.role]}</span>
            <Button size="icon" variant="ghost" className="size-7" aria-label="Remover acesso"
              onClick={async () => { if (!confirm(`Remover o acesso de ${m.email}?`)) return; const { error } = await lf.rpc("remove_member", { p_restaurant: r.id, p_user: m.user_id }); if (error) toast.error(friendlyError(error)); void load(); }}>
              <Trash2 />
            </Button>
          </li>
        ))}
        {invites.map((i) => (
          <li key={i.email} className="flex items-center gap-2 text-muted-foreground">
            <span className="flex-1 truncate">{i.email}</span>
            <span className="text-xs">{ROLE[i.role]} · aguardando criar a conta</span>
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => {
              const msg = `Olá! Seu painel do ${r.name} no LigFood está pronto.\n\n1. Acesse ${location.origin}/painel\n2. Toque em "Criar conta" e use este e-mail: ${i.email}\n3. Confirme pelo link que chega no e-mail e entre.\n\nO acesso ao restaurante libera sozinho.`;
              void navigator.clipboard.writeText(msg).then(() => toast.success("Mensagem de convite copiada"));
            }}>Copiar convite</Button>
            <Button size="icon" variant="ghost" className="size-7" aria-label="Cancelar convite"
              onClick={async () => { await lf.rpc("remove_invite", { p_restaurant: r.id, p_email: i.email }); void load(); }}>
              <Trash2 />
            </Button>
          </li>
        ))}
        {!members.length && !invites.length && <li className="text-xs text-muted-foreground">Ninguém do restaurante tem acesso ainda.</li>}
      </ul>
      <form className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const { data, error } = await lf.rpc("add_member", { p_restaurant: r.id, p_email: email, p_role: role });
          if (error) return toast.error(friendlyError(error));
          toast.success(data === "convite" ? "Convite criado: o acesso libera sozinho quando a pessoa criar a conta com esse e-mail" : "Acesso liberado");
          setEmail("");
          void load();
        }}>
        <Input type="email" required placeholder="E-mail da pessoa" value={email} onChange={(e) => setEmail(e.target.value)} />
        <select className={selectCls + " w-32"} value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="owner">Dono</option>
          <option value="staff">Equipe</option>
          <option value="kitchen">Cozinha</option>
        </select>
        <Button type="submit" variant="secondary"><UserPlus /></Button>
      </form>
    </section>
  );
}
