// Acesso ao servidor de WhatsApp (Evolution) pela ponte do projeto "Pessoal" (evolution-proxy).
// A chave da Evolution nunca fica neste projeto; aqui só existe o endereço da ponte (ligfood.config).
// deno-lint-ignore-file no-explicit-any
export async function cfg(sql: any, key: string): Promise<string | null> {
  const r = await sql`select value from ligfood.config where key = ${key}`;
  return r.length ? (r[0].value as string) : null;
}

export async function evo(sql: any, method: string, path: string, body?: unknown) {
  const url = await cfg(sql, "evolution_proxy_url");
  if (!url) return { ok: false, status: 0, out: { message: "Ponte do WhatsApp não configurada" } };
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method, path, body }),
  });
  const out = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, out };
}

export const errMsg = (out: any, fallback: string) => {
  const m = out?.response?.message?.[0] ?? out?.message ?? fallback;
  return typeof m === "string" ? m : JSON.stringify(m);
};

/** Envia texto e registra em ligfood.wa_messages (registro antes do envio, para reconhecer o eco do webhook). */
export async function sendText(sql: any, r: { id: string; wa_instance: string }, phone: string, text: string, author: "bot" | "atendente" | "sistema") {
  const [row] = await sql`insert into ligfood.wa_messages (restaurant_id, phone, direction, author, body)
    values (${r.id}, ${phone}, 'out', ${author}, ${text}) returning id`;
  const res = await evo(sql, "POST", `/message/sendText/${r.wa_instance}`, { number: phone, text, delay: 1200 });
  const waId = res.out?.key?.id ?? null;
  if (res.ok && waId) {
    await sql`update ligfood.wa_messages set wa_id = ${waId} where id = ${row.id}
      and not exists (select 1 from ligfood.wa_messages where restaurant_id = ${r.id} and wa_id = ${waId})`;
  }
  if (!res.ok) await sql`update ligfood.wa_messages set body = body || ' [falhou: ' || ${errMsg(res.out, String(res.status))} || ']' where id = ${row.id}`;
  return res.ok;
}
