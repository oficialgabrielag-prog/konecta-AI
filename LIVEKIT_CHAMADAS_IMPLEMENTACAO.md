# KONECTA — Chamadas LiveKit

## O que foi integrado no frontend
- Botões de chamada de voz e videochamada na área de mensagens.
- Criação da chamada através da Edge Function `konecta-calls`.
- Deteção de chamadas recebidas através do Supabase Realtime, com consulta periódica de segurança.
- Atender e recusar chamadas.
- Ligação à sala LiveKit com token emitido pelo servidor.
- Controlos de microfone, câmara e terminar chamada.
- Vídeo local e faixas de áudio/vídeo dos participantes remotos.

## Segurança
As credenciais `LIVEKIT_API_KEY` e `LIVEKIT_API_SECRET` continuam exclusivamente no Supabase Edge Functions Secrets. Não as colocar no frontend nem no ficheiro `.env` público.

A interface chama a função `konecta-calls` com a sessão autenticada do utilizador. O servidor valida o utilizador e emite o token LiveKit.

## Dependência do SDK
O SDK de browser `livekit-client` v2.26.3 é carregado sob demanda a partir de `https://esm.sh/livekit-client@2.26.3`, para não alterar o lockfile existente do projeto.

## Configuração necessária no Supabase
Confirmar em Project Settings → Edge Functions → Secrets que existem:
- `LIVEKIT_URL`
- `LIVEKIT_API_KEY`
- `LIVEKIT_API_SECRET`

Não partilhar os valores destas credenciais.

## Testes ainda necessários
1. Entrar na KONECTA com duas contas diferentes, em dois dispositivos/navegadores.
2. Fazer uma chamada de voz e confirmar áudio nos dois sentidos.
3. Fazer uma videochamada e confirmar câmara nos dois sentidos.
4. Testar permissões de microfone/câmara, recusar e terminar chamadas.
5. Confirmar comportamento com a aplicação em segundo plano.

A integração foi aplicada ao código-fonte. Ainda não foi feito deploy nem teste real entre dois utilizadores. O ambiente desta edição não tem as dependências do projeto instaladas e não conseguiu descarregá-las, por isso não foi possível executar o build completo aqui.


## Histórico de chamadas no chat
- A conversa carrega os registos persistidos em `public.konecta_calls`, filtrados pelo `conversation_id`.
- O histórico atualiza em tempo real através de Supabase Realtime.
- Cada registo mostra tipo de chamada, data e hora, direção, estado (efetuada, recebida, perdida, recusada, cancelada ou em curso) e duração quando o campo estiver disponível.
- Os registos são lidos da base de dados; não são exemplos ou dados simulados.
- A duração é persistida em `duration_seconds` pelo backend, calculada a partir de `started_at`, que só é definido depois de ambos os participantes entrarem na sala LiveKit.

## Atualização LiveKit + Supabase (versão 6 do backend)
- Os botões de chamada de voz e videochamada ficam no cabeçalho do chat e acionam o gestor de chamadas.
- A interface distingue `A chamar…` (destinatário ainda não aceitou), `A estabelecer ligação…` (aceitou, mas ainda não entrou na sala LiveKit) e `Em curso` (o outro participante entrou na sala LiveKit).
- O cronómetro do cliente só começa quando o outro participante aparece na sala LiveKit.
- O frontend notifica a Edge Function com a ação `joined` quando o participante remoto entra. O backend grava `joined_at` para cada participante e só preenche `konecta_calls.started_at` quando ambos entraram. A duração persistida é calculada a partir desse início real.
- A Edge Function `konecta-calls` foi atualizada e está ACTIVE na versão 6, com as ações adicionais `joined`, `expire` e `cancel`. Mantém `verify_jwt=true`.
- Chamadas sem resposta podem ser marcadas como `missed` depois de `ringing_expires_at` (60 segundos) quando um dos clientes está ativo e verifica a expiração. Não foi configurado um scheduler/cron de fundo; se ambos os utilizadores estiverem offline, a expiração só será processada quando um cliente voltar a verificar a chamada.
- As tabelas `konecta_calls`, `konecta_call_participants` e `konecta_call_events` estão na publicação `supabase_realtime`.
- O projeto LiveKit KONECTA tem uma API key registada. Os valores secretos não são lidos nem expostos pelo frontend; a Edge Function continua a depender dos secrets `LIVEKIT_URL`, `LIVEKIT_API_KEY` e `LIVEKIT_API_SECRET` no Supabase.

## Verificação e limitações
- Sintaxe TSX validada para `Messages.tsx` e `KonectaCallManager.tsx`.
- A Edge Function foi publicada no Supabase e a versão 6 foi confirmada após o deploy.
- O build completo do frontend e um teste real de áudio/vídeo com dois utilizadores ainda precisam de ser executados num ambiente com as dependências instaladas e dois utilizadores autenticados.
- O frontend deste ZIP ainda precisa de ser publicado no alojamento da KONECTA para os novos botões e ecrãs aparecerem no site.


## Atualização de chamadas recebidas, toque e histórico (10/12/2026)
- Histórico por conversa: lista persistida em `konecta_calls`, atualizada por Supabase Realtime; o bloco também apresenta estado vazio quando ainda não existem chamadas.
- Toque enquanto a KONECTA está aberta: o gestor de chamadas toca repetidamente e usa vibração quando o navegador/dispositivo permite; o toque termina ao atender, recusar ou encerrar.
- Push de chamadas: a Edge Function `send-push` versão 14 aceita o segredo interno já enviado pelo dispatcher SQL, inclui `notification_type`, tag única por chamada e mantém notificações audíveis/vibratórias do sistema (`silent: false`, `requireInteraction`).
- O dispatcher SQL encaminha notificações `target_type='call'` para `/messages`, para que o gestor de chamadas encontre a chamada pendente quando a aplicação for aberta.
- Interface: removida a referência técnica ao nome do fornecedor; os estados apresentados são próprios da KONECTA.
- Limite de plataforma: Web Push não permite escolher nem forçar o toque nativo personalizado do telemóvel. Em segundo plano/fechada, o som e a vibração dependem das definições de notificação do Android e do navegador; com a página aberta, o toque contínuo é gerido pela KONECTA.

- Expiração automática: `pg_cron` executa `public.expire_stale_konecta_calls()` a cada minuto. Chamadas não atendidas passam a `missed` mesmo que ambos os utilizadores estejam offline; a tarefa foi ativada em produção.
