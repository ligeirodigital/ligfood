# Funções do LigFood (projeto Supabase "Clientes", schema `ligfood`)

- `ligfood-whatsapp` — conexão do WhatsApp de cada restaurante (QR Code, código, status, desconectar). Chamada pelo painel.
- `ligfood-evolution-webhook` — recebe as mensagens (via roteador `evolution-router` do projeto "Pessoal"), grava as conversas e responde com IA (Gemini).
- `_shared/evo.ts` — acesso ao servidor Evolution pela ponte `evolution-proxy` (projeto "Pessoal"); a chave da Evolution não fica aqui.

Chave da IA: secret `GEMINI_API_KEY` nas Edge Functions do projeto Clientes. Modelo em `ligfood.config.gemini_model`.
