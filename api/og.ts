// Prévia do link (WhatsApp, Instagram, Facebook...): esses robôs não rodam o JavaScript do site,
// então para /<restaurante> devolvemos um HTML só com as meta tags do restaurante.
import type { IncomingMessage, ServerResponse } from "node:http";
import { getRestaurant } from "./_restaurant.js";

const SITE = "https://ligfood.vercel.app";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", SITE);
  const path = url.searchParams.get("path") || "/";
  const slug = path.split("/").filter(Boolean)[0] ?? "";
  const r = slug ? await getRestaurant(slug).catch(() => null) : null;

  const pedido = /\/pedido\//.test(path);
  const title = r ? (pedido ? `Seu pedido — ${r.name}` : `${r.name} — Cardápio e pedidos`) : "LigFood — Delivery pelo WhatsApp sem comissão por pedido";
  const desc = r
    ? (pedido ? "Acompanhe o andamento do seu pedido." : r.tagline || `Veja o cardápio e peça online${r.address ? ` · ${r.address}` : ""}.`)
    : "Cardápio digital, pedidos e atendimento no WhatsApp para restaurantes.";
  const img = r && (r.logo_url || r.cover_url)
    ? `${SITE}/api/og-image?slug=${r.slug}&v=${encodeURIComponent((r.logo_url || r.cover_url || "").slice(-24))}`
    : `${SITE}/og-ligfood.png`;
  const canonical = `${SITE}${path}`;

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(r?.name ?? "LigFood")}">
<meta property="og:locale" content="pt_BR">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="600"><meta property="og:image:height" content="600">
<meta name="twitter:card" content="summary">
<link rel="canonical" href="${esc(canonical)}">
</head><body><a href="${esc(canonical)}">${esc(title)}</a></body></html>`;
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=86400");
  res.end(html);
}
