# KONECTA AI — persistência e análise de imagens

## Alterações
- Criado bucket privado `konecta-ai-attachments` no Supabase, com limite de 4,5 MB e tipos MIME limitados.
- RLS do Storage restringe upload, leitura e eliminação à pasta cujo primeiro segmento é o UUID do próprio utilizador.
- O frontend guarda a imagem no Storage antes de enviar a mensagem e envia apenas metadados do anexo ao backend.
- O backend grava os metadados em `konecta_ai_chat_messages.attachments`.
- Ao reabrir uma conversa, o frontend carrega os metadados, gera URL assinada temporária e volta a apresentar a imagem no histórico.
- A Edge Function `konecta-ai-chat` versão 16 envia a imagem no campo `image` da chamada Workers AI, mantendo o histórico textual no campo `messages`.

## Limitações e passo de activação
- Imagens enviadas antes desta alteração que nunca foram guardadas no Storage não podem ser recuperadas retroactivamente.
- A primeira utilização de `@cf/meta/llama-3.2-11b-vision-instruct` exige que o proprietário da conta aceite a licença Meta/Acceptable Use Policy no Cloudflare, conforme a documentação oficial. Essa aceitação não foi feita automaticamente.
- A compilação completa do frontend não foi executada neste ambiente, pois as dependências do projecto não estão instaladas.
