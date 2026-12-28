// E-mail pelo Resend (plano gratuito). Sem a chave RESEND_API_KEY nos Secrets, não envia nada.
// Sem domínio verificado no Resend, o envio só chega ao e-mail dono da conta Resend.
export async function sendMail(to: string[], subject: string, html: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || !to.length) return { ok: false, skipped: true };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: Deno.env.get("RESEND_FROM") || "LigFood <onboarding@resend.dev>", to, subject, html }),
  });
  return { ok: res.ok, status: res.status, body: await res.text().catch(() => "") };
}
