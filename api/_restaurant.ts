// Dados públicos do restaurante (mesma chave pública do site; o schema ligfood só expõe o que é público).
const URL_ = process.env.VITE_LIGFOOD_SUPABASE_URL || "https://otqrxqghzexfndzyuxak.supabase.co";
const KEY = process.env.VITE_LIGFOOD_SUPABASE_KEY || "sb_publishable_38ufH6VYBnSqG5qXpaaAtg_8zYp3yFo";

export type PublicRestaurant = { name: string; slug: string; tagline: string | null; logo_url: string | null; cover_url: string | null; address: string | null };

export async function getRestaurant(slug: string): Promise<PublicRestaurant | null> {
  if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(slug)) return null;
  const res = await fetch(
    `${URL_}/rest/v1/restaurants?slug=eq.${slug}&active=eq.true&select=name,slug,tagline,logo_url,cover_url,address&limit=1`,
    { headers: { apikey: KEY, "Accept-Profile": "ligfood" } },
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as PublicRestaurant[];
  return rows[0] ?? null;
}
