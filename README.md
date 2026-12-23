# 📚 Rotina de Estudos

App web para organizar os estudos da semana: gera um cronograma a partir das disciplinas
cadastradas, distribui as horas por peso e tem um timer Pomodoro que registra o tempo estudado.

- **Stack:** HTML + CSS + JavaScript puro (módulos ES) na interface; **Electron** como app desktop.
- **Persistência:** `localStorage` (com exportação/importação em JSON para backup).
- **Testes:** executor de testes nativo do Node (`node --test`).

## Instalar o programa (Windows)

Os executáveis gerados ficam em `dist/`:

| Arquivo | Para quê |
|---|---|
| `Rotina-de-Estudos-Setup-2.0.0.exe` | **Instalador**: escolhe a pasta, cria atalhos na Área de Trabalho e no Menu Iniciar e aparece em "Adicionar ou remover programas". |
| `Rotina-de-Estudos-Portatil-2.0.0.exe` | **Portátil**: um único `.exe` que roda sem instalar (ex.: num pendrive). |

> Como o executável não tem assinatura digital, o Windows SmartScreen pode mostrar
> "O Windows protegeu o computador". Clique em **Mais informações → Executar assim mesmo**.

**Onde ficam os dados:** `%APPDATA%\Rotina de Estudos` (menu **Arquivo → Abrir pasta de dados**).
Desinstalar o programa não apaga esses dados. Faça backup em **Ajustes → Exportar JSON**.
Os dados da versão web (navegador) não são compartilhados com o app desktop: exporte lá e importe aqui.

Recursos do app desktop: janela própria com ícone, e a faixa do topo serve de barra de título (os botões
minimizar/maximizar/fechar acompanham o tema). Também: atalhos (Ctrl+1…6 para as abas, Ctrl+, para Ajustes),
uma única instância aberta por vez, tamanho e posição da janela lembrados, links externos abertos no
navegador padrão e timer Pomodoro pontual mesmo com a janela minimizada.

### Voltar para a versão antiga
A interface anterior (1.6.4) está guardada na tag `v1.6.4`, e os executáveis dela continuam em
`dist/`. O formato dos dados é o mesmo, então dá para alternar entre as duas sem perder nada. Basta
instalar o `Rotina-de-Estudos-Setup-1.6.4.exe` ou, pelo código (com as mudanças atuais já em um commit):

```bash
git switch --detach v1.6.4   # abre a antiga
git switch visual-novo                    # volta para a nova
```

