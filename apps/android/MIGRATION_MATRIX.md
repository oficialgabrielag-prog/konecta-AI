# KONECTA Android — matriz de migração

Esta matriz acompanha a migração do catálogo de domínios existente em `src/domains/ecosystem.ts`. A presença de um ecrã ou de uma entrada de navegação não significa que a funcionalidade esteja concluída.

| Domínio web existente | Destino Android | Estado |
|---|---|---|
| Core, autenticação e perfis | Sessão Supabase, ecrãs nativos, perfis | Fundação parcial; Turnstile no login em integração |
| Feed e publicações | Lista nativa, paginação, publicação e interações | Leitura inicial parcial |
| Reels e vídeos | Player nativo, biblioteca e vídeos com música | Por migrar; sem separador Reels na navegação principal |
| Música | Reprodução, seleção e sincronização de áudio | Por migrar |
| Mensagens | Conversas Supabase Realtime, anexos e estados | Por migrar |
| Chamadas | Integração LiveKit e permissões Android | Por migrar |
| Comunidades | Listas, detalhe, membros, regras e feed | Por migrar |
| Organizações | Páginas, membros, documentos e publicações | Por migrar |
| Eventos | Agenda, detalhe e inscrições | Por migrar |
| Desafios e ideias | Criação, candidaturas, votação e detalhe | Por migrar |
| Projetos | Equipas, tarefas, marcos e progresso | Por migrar |
| Biblioteca digital | Catálogo, autores, livros e PDFs | Por migrar |
| Leitor de livros | Leitura, capítulos e progresso | Por migrar |
| Comércio e planos | Planos, subscrições e benefícios | Por migrar |
| Pagamentos | Fluxos PayPal e métodos configurados na plataforma | Por migrar |
| Segurança e verificação | Didit, bloqueios, denúncias e permissões | Por migrar |
| Moderação e IA | Serviços existentes e revisão de conteúdo | Por migrar |
| Notificações | Push Android e notificações em tempo real | Por migrar |
| Administração | RBAC, gestão e métricas | Por migrar |
| Analytics | Indicadores reais da plataforma | Por migrar |
| Infraestrutura e integrações | Cloudinary/R2, Google Drive, links e partilha | Por migrar |
| Acessibilidade e idiomas | PT-AO, inglês e preferências de acessibilidade | Por migrar |

## Critério de conclusão por módulo

1. Reutilizar o contrato e as tabelas existentes; não criar tabelas duplicadas.
2. Implementar interface nativa, estados de carregamento, vazio, erro e falta de rede.
3. Preservar RLS, autenticação e permissões; nunca incluir chaves de serviço no APK.
4. Validar em Android real, incluindo versões e tamanhos de ecrã diferentes.
5. Só depois marcar o módulo como concluído.

## Limites actuais

- O branch de desenvolvimento é isolado da `main`; a versão web não é alterada.
- A aplicação não usa WebView como contentor da plataforma. A WebView está reservada ao desafio Cloudflare Turnstile, para preservar o controlo anti-bot que a versão web exige.
- Não existe APK compilado e validado ainda. A workflow de CI foi adicionada, mas a execução não ficou verificável nesta sessão.
