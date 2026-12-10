# KONECTA AI — implementação

## Interface
- Novo separador `KONECTA AI`, disponível no menu principal para utilizadores autenticados.
- Interface baseada na referência fornecida: cabeçalho branco, logótipo K azul, indicador Online, balões azul/branco e composer fixo.
- O chat não mistura mensagens privadas entre utilizadores.
- Streaming SSE apresentado progressivamente.
- Conversas e mensagens são guardadas nas tabelas `konecta_ai_chat_conversations` e `konecta_ai_chat_messages`; o menu lateral lista conversas recentes.
- Sem imagens geradas, galerias, cards de media ou pesquisa na Web.

## Agentes
- Lista de agentes activos carregada de forma autenticada a partir da Edge Function.
- KONECTA CORE fica como acesso inicial; restantes agentes requerem concessão Premium.
- CYBER GUARD não é apresentado porque permanece pausado/desactivado.
- A conversa começa de novo ao trocar de agente para não misturar o contexto de especialistas.

## Premium manual
- O utilizador pode submeter um pedido de acesso; o estado fica pendente.
- Novo painel administrativo lista pedidos e permite aprovar ou rejeitar.
- Aprovação cria acesso com validade configurável (7, 30, 90, 180 ou 365 dias).
- O acesso é concedido exclusivamente no servidor após validação de `admin`/`super_admin`.
- Não foi criada integração de pagamento nem activação automática.

## Edge Functions publicadas no Supabase
- `konecta-ai-chat`: versão 5 ACTIVE, `verify_jwt=true`.
  - Removeu pesquisa Web.
  - Adicionou acção autenticada `list_agents`, que devolve agentes activos e estado de acesso/pedido Premium do utilizador.
  - Usa o modelo e system prompt configurados para cada agente.
  - Verifica concessão Premium no servidor antes de permitir agentes pagos.
  - Mantém streaming e histórico.
- `konecta-admin-ops`: versão 3 ACTIVE, `verify_jwt=true`.
  - Preservou `users`, `support` e `reply_support`.
  - Adicionou `premium_requests`, `review_premium_request` e `revoke_premium_access`.
  - Todas as acções exigem papel administrativo validado no servidor.

## Validação e limites
- Os cinco ficheiros TS/TSX alterados passaram transpilação/sintaxe TypeScript.
- Não foi possível executar o build integral Vite porque o ZIP não inclui `node_modules` e o ambiente não tem dependências instaladas.
- Não foi feito teste end-to-end autenticado na interface.
- O frontend está preparado no código-fonte deste pacote, mas ainda precisa de ser publicado no alojamento da KONECTA para aparecer no site em produção.


## Actualização adicional — conhecimento, menu de agentes e Premium (09/12/2026)
- O KONECTA CORE recebeu uma instrução de sistema própria, deixando de responder como ferramenta genérica de orquestração.
- O contexto da IA descreve a KONECTA como plataforma digital/social e documenta Feed, vídeos, destaques, perfis, descoberta, mensagens, notificações, comunidades, organizações, projectos, eventos, biblioteca e música.
- O backend consulta `profiles` para obter `display_name` ou `username` e disponibiliza o nome ao agente autenticado sem expor email ou identificadores.
- A IA pode recomendar links internos oficiais para as rotas conhecidas da KONECTA. A pesquisa Web permanece desactivada.
- O menu de agentes foi colocado no cabeçalho do chat (ícone de menu), sem reintroduzir a navegação global.
- O preço de referência apresentado no chat e no painel administrativo é 5.000 Kz/mês. A confirmação e activação continuam manuais.
- O chat actualiza o estado dos acessos periodicamente e ao regressar ao separador; após aprovação, o agente aparece sem novo pedido.
- `konecta-ai-chat` foi publicada na versão 7 ACTIVE.
- `konecta-admin-ops` foi publicada na versão 4 ACTIVE. A aprovação actualiza um acesso activo existente em vez de falhar por duplicação; em caso de falha, o pedido regressa a pendente.
- O frontend deste ZIP ainda necessita de deploy e teste no navegador. O build completo não foi executado neste ambiente.
