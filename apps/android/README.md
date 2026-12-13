# KONECTA — Android nativo

Esta aplicação é a implementação Android nativa da plataforma web existente neste repositório. O código web original permanece na raiz e não é substituído por uma WebView.

## Estado

- Fundação Expo / React Native criada em `apps/android`.
- Identificador Android preservado: `ao.konecta.app`.
- Cliente Supabase nativo com persistência de sessão no armazenamento da aplicação.
- Primeira fatia de implementação: estrutura de autenticação, sessão persistente e leitura do feed publicado. A autenticação nativa ainda precisa da integração do desafio anti-bot usado pela versão web.
- Navegação inicial preparada para Feed, Explorar, Criar, Mensagens e Perfil.
- Os ecrãs ainda marcados como em migração são marcadores explícitos, não funcionalidades concluídas.
- Sem AdMob.
- Sem base de dados local fictícia, sem alterações ao esquema Supabase e sem credenciais de service role no cliente.

## Configuração

1. Copiar `.env.example` para `.env`.
2. Definir `EXPO_PUBLIC_SUPABASE_URL` e a chave pública anon do projeto.
3. Instalar dependências com `npm install`.
4. Executar `npx expo install --fix` para alinhar os módulos Expo com o SDK instalado.
5. Validar com `npx expo-doctor` e `npx tsc --noEmit`.
6. Gerar APK de teste com EAS Build usando o perfil `preview`.

## Migração funcional

A migração deve continuar módulo a módulo, consultando os serviços e contratos reais já existentes na versão web. Não copiar componentes DOM, CSS, APIs do navegador ou chamadas que dependam de `window`, `document`, `File` e `localStorage` diretamente para React Native.

### Módulos por migrar e validar

- Registo, confirmação de e-mail, recuperação de palavra-passe e desafio anti-bot compatível com Android.
- Feed completo: paginação, histórias, reações, comentários, partilhas, favoritos, denúncias e moderação.
- Perfis, seguidores, pesquisa e descoberta.
- Publicação de texto, fotografia, vídeo e áudio; upload seguro para o fornecedor já usado pela plataforma.
- Mensagens, anexos, presença, notificações push e chamadas.
- Comunidades, organizações, eventos, desafios, ideias e projetos.
- Biblioteca digital, leitor PDF e livros de autores.
- Destaques, planos, pagamentos e verificação Didit.
- Painel administrativo e permissões RBAC.

Cada módulo só deve ser marcado como concluído depois de integrar o serviço real, tratar estados de erro/offline/permissões e passar testes em dispositivo Android.

## Compilação

O APK ainda não foi compilado nem testado. O projeto precisa da instalação das dependências, validação de compatibilidade e configuração do projeto EAS antes da primeira compilação verificável.
