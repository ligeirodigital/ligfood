import { createClient } from "@supabase/supabase-js";

// Banco dos sistemas por restaurante (projeto Supabase "Clientes", schema "ligfood").
// Chave pública: feita para ficar no navegador; quem protege os dados são as políticas RLS.
const URL = (import.meta.env.VITE_LIGFOOD_SUPABASE_URL as string) || "https://otqrxqghzexfndzyuxak.supabase.co";
const KEY =
  (import.meta.env.VITE_LIGFOOD_SUPABASE_KEY as string) || "sb_publishable_38ufH6VYBnSqG5qXpaaAtg_8zYp3yFo";

const apiFetch: typeof fetch = (input, init) => {
  const headers = new Headers(typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined);
  if (init?.headers) new Headers(init.headers).forEach((v, k) => headers.set(k, v));
  // Chaves novas (sb_publishable_) não são JWT: não podem ir como Bearer.
  if (headers.get("Authorization") === `Bearer ${KEY}`) headers.delete("Authorization");
  headers.set("apikey", KEY);
  return fetch(input, { ...init, headers });
};

export const lf = createClient(URL, KEY, {
  db: { schema: "ligfood" },
  global: { fetch: apiFetch },
  auth: { persistSession: true, autoRefreshToken: true, storageKey: "ligfood-painel-auth" },
});

export const LF_STORAGE_BUCKET = "ligfood";
