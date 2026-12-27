import { useState } from "react";
import { toast } from "sonner";
import { lf } from "@/integrations/supabase/ligfood";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "./shared";
import { friendlyError } from "@/lib/ligfood/format";

export default function Login() {
  const [mode, setMode] = useState<"in" | "up" | "reset">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await lf.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message === "Invalid login credentials" ? "E-mail ou senha incorretos" : error.message);
      } else if (mode === "up") {
        const { data, error } = await lf.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/painel` } });
        if (error) throw error;
        if (!data.session) toast.success("Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre.");
      } else {
        const { error } = await lf.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/painel` });
        if (error) throw error;
        toast.success("Se o e-mail existir, enviamos um link para criar nova senha.");
        setMode("in");
      }
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 gradient-hero">
      <form onSubmit={submit} className="surface w-full max-w-sm p-6 space-y-4">
        <img src="/logo-ligfood-dark.svg" alt="LigFood" className="h-9 mx-auto" />
        <h1 className="text-2xl md:text-2xl text-center">
          {mode === "in" ? "Entrar no painel" : mode === "up" ? "Criar conta" : "Recuperar senha"}
        </h1>
        <Field label="E-mail">
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </Field>
        {mode !== "reset" && (
          <Field label="Senha" hint={mode === "up" ? "Mínimo de 6 caracteres" : undefined}>
            <Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "up" ? "new-password" : "current-password"} />
          </Field>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Aguarde..." : mode === "in" ? "Entrar" : mode === "up" ? "Criar conta" : "Enviar link"}
        </Button>
        <div className="flex justify-between text-xs text-muted-foreground">
          {mode !== "in" ? (
            <button type="button" onClick={() => setMode("in")}>Já tenho conta</button>
          ) : (
            <button type="button" onClick={() => setMode("up")}>Criar conta</button>
          )}
          {mode === "in" && <button type="button" onClick={() => setMode("reset")}>Esqueci a senha</button>}
        </div>
      </form>
    </div>
  );
}
