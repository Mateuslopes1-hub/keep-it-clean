# Keep it Clean! - Especificação

**Objetivo:** dividir as tarefas de limpeza da casa entre a família, com rodízio automático semanal, mostrando o que cada pessoa tem a fazer e o que já foi feito.

**Quem usa:** de 2 a 4 pessoas da mesma casa, cada uma no seu celular Android, vendo os mesmos dados.

## Telas
Barra inferior com 4 abas: Início, Família, Tarefas, Mais.
1. **Entrada (primeiro uso):** criar uma casa (nome, membros, código de 6 letras) ou entrar com código e escolher o nome.
2. **Início:** anel do estado da casa hoje (um segmento por pessoa), aplausos recebidos, "Seu dia" com o número que gira e a próxima tarefa, pedidos de troca, atalhos (tarefa avulsa, produtos, números), suas tarefas de hoje, desafio da semana, mapa de cômodos ("limpo hoje", "há 3 dias") e fechamento da semana.
3. **Detalhe da tarefa:** cômodo, esforço, frequência, responsável, etapas (subtarefas), cronômetro, fotos de antes e depois, concluir, pedir troca, editar.
4. **Família:** placar da semana em pontos (nível e sequência de cada um), conquistas, hoje na casa, atividade com aplausos; semana de cada pessoa; histórico de 4 semanas.
5. **Tarefas:** carga de esforço por pessoa (esta semana e a próxima), tarefas diárias, em dias fixos, mensais e avulsas; criar e editar (frequência, esforço, tarefa fixa, etapas).
6. **Mais:** cartão do perfil com nível; Casa (membros e código, rodízio, desafio, ausências e férias, produtos de limpeza); Você (conquistas, números do mês); App (lembretes, aparência, sons e vibração, dados e backup, sobre).
7. **Celebração** ao concluir todas as suas tarefas do dia.

## Fluxo principal
Abrir o app no Início, ver o estado da casa e a sua próxima tarefa, concluir. Todos veem a atualização em segundos.

## Funcionalidades
- Rodízio equilibrado por esforço (leve 1, médio 2, pesado 3, vezes as ocorrências na semana), girando a ordem das pessoas toda semana ou a cada duas; semana começando na segunda ou no domingo. Cálculo determinístico em todos os celulares.
- Tarefas diárias, em dias fixos, mensais (dia 1 a 28) e avulsas (uma data); tarefas fixas de uma pessoa; etapas dentro da tarefa.
- Ausências e férias: nos dias de ausência, as tarefas passam para o próximo da ordem.
- Troca de tarefa em um dia, com aceite.
- Pontos (10 por nível de esforço), 5 níveis (Aprendiz a Mestre da Faxina), 11 conquistas, sequência de dias com tudo feito.
- Desafio da semana com meta da casa (70 a 100%) e recompensa combinada; fechamento semanal com resultado e vencedor.
- Aplausos nas conclusões dos outros; celebração com som sutil ao fechar o dia.
- Lista compartilhada de produtos de limpeza (acabou / comprado), com envio da lista.
- Cronômetro por tarefa e fotos de antes e depois (reduzidas a 1280 px, JPEG).
- Números do mês: por pessoa, por cômodo, últimas 4 semanas e tempo médio por tarefa.
- Lembretes: manhã, aviso de pendências à noite (inclui pedidos de troca) e lembrete do desafio no domingo às 18h.
- Aparência (tema e 4 cores de destaque), sons e vibração desligáveis, membros com administrador, novo código, exportar backup e apagar histórico.
- Limite: pedidos de troca e aplausos não chegam na hora ao celular de outra pessoa com o app fechado (exigiria push); aparecem ao abrir o app e no aviso da noite.

## Direção visual
"Porcelana": minimalista, refinado e premium. Branco frio, linhas finas, muito respiro, números grandes e finos, Instrument Sans, azul só em detalhes (ver `direcao.md`). Substituiu a direção "Embalagem de sabão" após a primeira versão do protótipo, a pedido do usuário. Segue o tema do celular. Textos neutros e formais.

## Dados
- Guardados no Supabase (plano gratuito), em um projeto exclusivo do app: casas, membros, tarefas, conclusões e trocas. Sincronização em tempo real entre os celulares.
- Cópia local no celular (Preferences, chave `kic.cache.v1`) para abrir sem internet. Conclusões feitas sem internet ficam na fila e são enviadas quando a conexão volta.
- Atualizações do app não apagam nada: os dados ficam no Supabase e a cópia local tem versão e migração.

## Permissões Android
- Internet (padrão, não aparece para o usuário): sincronizar com o Supabase.
- Notificações (pedida no Android 13+ ao ativar o lembrete): lembrete diário e aviso das 20h.
- Vibração (normal, não aparece para o usuário): toque sutil ao concluir.

**applicationId:** `com.mateus.keepitclean` (não muda depois da primeira publicação). Nome embaixo do ícone: "Keep it Clean"; dentro do app: "Keep it Clean!".

## O que não será feito (e alternativa)
- Widget na tela inicial: não é viável neste fluxo. Alternativa: o lembrete diário com as tarefas do dia.
- Versão para iPhone: este estúdio gera só Android. Alternativa: o protótipo funciona no navegador para consulta.
- Login com senha: a entrada é por código da casa, sem senha. Quem tiver o código consegue entrar, então ele deve ficar só na família.

## Suposições a confirmar
- O projeto gratuito do Supabase pausa depois de 7 dias sem nenhum uso; com uso diário isso não acontece. Se pausar, basta reativar no painel.
- No protótipo, os dados são de exemplo e ficam só no navegador; a ligação com o Supabase entra na publicação.
- Família de exemplo no protótipo: Mateus e mais três membros fictícios (Ana, Beto, Clara), trocados pelos nomes reais ao criar a casa.

## Aprovação
- Aprovado pelo usuário em 01/12/2026, na versão 5 do protótipo, com dois ajustes pedidos na própria aprovação: cores mais vivas e foto de perfil. Aplicados na versão 6 (artefato b1f6d284, versão 1796179419-1148).

## Publicação
- Repositório: Mateuslopes1-hub/keep-it-clean, público (necessário para o GitHub Pages gratuito).
- Supabase: projeto "keep-it-clean" (gqaqefidmocmnykycpvk, sa-east-1), na organização LABAREDA Gastronomia. Tabelas casas e itens com RLS ligado e sem políticas; acesso só pelas funções kic_criar_casa, kic_entrar_casa, kic_puxar, kic_gravar e kic_trocar_codigo, que exigem o id e o segredo da casa (o segredo é obtido com o código). O aviso do Supabase sobre funções executáveis sem login é esperado nesse desenho.
- Sincronia: itens por tipo e chave, envio só do que mudou, aviso aos outros celulares por Realtime broadcast e busca a cada 30 s com o app aberto; sem internet, as alterações ficam pendentes e são enviadas depois. Ficam só no celular: quem é "você", tema, cor de destaque, sons, vibração, lembretes e cronômetros.
- Publicado em 02/12/2026: versão 1.0.0 (build 2). Página de download: https://mateuslopes1-hub.github.io/keep-it-clean/ . APK: https://github.com/Mateuslopes1-hub/keep-it-clean/releases/latest/download/keepitclean.apk
- Assinatura: chave fixa (alias keepitclean, SHA-256 2A:4E:D6:80:...:AC:B9), segredos KEYSTORE_BASE64 e KEYSTORE_PASSWORD no repositório; backup entregue ao usuário.
