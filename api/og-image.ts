// Imagem da prévia do link: logo (ou capa) do restaurante em 600x600, leve (o WhatsApp ignora imagens grandes).
import type { IncomingMessage, ServerResponse } from "node:http";
import sharp from "sharp";
import { getRestaurant } from "./_restaurant.js";

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "https://ligfood.vercel.app");
  const r = await getRestaurant(url.searchParams.get("slug") ?? "").catch(() => null);
  const src = r?.logo_url || r?.cover_url;
  const redirect = () => { res.statusCode = 302; res.setHeader("Location", "/og-ligfood.png"); res.end(); };
  if (!src) return redirect();
  try {
    const img = await fetch(src);
    if (!img.ok) return redirect();
    const out = await sharp(Buffer.from(await img.arrayBuffer()))
      .resize(600, 600, { fit: "cover" })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
    res.statusCode = 200;
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800");
    res.end(out);
  } catch {
    redirect();
  }
}
