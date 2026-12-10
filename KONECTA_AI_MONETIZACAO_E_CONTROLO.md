# KONECTA AI — Monetização e controlo administrativo

## Implementado no Supabase
- `konecta_ai_user_controls`: estado activo/pausado, motivo, mensagem e auditoria básica.
- `konecta_ai_user_notices`: notificações in-app de pausa, retoma, mensagens administrativas e lembretes mensais.
- `konecta_ai_billing_accounts`: valor mensal fixo de 2.000 Kz, pagamento Express para +244 976 848 444, data da primeira conversa, vencimento, estado e confirmação administrativa.
- `konecta-ai-chat` v12: acção `get_ai_status`, bloqueio de conversas quando o administrador pausa o utilizador, início do período mensal na primeira conversa e eventos SSE `billing` / `billing_reminder`.
- `konecta-admin-ops` v6: acções `ai_user_pause`, `ai_user_resume`, `ai_user_message`, `ai_billing_list` e `ai_billing_confirm`.

## Interface
- Rodapé ticker horizontal com quota mensal e número Express.
- Avisos in-app para pausa/retoma e lembrete de contribuição.
- Painel administrativo em Admin > Agentes Inteligentes para listar utilizadores que já iniciaram conversa, pausar/retomar a actividade e confirmar pagamentos.

## Regra do ciclo mensal
A data inicial é criada quando o utilizador envia a primeira mensagem e a data de vencimento é um mês depois. Ao chegar ao vencimento, o backend muda o estado para `due` e gera um aviso; repete o lembrete no máximo uma vez a cada 24 horas até o administrador confirmar o pagamento. A confirmação manual inicia o próximo período mensal.

## Importante
O pagamento é manual, sem API de pagamentos. A confirmação no painel pressupõe que o administrador verificou o recebimento real por Express. Nesta versão, o vencimento gera lembretes, mas não bloqueia automaticamente o chat; a pausa administrativa é um controlo separado.

## Deploy
O backend Supabase já está publicado. Publicar este ZIP no frontend (raiz `konecta_src`) para activar o rodapé e o painel administrativo. Build integral ainda precisa de ser executado no ambiente com as dependências instaladas.
