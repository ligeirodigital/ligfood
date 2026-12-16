import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  X,
  Zap,
  ShieldCheck,
  Clock,
  Smartphone,
  Bike,
  CreditCard,
  Star,
  ShoppingBag,
  Building2,
  Calculator,
  Percent,
  Bot,
  Wallet,
} from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import PublicLayout from "@/components/public/PublicLayout";
import Seo from "@/components/Seo";
import LeadForm from "@/components/public/LeadForm";
import CommissionCalculator from "@/components/public/CommissionCalculator";
import PainelMockup from "@/components/mockups/PainelMockup";
import PedidosMockup from "@/components/mockups/PedidosMockup";
import CardapioMockup from "@/components/mockups/CardapioMockup";
import WhatsappMockup from "@/components/mockups/WhatsappMockup";
import DashboardMockup from "@/components/mockups/DashboardMockup";
import { SITE_URL } from "@/lib/site";
import { plans } from "@/lib/plans";
import { whatsappUrl } from "@/lib/leads";
import { trackEvent } from "@/lib/tracking";
import { TrialLink } from "@/components/public/LeadCapture";

const fadeUp = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.5 },
};

/** Fatos do produto (sem números de vitrine que não dá para comprovar). */
const fatos = [
  { icon: Percent, value: "0%", label: "de comissão por pedido" },
  { icon: Wallet, value: "R$ 69", label: "por mês, no plano Essencial" },
  { icon: Bot, value: "24h", label: "de atendimento automático no WhatsApp" },
  { icon: ShieldCheck, value: "0", label: "fidelidade: cancele quando quiser" },
];

const showcase = [
  {
    tag: "WhatsApp",
    titulo: "O robô atende e fecha o pedido por você",
    desc: "Responde na hora, envia o cardápio e confirma o pedido, 24 horas por dia, sem você parar a cozinha.",
    bullets: ["Respostas instantâneas", "Cardápio enviado na conversa", "Pedido cai direto no painel"],
    Comp: WhatsappMockup,
  },
  {
    tag: "Cardápio",
    titulo: "Cardápio digital com link próprio",
    desc: "Seu cliente pede pelo celular, sem baixar aplicativo e sem passar por marketplace.",
    bullets: ["Fotos, adicionais e promoções", "Checkout em poucos toques", "Atualização em tempo real"],
    Comp: CardapioMockup,
  },
  {
    tag: "Pedidos",
    titulo: "Todos os pedidos num quadro só",
    desc: "Do recebimento à entrega, com tempo de cada pedido e alertas de atraso para a equipe.",
    bullets: ["Status arrastável entre colunas", "Tempo por pedido", "Alertas de atraso"],
    Comp: PedidosMockup,
  },
  {
    tag: "Painel e relatórios",
    titulo: "Números do dia sem planilha",
    desc: "Faturamento, ticket médio, produtos campeões e horários de pico em tempo real.",
    bullets: ["Indicadores do dia", "Vendas por dia da semana", "Mix de produtos"],
    Comp: DashboardMockup,
  },
];

const steps = [
  { n: "01", t: "Crie sua conta", d: "Leva um minuto e não pede cartão de crédito.", icon: Building2 },
  { n: "02", t: "Monte o cardápio", d: "Categorias, produtos, fotos e adicionais.", icon: ShoppingBag },
  { n: "03", t: "Conecte o WhatsApp", d: "Escaneie o QR Code e o robô assume o atendimento.", icon: Smartphone },
  { n: "04", t: "Receba pedidos", d: "Sem comissão, direto no painel, a qualquer hora.", icon: Zap },
];

const features = [
  { icon: Bike, title: "Entregadores e taxas por bairro", desc: "Atribua entregas, acompanhe rotas e calcule a taxa de cada bairro." },
  { icon: CreditCard, title: "Pix, cartão e dinheiro", desc: "Pagamento na entrega ou Pix, com troco calculado." },
  { icon: Clock, title: "Horários automáticos", desc: "A loja abre e fecha sozinha conforme o dia da semana." },
  { icon: Building2, title: "Várias lojas", desc: "Cada unidade com cardápio, pedidos e relatórios separados." },
];

