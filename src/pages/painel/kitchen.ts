import { useCallback, useEffect, useRef, useState } from "react";

/** Mantém a tela acesa enquanto o painel está aberto (onde o navegador permitir). */
export function useWakeLock(enabled: boolean) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void>; addEventListener: (e: string, f: () => void) => void }> } };
    if (!enabled || !nav.wakeLock) { setActive(false); return; }
    let lock: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        const l = await nav.wakeLock!.request("screen");
        if (cancelled) return void l.release();
        lock = l;
        setActive(true);
        l.addEventListener("release", () => setActive(false));
      } catch { setActive(false); }
    };
    const onVis = () => { if (document.visibilityState === "visible") void request(); };
    void request();
    document.addEventListener("visibilitychange", onVis);
    return () => { cancelled = true; document.removeEventListener("visibilitychange", onVis); void lock?.release(); };
  }, [enabled]);
  return active;
}

/** Alarme de pedido novo: alto, repetido, e vibra no celular. Gerado no navegador (sem arquivo de áudio). */
export function useAlarm() {
  const ctx = useRef<AudioContext | null>(null);
  const unlock = useCallback(() => {
    if (!ctx.current) ctx.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    void ctx.current.resume();
  }, []);
  const ring = useCallback(() => {
    const c = ctx.current;
    navigator.vibrate?.([300, 150, 300, 150, 300]);
    if (!c) return;
    const notes = [988, 1319, 988, 1319, 988, 1319];
    notes.forEach((f, i) => {
      const t = c.currentTime + i * 0.22;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "square";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.9, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.2);
    });
  }, []);
  return { unlock, ring };
}

/** Pisca o título da aba com o número de pedidos novos. */
export function useTitleBadge(count: number) {
  useEffect(() => {
    const base = "Painel — LigFood";
    if (!count) { document.title = base; return; }
    let on = false;
    const t = setInterval(() => { on = !on; document.title = on ? `🔔 (${count}) Pedido novo!` : base; }, 1000);
    return () => { clearInterval(t); document.title = base; };
  }, [count]);
}

/** Troca o manifesto do site pelo do painel (instalar abre direto em /painel) e registra o service worker. */
export function registerPanelApp() {
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  const prev = link?.getAttribute("href") ?? null;
  link?.setAttribute("href", "/painel.webmanifest");
  if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/painel-sw.js", { scope: "/painel" }).catch(() => {});
  return () => { if (link && prev) link.setAttribute("href", prev); };
}
