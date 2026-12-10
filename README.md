# Meu Treino IA

![Prévia](docs/preview.png)

App pessoal de musculação com um treinador de IA (Claude). Ele monta blocos de treino a partir do seu perfil
(corpo, rotina, limitações, objetivos), acompanha cada série que você registra e ajusta os treinos toda semana
com base em evidência científica.

## Como funciona

1. **Perfil**: você conta idade, nível, objetivo, dias disponíveis, equipamento, lesões, do que gosta e sua rotina.
2. **Bloco (mesociclo)**: a IA gera um bloco de 4 a 6 semanas, com divisão, exercícios, séries, faixa de reps, RIR,
   descanso, dicas de execução, o porquê de cada exercício e **metas mensuráveis** (ex.: Supino 70 kg × 8).
3. **Treino do dia**: o app diz a carga e as reps de hoje usando **dupla progressão** (bateu o topo da faixa em
   todas as séries → sobe a carga). Você registra kg, reps e RIR; há timer de descanso e troca de exercício.
4. **Check-in semanal**: peso, sono, estresse, energia, dores. A IA analisa a semana e ajusta volume, troca exercícios
   que dão dor ou estagnaram, antecipa o deload se houver fadiga e guarda o que aprendeu sobre você na **memória**.
5. **Novo bloco**: quando o bloco acaba ou você bate as metas, a IA monta o próximo a partir do seu desempenho.
6. **Painel**: progresso do bloco, adesão, séries duras por músculo vs. faixa recomendada, séries e tonelagem por
   semana, 1RM estimado por exercício, recordes, proximidade da falha (RIR), prontidão e peso corporal. Cada
   gráfico tem um botão ⓘ com a base técnica e um ☰ com os dados em tabela.
7. **Coach**: chat para tirar dúvidas; ele conhece seu perfil, plano e histórico.
8. **Demonstrações**: cada exercício tem uma ficha com fotos animadas da execução (posição inicial ↔ final), passos,
   o porquê e um atalho para vídeos. As fotos vêm do [Free Exercise DB](https://github.com/yuhonas/free-exercise-db)
   (domínio público); a IA associa os nomes do seu plano ao catálogo uma vez e o app guarda o resultado.
9. **Lembretes**: escolha dias e horário em Perfil → Configurações e adicione os treinos ao calendário do celular
   (arquivo .ics com eventos semanais e alerta), que avisa mesmo com o app fechado.

A base científica que o coach segue está em `src/lib/knowledge.ts` (volume, frequência, proximidade da falha,
progressão, deload, seleção de exercícios, descanso, segurança).

## Rodar

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm test         # testes da lógica de progressão e das métricas
npm run build    # gera a pasta dist/ para publicar
```

## Chave da IA

Crie uma chave em https://console.anthropic.com (API Keys) e cole em **Perfil → Configurações**. Ela fica salva
só no seu aparelho e vai direto para a Anthropic. Dá para escolher o modelo (Opus 5.5 é o padrão; Sonnet 5.5 e
Haiku 5.5 são mais baratos).

## Usar no celular

O app é publicado automaticamente no GitHub Pages a cada push na `main`
(workflow em `.github/workflows/deploy.yml`): **https://guixta.github.io/Meu-treino-ia/**

Abra o link no celular → compartilhar → "Adicionar à tela inicial". O app funciona como aplicativo (PWA) e abre
offline; só a IA precisa de internet.

## Seus dados

Tudo fica no navegador do aparelho (localStorage). Use **Perfil → Configurações → Exportar backup** de vez em quando.
O backup não inclui a chave da API.