// Taxas do iFood conforme planos públicos: Básico 12% e Entrega 23% + 3,2% de pagamento online.
const comparativo = [
  { label: "Comissão por pedido", lig: "0%", ifood: "12% a 23% + 3,2%" },
  { label: "Mensalidade", lig: "R$ 69 a 149", ifood: "R$ 110 a 150*" },
  { label: "Contato do cliente fica com você", lig: true, ifood: false },
  { label: "Atendimento automático no seu WhatsApp", lig: true, ifood: false },
  { label: "Recebe também os pedidos do iFood e 99food", lig: "Plano Pro", ifood: "—" },
];

const faq = [
  {
    q: "Preciso sair do iFood?",
    a: "Não. A ideia é trazer para o seu WhatsApp os clientes que já conhecem você, e continuar no iFood para quem ainda não conhece. No plano Pro o LigFood integra com iFood e 99food, e os pedidos aparecem no mesmo painel.",
  },
  {
    q: "O LigFood cobra comissão por pedido?",
    a: "Não. Você paga só a mensalidade do plano, não importa quanto venda.",
  },
  {
    q: "Posso testar antes de assinar?",
    a: "Sim. O teste é gratuito e não pede cartão de crédito. Você configura tudo e só decide depois.",
  },
  {
    q: "Preciso instalar algum programa?",
    a: "Não. Funciona no navegador do computador ou do celular. Basta criar a conta, montar o cardápio e conectar o WhatsApp pelo QR Code.",
  },
  {
    q: "Meus clientes precisam baixar aplicativo?",
    a: "Não. Eles pedem pelo WhatsApp ou pelo link do seu cardápio, direto do celular.",
  },
  {
    q: "Tem fidelidade? Como cancelo?",
    a: "Não tem fidelidade. Você paga mês a mês e cancela pelo próprio painel, sem multa.",
  },
  {
    q: "Como funciona o suporte?",
    a: "Suporte humano pelo WhatsApp em horário comercial, com prioridade nos planos Pro e Enterprise.",
  },
];

function Cell({ v, strong }: { v: boolean | string; strong?: boolean }) {
  if (v === true) return <Check className="size-5 text-success" aria-label="Sim" />;
  if (v === false) return <X className="size-5 text-muted-foreground" aria-label="Não" />;
  return <span className={`text-xs font-bold text-center ${strong ? "text-primary" : "text-muted-foreground"}`}>{v}</span>;
}

