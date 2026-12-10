# KONECTA AI — assistente único (9 Dezembro 2026)

## Alterações no frontend
- O chat apresenta apenas KONECTA AI; removeu-se a lista de agentes e a troca de agente do menu do chat.
- O menu lateral mantém Nova conversa e Conversas recentes.
- O logótipo gráfico KONECTA do projecto é mostrado no cabeçalho, ecrã inicial e cartão de identidade.
- O botão de anexos aceita imagens e documentos de texto TXT, MD, CSV, JSON e LOG.
- As imagens têm pré-visualização no chat e podem ser abertas em ecrã ampliado.
- O chat apresenta links clicáveis com `target=_blank` e `rel=noopener noreferrer`.
- As respostas têm botão de copiar.
- Mantém a interface de ecrã inteiro, sem navegação geral dentro do chat.

## Limites dos anexos nesta versão
- Imagens PNG, JPG/JPEG, WEBP e GIF até 4,5 MB são enviadas ao backend para análise visual.
- Documentos TXT, Markdown, CSV, JSON e LOG são extraídos no dispositivo, até 8.000 caracteres por anexo.
- PDF, DOC/DOCX e folhas de cálculo XLS/XLSX ainda não têm extracção de conteúdo nesta versão.
- As imagens anexadas são analisadas na conversa actual, mas o ficheiro binário não é guardado no histórico; a mensagem guarda apenas a referência textual ao anexo.

## Backend Supabase
- `konecta-ai-chat` ACTIVE versão 11, `verify_jwt=true`.
- `list_agents` devolve apenas KONECTA CORE como KONECTA AI.
- O backend força `agent_key=core`, mesmo que o cliente envie outra chave.
- Histórico de contexto aumentado para as últimas 30 mensagens da conversa.
- Nome obtido do perfil autenticado e instruções para responder no idioma detectado.
- Modelo de visão `@cf/meta/llama-3.2-11b-vision-instruct` para pedidos com imagem; modelo de texto habitual para chat sem imagem.
- Protecção: limite existente de 20 mensagens/24h, bloqueio de repetição idêntica após três envios em 10 minutos, recusa explícita de pedidos para criar conteúdo pornográfico/sexual explícito e instruções contra spam/assédio.
- A pesquisa Web permanece desactivada.

## Dependência de activação para imagens
A documentação Cloudflare indica que o primeiro uso do modelo Llama 3.2 Vision exige aceitação da licença e da política de utilização da Meta através de um pedido inicial com `prompt: "agree"`. Esta aceitação ainda não foi executada nesta implementação. A primeira análise de imagem pode falhar até a aceitação ser feita na conta Cloudflare.

## Verificação
- O frontend foi revisto estaticamente. O build completo Vite não foi executado porque as dependências do projecto não estavam instaladas e a instalação não terminou neste ambiente.
- O deploy Supabase da versão 11 foi confirmado como ACTIVE.
- Ainda falta publicar o ZIP frontend e testar uma conversa real com texto e imagem.
