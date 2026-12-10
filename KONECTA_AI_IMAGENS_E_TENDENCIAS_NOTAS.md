# KONECTA AI — imagens, histórico e tendências

## Estado da implementação

- A interface `src/domains/ai/components/KonectaAIChat.tsx` envia imagens como `data:image/...;base64,...` para a Edge Function `konecta-ai-chat` e guarda o ficheiro no bucket privado `konecta-ai-attachments`.
- Ao reabrir uma conversa, o frontend lê `attachments` da mensagem e pede um signed URL temporário para voltar a mostrar a imagem.
- O backend `konecta-ai-chat` está publicado na Supabase como versão 17 (ACTIVE) nesta entrega. A versão selecciona `@cf/meta/llama-3.2-11b-vision-instruct` quando recebe imagem e envia a imagem no campo `image`, em conjunto com `messages`, conforme o exemplo oficial da Cloudflare.
- A mesma versão inclui consulta sob pedido a indicadores de actividade da KONECTA dos últimos 30 dias (publicações, vídeos/reels, livros, música, organizações, eventos e projectos).
- A migração `supabase/migrations/20261209163500_konecta_ai_attachments_storage.sql` documenta a criação idempotente do bucket privado e as políticas por utilizador. A base de produção já tinha o bucket e as políticas quando foram inspeccionados.

## Atenção antes de publicar o frontend

1. Aplicar migrações pendentes apenas depois de rever o histórico de migrações do ambiente.
2. Instalar dependências com o gestor de pacotes definido pelo projecto e executar `npm run build` ou o comando equivalente.
3. Fazer teste com uma conta normal: enviar JPG/PNG/WEBP, confirmar a resposta visual, reabrir a conversa e confirmar que a imagem reaparece.
4. Fazer teste de tendências e comparar os indicadores com os registos reais. Algumas métricas são aproximações: por exemplo, uso de música através de utilizações em vídeos e interesse em livros através de avaliações/vendas/cliques.

## Segurança

- Não substituir `CLOUDFLARE_API_TOKEN`: a credencial actual é partilhada pelos agentes existentes.
- Não adicionar tokens ao frontend, a `.env.example` ou ao ZIP.
- O bucket de anexos é privado; cada utilizador só pode ler, inserir e apagar ficheiros na sua própria pasta (`auth.uid()`).