export default function Landing() {
  return (
    <PublicLayout>
      <Seo
        title="LigFood — Delivery pelo WhatsApp sem comissão por pedido"
        description="Sistema de delivery para restaurantes: atendimento automático no WhatsApp, cardápio digital com link próprio e gestão de pedidos. Sem comissão, a partir de R$ 69/mês."
        path="/"
        jsonLd={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "SoftwareApplication",
              name: "LigFood",
              applicationCategory: "BusinessApplication",
              operatingSystem: "Web",
              url: `${SITE_URL}/`,
              inLanguage: "pt-BR",
              description:
                "Sistema de delivery para restaurantes com atendimento automático no WhatsApp, cardápio digital e gestão de pedidos, sem comissão por pedido.",
              offers: plans.map((p) => ({
                "@type": "Offer",
                name: `Plano ${p.name}`,
                price: p.price,
                priceCurrency: "BRL",
              })),
            },
            {
              "@type": "FAQPage",
              mainEntity: faq.map((f) => ({
                "@type": "Question",
                name: f.q,
                acceptedAnswer: { "@type": "Answer", text: f.a },
              })),
            },
          ],
        }}
      />

      {/* HERO */}
      <section className="relative overflow-hidden border-b border-border/40">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,hsl(var(--primary)/0.16),transparent_60%)] pointer-events-none" />
        <div
          className="absolute inset-0 opacity-[0.35] pointer-events-none [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]"
          style={{
            backgroundImage:
              "linear-gradient(hsl(var(--border)/0.6) 1px,transparent 1px),linear-gradient(90deg,hsl(var(--border)/0.6) 1px,transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />
        <div className="max-w-7xl mx-auto px-6 pt-14 md:pt-20 pb-20 md:pb-24 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center relative">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-[0.2em]">
              <Percent className="size-3" /> Zero comissão por pedido
            </span>
            <h1 className="mt-6 text-[2.6rem] sm:text-5xl md:text-6xl xl:text-[4.25rem] font-black tracking-tighter leading-[0.98]">
              Pare de dar até <span className="text-primary">26%</span> de cada pedido para o app.
            </h1>
            <p className="mt-6 text-lg text-muted-foreground max-w-xl leading-relaxed">
              Com o LigFood seu restaurante vende pelo próprio WhatsApp: o robô atende, envia o cardápio e fecha o pedido
              sozinho. Você paga uma mensalidade fixa e fica com o lucro.
            </p>
            <div className="mt-9 flex flex-col sm:flex-row gap-3">
              <Button
                asChild
                size="lg"
                className="h-14 rounded-2xl px-8 font-black text-sm uppercase tracking-widest shadow-xl shadow-primary/30 hover:shadow-primary/50 hover:-translate-y-0.5 transition-all"
              >
                <TrialLink origin="hero">
                  Testar grátis <ArrowRight className="ml-2 size-4" />
                </TrialLink>
              </Button>
              <Button
                asChild
                size="lg"
                variant="secondary"
                className="h-14 rounded-2xl px-6 font-black text-sm uppercase tracking-widest border border-border/50"
              >
                <a href="#calculadora" onClick={() => trackEvent("calculator_use", { origin: "hero" })}>
                  <Calculator className="mr-2 size-4" /> Calcular minha economia
                </a>
              </Button>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> Sem cartão de crédito
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-success" /> Sem fidelidade
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Star className="size-3.5 text-primary" /> Suporte humano no WhatsApp
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="relative"
          >
            <PainelMockup />
          </motion.div>
        </div>
      </section>

      {/* FATOS */}
      <section className="border-b border-border/40 bg-card/20">
        <div className="max-w-7xl mx-auto px-6 py-10 grid grid-cols-2 lg:grid-cols-4 gap-6">
          {fatos.map((f) => (
            <div key={f.label} className="flex items-center gap-3">
              <div className="size-11 shrink-0 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                <f.icon className="size-5" />
              </div>
              <div>
                <div className="font-mono text-2xl font-black text-foreground leading-none">{f.value}</div>
                <p className="mt-1 text-xs text-muted-foreground font-semibold leading-snug">{f.label}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <CommissionCalculator />

      {/* COMO FUNCIONA */}
      <section className="max-w-7xl mx-auto px-6 py-24">
        <motion.div {...fadeUp} className="text-center max-w-2xl mx-auto mb-14">
          <span className="text-xs font-black uppercase tracking-[0.3em] text-primary">Como funciona</span>
          <h2 className="mt-3 text-4xl md:text-5xl font-black tracking-tighter">Do cadastro ao primeiro pedido no mesmo dia.</h2>
        </motion.div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          {steps.map((s, i) => (
            <motion.div
              key={s.n}
              {...fadeUp}
              transition={{ duration: 0.5, delay: i * 0.08 }}
              className="rounded-3xl border border-border/50 bg-card/40 p-6 hover:border-primary/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <div className="size-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                  <s.icon className="size-5" />
                </div>
                <span className="font-mono text-primary text-sm font-black">{s.n}</span>
              </div>
              <div className="mt-4 font-black text-lg">{s.t}</div>
              <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{s.d}</p>
            </motion.div>
          ))}
        </div>
        <div className="mt-10 flex justify-center">
          <Button asChild size="lg" className="h-13 rounded-2xl px-8 font-black text-sm uppercase tracking-widest">
            <TrialLink origin="como_funciona">
              Criar minha conta grátis <ArrowRight className="ml-2 size-4" />
            </TrialLink>
          </Button>
        </div>
      </section>

      {/* SHOWCASE */}
      <section className="border-y border-border/40 bg-card/20">
        <div className="max-w-7xl mx-auto px-6 py-24 space-y-20">
          <motion.div {...fadeUp} className="text-center max-w-2xl mx-auto">
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Por dentro</p>
            <h2 className="mt-3 text-3xl md:text-5xl font-black tracking-tight">Tudo o que o seu delivery precisa</h2>
            <p className="mt-4 text-muted-foreground">Atendimento, cardápio, pedidos e números, numa plataforma só.</p>
          </motion.div>
          {showcase.map((s, i) => (
            <div key={s.titulo} className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
              <motion.div {...fadeUp} className={i % 2 ? "lg:order-2" : ""}>
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">{s.tag}</p>
                <h3 className="mt-3 text-2xl md:text-4xl font-black tracking-tight">{s.titulo}</h3>
                <p className="mt-4 text-muted-foreground leading-relaxed">{s.desc}</p>
                <ul className="mt-6 space-y-2.5">
                  {s.bullets.map((b) => (
                    <li key={b} className="flex items-center gap-2.5 text-sm font-semibold">
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
                        <Check className="size-3" />
                      </span>
                      {b}
                    </li>
                  ))}
                </ul>
              </motion.div>
              <motion.div
                initial={{ opacity: 0, y: 32, scale: 0.97 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{ duration: 0.6, delay: 0.1 }}
                className={`relative ${i % 2 ? "lg:order-1" : ""}`}
              >
                <div
                  aria-hidden
                  className="pointer-events-none absolute -inset-8 bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/0.16),transparent_70%)] blur-2xl"
                />
                <div className="relative">
                  <s.Comp />
                </div>
              </motion.div>
            </div>
          ))}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                {...fadeUp}
                transition={{ duration: 0.5, delay: i * 0.06 }}
                className="rounded-3xl border border-border/50 bg-background/40 p-5"
              >
                <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <f.icon className="size-5" />
                </div>
                <h3 className="mt-3 text-base font-black">{f.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* COMPARATIVO */}
      <section className="max-w-4xl mx-auto px-6 py-24">
        <motion.div {...fadeUp} className="text-center mb-12">
          <span className="text-xs font-black uppercase tracking-[0.3em] text-primary">LigFood × marketplace</span>
          <h2 className="mt-3 text-4xl md:text-5xl font-black tracking-tighter">O cliente é seu. O lucro também.</h2>
        </motion.div>
        <motion.div
          {...fadeUp}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="overflow-hidden rounded-3xl border border-border/50 bg-card/40"
        >
          <div className="grid grid-cols-[1fr_88px_110px] sm:grid-cols-[1fr_120px_150px] gap-3 px-5 sm:px-6 py-4 border-b border-border/40 text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">
            <span>Recurso</span>
            <span className="text-center text-primary">LigFood</span>
            <span className="text-center">iFood</span>
          </div>
          {comparativo.map((row) => (
            <div
              key={row.label}
              className="grid grid-cols-[1fr_88px_110px] sm:grid-cols-[1fr_120px_150px] gap-3 px-5 sm:px-6 py-4 border-b border-border/20 last:border-0 items-center"
            >
              <span className="text-sm font-semibold">{row.label}</span>
              <span className="flex justify-center">
                <Cell v={row.lig} strong />
              </span>
              <span className="flex justify-center">
                <Cell v={row.ifood} />
              </span>
            </div>
          ))}
        </motion.div>
        <p className="mt-3 text-center text-[11px] text-muted-foreground">
          iFood: planos Básico (12%) e Entrega (23%) mais 3,2% de pagamento online. *Mensalidade cobrada acima de R$ 1.800 de vendas no mês. Confira o seu contrato.
        </p>
      </section>

      {/* PLANOS */}
      <section id="planos" className="border-y border-border/40 bg-card/20 scroll-mt-28">
        <div className="max-w-7xl mx-auto px-6 py-24">
          <motion.div {...fadeUp} className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-black uppercase tracking-[0.3em] text-primary">Planos</span>
            <h2 className="mt-3 text-4xl md:text-5xl font-black tracking-tighter">Mensalidade fixa. Sem comissão.</h2>
            <p className="mt-4 text-muted-foreground">Sem taxa de adesão, sem fidelidade. Comece pelo teste grátis.</p>
          </motion.div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {plans.map((p) => (
              <div
                key={p.name}
                className={`relative rounded-3xl p-7 border-2 flex flex-col ${
                  p.highlight ? "border-primary bg-primary/5 shadow-xl shadow-primary/10" : "border-border/50 bg-background/40"
                }`}
              >
                {p.highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
                    <Star className="size-3 fill-current" /> Mais escolhido
                  </div>
                )}
                <h3 className="text-xl font-black">{p.name}</h3>
                <p className="text-sm text-muted-foreground mt-1">{p.desc}</p>
                <div className="mt-5 flex items-baseline gap-1">
                  <span className="text-4xl font-black tracking-tighter">R${p.price}</span>
                  <span className="text-muted-foreground font-bold">/mês</span>
                </div>
                <ul className="mt-6 space-y-2.5 flex-1">
                  {p.features.slice(0, 5).map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm">
                      <Check className="size-4 text-success shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  asChild
                  size="lg"
                  className={`mt-7 rounded-2xl h-12 font-black ${!p.highlight ? "bg-secondary text-foreground hover:bg-secondary/80" : ""}`}
                >
                  <TrialLink origin={`home_plano_${p.name.toLowerCase()}`}>
                    Testar grátis <ArrowRight className="ml-2 size-4" />
                  </TrialLink>
                </Button>
              </div>
            ))}
          </div>
          <p className="mt-6 text-center text-sm">
            <Link to="/planos" className="font-semibold text-primary hover:underline">
              Ver tudo o que cada plano inclui
            </Link>
          </p>
        </div>
      </section>

      {/* FAIXA LARANJA */}
      <section className="max-w-5xl mx-auto px-6 pt-24 pb-16">
        <motion.div
          {...fadeUp}
          className="rounded-3xl bg-primary text-primary-foreground p-8 md:p-10 flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl shadow-primary/20"
        >
          <div className="flex items-center gap-6">
            <img
              src="/logo-ligfood-on-orange.svg"
              alt=""
              aria-hidden
              loading="lazy"
              width={160}
              height={82}
              className="hidden sm:block h-16 w-auto"
            />
            <div>
              <h3 className="text-2xl md:text-3xl font-black tracking-tighter">Seu próximo pedido pode ser sem comissão.</h3>
              <p className="mt-2 text-sm text-primary-foreground/85">Teste grátis, sem cartão de crédito e sem fidelidade.</p>
            </div>
          </div>
          <Button
            asChild
            size="lg"
            className="h-13 rounded-2xl px-8 font-black text-sm uppercase tracking-widest shrink-0 bg-[hsl(var(--brand-black))] text-white hover:bg-[hsl(var(--brand-black))]/90"
          >
            <TrialLink origin="faixa_laranja">
              Começar grátis <ArrowRight className="ml-2 size-4" />
            </TrialLink>
          </Button>
        </motion.div>
      </section>

      <LeadForm />

      {/* FAQ */}
      <section className="bg-card/30 border-y border-border/40">
        <div className="max-w-3xl mx-auto px-6 py-24">
          <motion.div {...fadeUp} className="text-center mb-12">
            <span className="text-xs font-black uppercase tracking-[0.3em] text-primary">Dúvidas</span>
            <h2 className="mt-3 text-4xl md:text-5xl font-black tracking-tighter">Perguntas frequentes</h2>
          </motion.div>
          <Accordion type="single" collapsible className="space-y-3">
            {faq.map((item, i) => (
              <AccordionItem key={item.q} value={`faq-${i}`} className="rounded-2xl border border-border/50 bg-background/40 px-5">
                <AccordionTrigger className="text-left font-black hover:no-underline">{item.q}</AccordionTrigger>
                <AccordionContent className="text-sm text-muted-foreground leading-relaxed">{item.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
          <p className="mt-8 text-center text-sm text-muted-foreground">
            Ficou alguma dúvida?{" "}
            <a
              href={whatsappUrl("Olá! Tenho uma dúvida sobre o LigFood.")}
              target="_blank"
              rel="noopener"
              onClick={() => trackEvent("whatsapp_click", { origin: "faq" })}
              className="font-semibold text-success hover:underline"
            >
              Pergunte no WhatsApp
            </a>
          </p>
        </div>
      </section>

      {/* CTA FINAL */}
      <section className="max-w-5xl mx-auto px-6 py-24">
        <motion.div
          {...fadeUp}
          className="relative overflow-hidden rounded-[2.5rem] border-2 border-primary/40 bg-gradient-to-br from-primary/20 via-card to-card p-10 md:p-16 text-center"
        >
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/0.2),transparent_70%)] pointer-events-none" />
          <div className="relative">
            <h2 className="text-4xl md:text-6xl font-black tracking-tighter">Venda mais. Pague menos.</h2>
            <p className="mt-4 text-muted-foreground max-w-xl mx-auto">
              Crie sua conta em um minuto e receba pedidos pelo seu WhatsApp sem dividir o lucro.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
              <Button asChild size="lg" className="h-14 rounded-2xl px-10 font-black text-sm uppercase tracking-widest shadow-xl shadow-primary/40">
                <TrialLink origin="cta_final">
                  Testar grátis <ArrowRight className="ml-2 size-4" />
                </TrialLink>
              </Button>
              <Button
                asChild
                size="lg"
                variant="secondary"
                className="h-14 rounded-2xl px-10 font-black text-sm uppercase tracking-widest border border-border/50"
              >
                <a
                  href={whatsappUrl("Olá! Quero falar com um especialista do LigFood.")}
                  target="_blank"
                  rel="noopener"
                  onClick={() => trackEvent("whatsapp_click", { origin: "cta_final" })}
                >
                  Falar com especialista
                </a>
              </Button>
            </div>
          </div>
        </motion.div>
      </section>
    </PublicLayout>
  );
}