### Aba Hoje (painel)
- **Semana (topo)**: um botão por dia, com o tempo estudado e o planejado. Clicar mostra o plano daquele dia.
- **Plano do dia**: a faixa colorida mostra o dia em escala (largura = tempo planejado, preenchimento = tempo
  estudado, linha vermelha = agora). Abaixo, cada disciplina com horário sugerido (a partir do "Horário de
  início dos estudos" em Ajustes), progresso e botões para estudar (▶) e editar as informações (✎). A caixa
  de seleção é marcada automaticamente quando a meta do dia é cumprida.
- **Foco**: timer em anel, com um bloquinho para cada ciclo da meta diária.
- **Disciplinas**: estudado e planejado na semana para cada disciplina.
- **Rotina da semana**: os sete dias em colunas (altura = tempo planejado) e o botão "Gerar nova semana".

## Desenvolvimento

Pré-requisito: [Node.js](https://nodejs.org) 18 ou mais recente.

```bash
npm install        # instala Electron e electron-builder (só para o app desktop)
npm start          # abre o app desktop em modo desenvolvimento
npm run web        # alternativa: versão web em http://localhost:5173 (não precisa de npm install)
npm run dist       # gera o instalador e o portátil em dist/
npm run dist:dir   # gera só a pasta dist/win-unpacked (mais rápido, para testar)
npm run icone      # regera build/icon.png
```

### Rodar os testes

```bash
npm test
```

## Como usar

0. **Cronogramas** → ao abrir o app, escolha qual cronograma usar (ou crie um novo com nome). Cada cronograma tem disciplinas, rotina, histórico e ajustes próprios. A aba **Cronogramas** (Ctrl+6) ou o nome no rodapé da barra lateral permitem trocar, renomear ou excluir.
1. **Ajustes** → defina as horas disponíveis por dia (0 = folga), a granularidade (ex.: blocos de 30 min) e o tempo mínimo por disciplina.
2. **Disciplinas** → cadastre nome, peso, dias por semana, dias fixos (ex.: dia da aula), informações e cor.
   Em **Método de planejamento**, escolha **Por horas (peso)** (método original) ou **Por páginas/tópicos**:
   informe a quantidade total e em quantos meses quer terminar, e o app calcula a cota de cada estudo
   (`quantidade ÷ (30/7 × dias por semana × meses)`; ex.: 500 páginas, 5x/semana, 5 meses ≈ 4,67 por estudo).
   A cota aparece no cartão da disciplina e no plano de Hoje (`src/logic/metas.js`). Disciplinas por
   páginas/tópicos **não ocupam as horas do dia**: o total do dia é dividido só entre as disciplinas por
   horas. No plano de Hoje e na grade da semana, uma linha separa os dois grupos.
3. **Hoje** → veja as disciplinas do dia, a grade da semana e o resumo. "🎲 Gerar nova semana" sorteia outra distribuição.
4. **Pomodoro** → escolha a disciplina (as de hoje aparecem primeiro) e estude. Cada foco vira uma sessão no histórico. Há sessões rápidas (foco, pausa curta, pausa longa), um resumo do dia, o progresso da meta diária de ciclos, os ciclos da semana e o **Modo foco**, que esconde o resto da tela (Esc para sair).
5. **Histórico** → períodos de 7/30/90 dias: sequência atual, horas por semana, distribuição por disciplina (rosca), meta do período (planejado × estudado), calendário de consistência das últimas 20 semanas com a maior sequência, últimas sessões ("Ver todas" lista e permite apagar), insights e exportação CSV.
6. **Ajustes** → menu por seções (Geral, Notificações, Pomodoro, Rotina e metas, Aparência, Dados e backup, Sobre). As mudanças ficam pendentes até **Salvar alterações**; **Restaurar padrões** vale só para a seção aberta. Em Geral: seu nome na saudação, quais indicadores de progresso aparecem em Hoje e se o app abre em Hoje ou na última aba.

## Estrutura

```
index.html
styles/               base.css (cores, tipografia, esqueleto), componentes.css, telas.css (por aba)
server.js             servidor estático da versão web
electron/main.js      processo principal do app desktop (janela, protocolo app://, menu)
build/icon.png        ícone (gerado por scripts/gerar-icone.js)
dist/                 executáveis gerados (npm run dist)
src/
  logic/              ← regras de negócio puras (sem DOM), testáveis no Node
    cronograma.js     Função 1: distribuição das disciplinas nos dias
    horas.js          Função 2: horas por disciplina no dia (maior resto) + pomodoros
    plano.js          junta cronograma + horas + repasses num plano semanal
    timer.js          máquina de estados do Pomodoro (baseada em timestamps)
    indice.js         índice das sessões por data (somas rápidas para as telas)
    estatisticas.js   números do Histórico (sequência, distribuição, calendário, meta do período)
    sessoes.js        tempo estudado, sequência de dias, estatísticas, CSV
    redistribuicao.js saldo não cumprido → próximos dias
    validacao.js      validação de disciplina e configuração
    estado.js         formato dos dados, padrões, normalização (importação)
    datas.js, rng.js  datas (semana começa na segunda) e gerador com semente
  storage.js          localStorage + backup JSON
  ui/                 interface: uma aba por arquivo, cada uma com `render…` (desenha) e `ligar…` (eventos)
    store.js          estado, salvamento e cálculos em cache
    pintar.js         atualiza na página só o que mudou + registro único de eventos
    componentes.js    peças de HTML repetidas
    relogio.js        mostradores do timer
  main.js             navegação por abas e laço do timer
tests/                testes unitários (node:test)
```

## Decisões de projeto

### Função 1: distribuição (`src/logic/cronograma.js`)
1. Os **dias fixos** são alocados primeiro. Dias fixos que caem em folga são ignorados, com aviso.
2. As disciplinas com mais dias a escolher (e as mais pesadas) escolhem primeiro. Para cada uma são
   avaliadas **todas** as combinações de dias livres (no máximo C(7,3) = 35), com o custo
   `espalhamento + carga + ruído`:
   - **espalhamento**: desvio dos intervalos entre os dias em relação ao ideal (7/k), considerando a semana
     circular. Por isso seg/qua/sex ganha de seg/ter/qua;
   - **carga**: desequilíbrio da soma dos pesos de cada dia, **por hora disponível**. Com horas iguais,
     isso equivale a comparar as somas de pesos; com um sábado de 4h, o sábado recebe metade da carga;
   - **ruído**: pequena aleatoriedade para variar entre opções quase equivalentes.
3. Um **refinamento local** move dias (não fixos) entre disciplinas enquanto o custo total cair.
4. Tudo usa um gerador com **semente**, salva junto do cronograma. Mesma semente e mesmas disciplinas
   dão a mesma semana; só "Gerar nova semana" sorteia outra semente. Depois de editar disciplinas, o app
   pergunta se deve regenerar (mantendo a semente).
5. **Avisos**: disciplina pedindo mais dias que os disponíveis (é alocada em todos os disponíveis), dias
   fixos em excesso, semana inteira de folga etc.

### Função 2: horas (`src/logic/horas.js`)
- `h_i = p_i / Σp · H_d`, convertido em blocos da granularidade pelo **método do maior resto**. Empates
  no resto favorecem o maior peso. A soma fecha **exatamente** em `H_d`.
- **Mínimo por dia** (opcional): quem ficaria abaixo dele recebe o mínimo e o restante é redistribuído
  entre as demais. Se o mínimo não couber, o app avisa e o ignora.
- Se `H_d` não for múltiplo da granularidade (ex.: 1h45 com blocos de 30), os minutos que sobram vão para
  a disciplina de maior peso, e a soma continua fechando.
- **Tempo máximo por dia** (opcional, por disciplina): o que passar do teto vai, em blocos, para as outras disciplinas do dia (a de menor tempo/peso primeiro). Se todas estiverem no teto, a sobra fica livre e aparece um aviso.
- Pomodoros equivalentes = minutos ÷ (foco + pausa curta). Exemplo: 2h ≈ 4 🍅.

### Pomodoro (`src/logic/timer.js`)
- O tempo é sempre calculado a partir do **horário de início** (`acumulado + agora − início`), nunca por
  contagem de ticks. Se a aba ficar em segundo plano, ou se o navegador for fechado, as fases que
  terminaram são processadas ao voltar, cada uma no instante em que de fato acabou.
- Sessões interrompidas ("Encerrar") são salvas com o tempo efetivo; com menos de 30 s, são descartadas.
- O estado do timer é salvo: recarregar a página não perde o pomodoro em andamento.
- Com a aba em segundo plano por muito tempo, o navegador limita os timers, e o aviso sonoro pode
  atrasar alguns segundos. O tempo registrado continua correto.

### Redistribuição (extra)
O saldo de uma disciplina é: planejado nos dias anteriores − estudado nesses dias − repasses já agendados.
"Repassar para os próximos dias" divide esse saldo, em blocos, entre os próximos dias em que a disciplina já
está planejada (somando ao tempo do dia). Dias anteriores à geração do cronograma não geram saldo.

## Testes cobertos
- **Função 1**: nenhuma disciplina; exatamente `dias_por_semana` dias distintos; folga nunca recebe
  disciplina; dias fixos respeitados; mais dias pedidos do que disponíveis; dia fixo em folga; semana
  toda de folga; disciplinas pausadas; reprodutibilidade por semente; variação entre sementes;
  espalhamento (nunca seg/ter/qua seguidos); equilíbrio de carga.
- **Função 2**: exemplo do enunciado (4h/2h/2h); nenhuma disciplina; dia com 0h; pesos decimais;
  maior resto fechando em `H_d`; 500 casos aleatórios conferindo que a soma fecha; `H_d` fora da
  granularidade; mínimo por disciplina; mínimo inviável; pomodoros equivalentes.
- **Extras**: timer (pausa/retomada, várias fases perdidas, pausa longa, sessão interrompida), estatísticas,
  redistribuição sem contagem dupla, validação e importação.
