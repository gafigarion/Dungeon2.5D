# Cripta do Portal — RPG isométrico 2D (Etapa 3 · Combate + Inventário + Ritmo de turnos + Progressão)

RPG isométrico 2D em pixel art construído com **Phaser 4.3.0**, HTML5, CSS3 e
JavaScript moderno (módulos ES6), sem etapa de build e sem dependências npm em
tempo de execução.

A **Etapa 1 (Fundação)** entregou a dungeon navegável com grade lógica, colisão,
A*, movimento point-and-click, câmera suave e HUD. A **Etapa 2 (Combate)**
adiciona **seis tipos de inimigos** — o **Esqueleto Comum** (primeiro inimigo
definitivo, com sprites isométricos do pacote gratuito *Skeleton | FREE* de
Pixiblop e escalonamento parcial por nível do herói até o teto 10) e cinco
outros adversários (Goblin Batedor, Guarda Esqueleto, Zumbi Errante, Lobo
Corrompido e Ogro Pele-de-Pedra) — com IA de patrulha, visão, alerta,
perseguição, busca e retorno, atributos próprios, ataques corpo a corpo nas
quatro direções, feedback visual, HUD de vitais e tratamento mínimo de derrota
com reinício.
Esta versão também inclui o **inventário e equipamentos funcionais**: 10 espaços de
equipamento e mochila de 20 espaços, com **60 itens** — 50 peças de armadura
do pacote *Idylwild's Armory* e 10 armas do pacote *Weapons* (ícones 32×32),
bônus de ATK/DEF/EVA (com suporte a ACC/CRIT e, no modelo, a PV máximo/INT/MDEF
em `bonuses`) e ações de equipar, trocar e desequipar por clique. O combate
também usa **ACC (Precisão)** e **CRIT (Chance de crítico)** para herói e
inimigos. Esta
versão também inclui um **campo de visão visual** centrado no herói: uma
vinheta radial dinâmica escurece progressivamente o cenário com a distância,
acompanhando câmera, zoom e movimento (sem alterar regras de jogo). Por fim, o
cenário ganhou **elementos decorativos do pacote Gridwright**: trilhos
transitáveis, lanterna de parede animada, água da caverna como decalque de piso
animado não transitável, baú, carrinho de mina com ouro, estalagmite, cristais
violetas e cogumelos brilhantes (sem regras novas de loot ou interação). O
mobiliário também usa **quatro props do pacote Village Tavern** (PtDesigns, CC0
1.0): a mesa e o barril existentes foram substituídos pela mesa de carvalho e
pelo barril de armazenamento, e o mapa ganhou um suporte de barris na Câmara do
Portal (o banco de madeira permanece no catálogo de props, mas não está
posicionado no mapa).

O HUD também traz um **indicador de turno em forma de ampulheta**: ele mostra se
é a vez do herói ou o turno dos inimigos e permite **esperar um turno** — o
herói fica parado e cada inimigo vivo recebe sua ação normal de IA (atacar se
estiver hostil, no alcance e com linha de visão livre, ou mover/aguardar).
Inimigos hostis atacam por iniciativa própria, sem precisar ser atacados antes,
em qualquer turno válido (passo concluído, ataque do herói ou espera). Clicar na
ampulheta durante um passo ou o turno dos inimigos agenda
a espera para o próximo turno do herói. O avanço do herói é interpolado de
forma contínua também durante o turno dos inimigos: a animação de caminhada não
é interrompida por `idle`, a conclusão lógica de cada célula é adiada até o fim
do turno inimigo e o tempo excedente do quadro já inicia visualmente o próximo
passo, mantendo exatamente um turno inimigo por célula concluída. O herói usa
spritesheets de cavaleiro fornecidas pelo usuário (repouso, caminhada, ataque,
ajoelhar/erguer e morte por queda invertida), normalizadas por
`tools/import_hero.py`.

A **Etapa 3 (ritmo, transições e comandos durante animações)** elimina o quadro
morto na volta do turno dos inimigos: o tempo excedente do quadro passa de uma
fase para a seguinte (`enemies` → `hero` → `enemies`) no mesmo quadro, sempre com
no máximo uma conclusão de célula por quadro. Cliques de movimento/ataque durante
o turno dos inimigos viram uma **próxima intenção guardada** e são aplicados no
início da fase do herói (sem direção fantasma nem salto); a espera da ampulheta
compartilha a mesma pendência única. O hold de ataque dos inimigos continua
sendo o máximo das animações do turno, em paralelo aos passos inimigos, e o HUD
e a ampulheta refletem a fase vigente ao fim de cada quadro.

A **progressão do herói** foi integrada: XP acumulada, níveis de **1 a 99** e
evolução automática pelos valores exatos da tabela do herói de Secret of Mana
(arquivo `js/config/progressionConfig.js`). Os atributos-base passam a incluir
**INT** e **MDEF**, o HP máximo cresce pela tabela (o HP atual recebe apenas o
acréscimo do novo máximo, sem cura total), **CRIT** permanece independente
(base 5% + equipamentos) e os equipamentos continuam somando seus bônus sem
serem duplicados ou perdidos. Cada inimigo derrotado concede `xpReward` uma
única vez; o HUD exibe nível, XP acumulada, requisito seguinte (ou “NÍVEL
MÁXIMO” no 99), barra de XP, PV, ATK, DEF, ACC, EVA, CRIT, INT e MDEF, e um
aviso discreto anuncia a evolução (um único aviso mesmo ao ganhar vários níveis
de uma vez).

O **Esqueleto Comum** também estreia o **escalonamento parcial por nível do
herói**: cada tipo de inimigo configura em `ENEMY_TYPES` seu próprio nível-base,
atributos-base, teto, crescimento por atributo, XP e GP, e a regra pura vive em
`js/systems/enemyScaling.js`. O cálculo acontece **uma única vez na criação do
inimigo** (um inimigo vivo nunca muda quando o herói sobe de nível) e não altera
os atributos-base configurados: `nivelEfetivo = max(nivelBase,
min(nivelHeroi, teto))`, com acréscimos por nível adicional (no Esqueleto
Comum: +5 PV e +1 ATK por nível; +1 DEF a cada 2; +1 ACC a cada 3; +1 EVA a
cada 5; CRIT/INT/MDEF não crescem e o XP de 4 é fixo).

O **mapa atual** foi reorganizado em uma dungeon de teste **30×30** com **duas
salas** (`area_inicio`, 5×4, e `area_norte`, 5×5) separadas pela linha de
paredes `y = 24` e ligadas por uma **porta interativa** (`porta-norte`, em
`(3, 24)`): a célula da porta é uma parede `#` não transitável com sprite
próprio (`wall_porta_0` para `side: 'left'`, `wall_porta_1` para
`side: 'right'`). Clicar na porta com o herói adjacente abre um prompt de
confirmação; confirmar reposiciona o herói do lado oposto, atualiza visão,
oclusão e câmera e consome exatamente **1 turno** (o contador do Vigia continua
de onde estava), enquanto cancelar não consome turno. A regra pura fica em
`js/systems/doors.js` e o A*/movimento comum não atravessa a porta. Neste mapa
de teste os objetos, trilhos, lanternas, água, saída e inimigos não estão
posicionados — seus catálogos, assets, regras e testes continuam no projeto.

A liberação da saída, objetivos, introdução narrativa, tela de vitória, loot e
drops continuam **fora do escopo** e não foram implementados. Escolha de bônus,
distribuição de pontos, classes, magias, mana e dano mágico também ficam para
etapas futuras (INT/MDEF já crescem e aceitam bônus, mas ainda não alteram o
combate).

## Como executar

O projeto usa módulos ES6 e `importmap`, então precisa ser servido por HTTP
(abrir direto via `file://` não funciona).

```bash
# na raiz do projeto (qualquer servidor estático serve)
python -m http.server 8080
```

Depois abra <http://localhost:8080>. Se a porta 8080 estiver ocupada ou
bloqueada no sistema, use outra (ex.: `python -m http.server 8123`).

Não há `npm install`: o Phaser 4.3.0 está vendorizado em
`vendor/phaser/phaser.esm.min.js` e mapeado pelo `importmap` do `index.html`.

### Testes automatizados

Requer Node.js 20 ou superior (sem dependências externas; usa `node --test`).

```bash
npm test
# ou diretamente:
node --test tests/*.test.js
```

São **308 testes** cobrindo matemática isométrica (centros, bordas, cantos,
células adjacentes, negativas, limites e hexágono de parede), direções, mapa
(30×30, duas salas, porta interativa e ausência de objetos/inimigos no mapa de
teste; catálogos de inimigos, trilhos e lanternas continuam cobertos), sistema
de portas (`tests/doors.test.js`: lados, células de interação, bidirecionalidade,
`enabled`/`allowReturn`, bloqueios e descrições), A*
(inclusive `findPathToAdjacent`), movimento (incluindo avanço visual sem
conclusão, conclusão adiada, preservação do tempo excedente e `teleport`), navegador
(células ocupadas por inimigos), reserva de células da rota do herói nos turnos,
decisões de espera (ampulheta) e descarte de passo não iniciado, fluxo de fases
e buffer de comandos com `dt` fixo (`tests/turnFlow.test.js`, incluindo
transições no mesmo quadro, hold paralelo e teto de uma conclusão por quadro),
modelo de cena/clique (silhuetas poligonais de paredes/props, piso visível ao
lado de parede/barril/mesa, parede translúcida, prioridade de inimigo visível e
neblina), animações, catálogo de inimigos (`ENEMY_TYPES`), câmera (incluindo
deslocamento e zoom), campo de
visão visual, HUD (incluindo o estado do botão-ampulheta), catálogo de itens
(60 itens, armas, bônus e ícones em
`assets/items/`), inventário/equipamentos (configuração dos espaços, estado
imutável, equipar/trocar/desequipar, mochila cheia, bônus e inventário
inicial), progressão (tabela completa de 99 níveis com checksums e valores
exatos, mapeamento de atributos, INT/MDEF, CRIT independente, XP inicial/
insuficiente/excedente/múltiplos níveis/nível máximo sem nível 100,
equipamentos sem duplicação, HP parcial e premiação de inimigos uma única vez),
atributos, escalonamento de inimigos (`tests/enemyScaling.test.js`: níveis 1,
5, 8, 10, 20 e 99, nível-base, teto, crescimento fracionado, limites e
entradas inválidas), combate, visão, IA dos inimigos (`EnemyAI`, incluindo
ataque por iniciativa com alcance/LOS/estado), turnos (um ataque por inimigo,
múltiplos inimigos, alvo morto/herói morto, combate central), controlador de
ataque do herói e catálogo/origens de props (`tests/props.test.js`, incluindo
os quatro props do pacote Village Tavern e seus PNGs). O **Vigia do Abismo**
tem testes próprios em `tests/abyssalWatcher.test.js` (atributos sem
escalonamento e sem XP/GP, contador de turnos, avisos 100/125/140/150/155 sem
duplicar, surgimento válido/fora da visão/distante/conectado/sem bloquear a
saída, pendência com nova tentativa e reset por andar) e
`tests/abyssalWatcherAI.test.js` (perseguição persistente sem visão, A* que não
atravessa paredes, ataque por alcance/LOS, sem passo e ataque no mesmo turno,
integração com os turnos e morte). Toda a lógica testada roda sem Phaser e sem
navegador.

### Regerar os assets de arte (opcional)

Os PNGs já estão versionados em `assets/`. Para recriá-los:

```bash
python tools/build_assets.py
```

Requer Python 3 e Pillow. O gerador produz a pixel art original em `assets/`
(tiles, caixote, pilares, tocha, efeitos e fundo — 33 arquivos) e não
sobrescreve os derivados dos pacotes externos. As spritesheets do herói
(`hero_idle`, `hero_walk`, `hero_attack`, `hero_kneel` e `hero_death`) são
normalizadas à parte por `tools/import_hero.py` a partir das folhas do cavaleiro
fornecidas pelo usuário (`hero_death` é derivada invertendo `hero_kneel`):

```bash
python tools/import_hero.py \
  --source "CAMINHO/PASTA_COM_AS_FOLHAS"
```

As spritesheets do **Esqueleto Comum** são derivadas à parte por
`tools/import_skeleton.py` a partir do pacote gratuito *Skeleton | FREE* de
Pixiblop (o pacote bruto não é versionado; ver **Tecnologias e licenças**):

```bash
python tools/import_skeleton.py \
  --pack "CAMINHO/FREE_Skeleton-Isometric"
```

O pacote gratuito traz apenas `idle` (6 quadros, 80×80, pivô `[40, 55.5]`); o
script reordena as linhas para `SE, SW, NE, NW`, reutiliza os quadros de `idle`
em `walk`, deriva `attack` com um pequeno deslocamento na direção do golpe e
`death` colapsando os quadros verticalmente até o chão (6 quadros em cada
estado, 480×320). Quando houver o pacote completo, basta regenerar as folhas e
atualizar as contagens se necessário.

As spritesheets dos cinco novos inimigos são geradas à parte por
`tools/import_enemies.py` a partir dos pacotes gratuitos de monstros de *elie
automata* (ver **Tecnologias e licenças**).

```bash
python tools/import_enemies.py \
  --crypt "CAMINHO/free-crypt-cavern-monster-pack" \
  --forest "CAMINHO/free-forest-monster-pack"
```

As spritesheets do **Vigia do Abismo** são derivadas dos PNGs fornecidos pelo
usuário por `tools/import_abyssal_watcher.py` (recorte, centralização em
256×256 e geração de `abyssal_watcher_{idle,walk,attack,death}.png` + meta):

```bash
python tools/import_abyssal_watcher.py \
  --source "CAMINHO/vigia do abismo" \
  --out assets/characters
```

Os objetos do pacote Gridwright são importados à parte (o pacote bruto não é
versionado):

```bash
python tools/import_gridwright.py \
  --pack "CAMINHO/Gridwright Isometric Dungeon & Caves - Free Sample"
```

Os quatro props do pacote Village Tavern (mesa, banco, suporte de barris e
barril) também são importados à parte; o banco permanece no catálogo de props,
mas não está posicionado no mapa atual. A água importada da amostra Gridwright
fica em `assets/tiles/cavewater.png` e é usada como decalque de piso animado
não transitável.

```bash
python tools/import_tavern.py \
  --pack "CAMINHO/medieval_village_village_tavern_sprites_v1.0"
```

## Controles

| Ação | Controle |
| --- | --- |
| Mover o herói até um piso livre | Clique esquerdo no piso |
| Trocar a rota no meio do caminho | Clique esquerdo em outro piso livre |
| Ordenar ataque a um inimigo | Clique esquerdo no inimigo (aproxima e tenta **um** ataque) |
| Atravessar uma porta | Clique esquerdo na porta com o herói adjacente e confirme em **Atravessar** (cancelar com **Cancelar**, `Esc` ou clique fora) |
| Cancelar ordem de ataque / rota | Botão direito, `Esc` ou botão **Cancelar ordem** |
| Cancelar apenas a ordem de ataque | Clique esquerdo em qualquer ponto do cenário |
| Esperar um turno com o herói parado | Botão **Esperar** (ampulheta) no HUD |
| Abrir/fechar inventário e equipamentos | Tecla `I` ou botão **Inventário** (fecha com `I`, `Esc`, **Fechar** ou clique fora) |
| Equipar / guardar item | Clique esquerdo em um item da mochila (equipa no espaço compatível) ou em um espaço equipado (guarda na mochila) |
| Reiniciar após ser derrotado | Tecla `R` ou botão **Tentar novamente** |
| Aproximar / afastar a câmera | Roda do mouse, `+` / `-` ou botões `−` / `+` |
| Recentralizar a câmera no herói | `C` ou botão **Centralizar** |
| Inspecionar célula/inimigo | Passar o mouse sobre o mapa |
| Depuração do Vigia (somente com `?debug`) | `F1` avança 1 turno; `F2` cicla 99/124/139/149/154; `F3` força o turno 155 e tenta o surgimento; `F4` remove o Vigia |

- O clique segue o que está visível na tela: primeiro inimigos visíveis vivos;
  depois a silhueta poligonal real de paredes e objetos (da frente para trás);
  por fim o piso livre visível sob o ponteiro. Não há prioridade artificial para
  o centro do piso: se uma parede ou objeto cobre visualmente a célula, o clique
  aponta para o elemento visível, não para o piso escondido atrás. Paredes
  translúcidas (as que ficam semitransparentes para revelar o herói) deixam o
  clique atravessar até o piso visível atrás delas. Por isso algumas células
  andáveis totalmente encobertas por paredes/props não são clicáveis diretamente
  no mapa, embora continuem alcançáveis por rota e visíveis ao se aproximar.
- Clicar em parede, portal, grade, mesa, barril, suporte de barris, caixote,
  pilar e nos props novos (baú, carrinho de mina, estalagmite, cristais,
  cogumelos) mostra o marcador de bloqueio e **não** altera a rota em andamento.
- A **porta** segue a mesma silhueta de parede, mas é interativa: com o herói
  parado em uma das duas células adjacentes ao lado configurado, o clique abre o
  prompt de confirmação e pausa o mundo; longe da porta (ou em movimento), mostra
  “Aproxime-se da porta para atravessá-la.” sem criar rota. Durante o turno dos
  inimigos, o clique apenas avisa para aguardar. Confirmar teleporta o herói
  para a célula oposta (sem contar passo em `completedSteps`), aponta a direção
  do passo através da porta, atualiza visão/oclusão/vinheta, recentraliza a
  câmera e abre um turno normal (`_startWorldTurn`). `allowReturn: false`
  bloqueia o retorno e `enabled: false` bloqueia a porta; cancelar/fechar o
  prompt não gasta turno.
  A água da caverna em `(4, 14)` e `(5, 14)` é piso não transitável (decalque
  animado): clicar nela também mostra o bloqueio, com o rótulo “Água da
  caverna”, e preserva a rota. Os trilhos são apenas visuais: clicar sobre eles
  trata a célula como piso livre.
- Alvos ainda não revelados pela neblina (piso ou inimigo em célula `unseen`)
  mostram “Escuridão” e não viram destino nem ataque.
- Clicar em um inimigo enquanto ele se move ordena uma nova aproximação; cada
  clique gera no máximo uma tentativa de ataque quando o herói fica adjacente
  (respeitando a recarga de 0,6 s). Se o alvo morrer ou ficar inalcançável, a
  ordem é encerrada. Clicar em outro inimigo troca o alvo.
- Com o herói derrotado, cliques e teclas de movimento/ataque ficam bloqueados;
  apenas `R`/botão de reinício agem (e o herói toca a animação de queda).
- A **ampulheta** (`Esperar`) indica a fase do turno e permite passar a vez:
  parado na fase do herói, gasta o turno na hora; durante um passo ou o turno
  dos inimigos, agenda **uma** espera para o próximo turno do herói (o rótulo
  muda para “agendada”; cliques repetidos só avisam). Na espera o herói
  permanece parado e cada inimigo vivo dá no máximo um passo de IA/movimento,
  **sem atacar**. Uma nova ordem de movimento/ataque, `Esc`/botão direito/botão
  **Cancelar ordem**, abrir o inventário, a derrota ou o reinício cancelam a
  espera agendada; com o inventário aberto ou após a derrota a ampulheta fica
  desabilitada.
- Durante o turno dos inimigos (`enemies`), cliques de movimento/ataque não
  alteram a rota nem a ordem na hora: viram uma **próxima intenção guardada**
  (apenas uma, com feedback no toast) e são aplicados no início da fase do
  herói, sem salto nem direção fantasma. A intenção guardada e a espera agendada
  compartilham a **pendência única** (uma substitui a outra); `Esc`, botão
  direito, **Cancelar ordem**, abrir o inventário, a derrota e o reinício as
  descartam.
- Com o inventário aberto o mundo fica pausado (passos, turnos e animações de
  movimento não avançam); ao fechar, a cena retoma de onde parou. A tela não
  abre após a derrota.
- No inventário, clicar em um item da mochila equipa no primeiro espaço
  compatível vazio; se os dois acessórios já estiverem ocupados (ou o espaço
  estiver ocupado), o item equipado anterior volta para o mesmo espaço da
  mochila. Clicar em um espaço equipado guarda o item no primeiro espaço vazio;
  com a mochila cheia, a ação é bloqueada com aviso. Bônus e nomes aparecem ao
  passar o mouse e no painel de detalhes.
- O HUD exibe posição em base 1, direção, estado, passos restantes, nível,
  XP acumulada/requisito seguinte (ou “NÍVEL MÁXIMO”), barra de XP e
  PV/ATK/DEF/ACC/EVA/CRIT/INT/MDEF do herói, painel do inimigo em destaque
  (nome, PV e estado da IA — prioriza o alvo da ordem, depois o inimigo em
  alerta/perseguição/busca e por fim o vivo mais próximo), zoom e o que está
  sob o cursor. Ao subir de nível, um aviso discreto no topo central anuncia o
  novo nível (e os atributos aumentados, quando aplicável) sem bloquear os
  controles.

## O que foi implementado

### Portas interativas e travessia entre salas (mapa atual 30×30)

- **Sistema puro** (`js/systems/doors.js`, sem Phaser/DOM): `DOOR_SIDES`
  (`left`/`right`), `DOOR_SPRITES` (`wall_porta_0`/`wall_porta_1`),
  `getDoorSideSprite`, `doorSideCells`, `isHeroAdjacentToDoor`,
  `getDoorHeroSide`, `getDoorInteractionResult`, `canTraverseDoor` e
  `describeDoor`. Para `side: 'left'` as células de interação são `(x, y-1)` e
  `(x, y+1)`; para `side: 'right'`, `(x-1, y)` e `(x+1, y)`. A travessia é
  bidirecional, bloqueada por `enabled: false`, por `allowReturn: false` no
  retorno, por destino não transitável/fora do mapa ou ocupado.
- **Mapa e validação** (`js/config/dungeon1.js`, `js/systems/dungeonMap.js`):
  mapa 30×30 com `rooms` (`area_inicio` e `area_norte`) e `doors`
  (`porta-norte` em `(3, 24)`, `side: 'left'`, `sprite: 'wall_porta_0'`). Cada
  porta exige parede simples `#` (sem portal/grade), id único, sprite coerente
  com o lado e células de interação transitáveis pertencentes a salas; a célula
  da porta continua sendo parede (A* não atravessa). `getDoorAt`/`getDoorById`
  consultam as portas validadas.
- **Cena e clique** (`sceneModel.js`, `DungeonScene.js`): `buildSceneModel`
  separa portas das paredes comuns (mesma origem/depth de parede e
  `WALL_PICK_POLYGON`); `resolvePointerTarget` devolve `blocked` com `doorId` e
  `describeCell` mostra o rótulo da porta. Com o herói adjacente e parado, o
  clique abre `#door-overlay` (reaproveitando `.ui-overlay`/`.ui-window`),
  pausa o mundo e bloqueia cliques/teclas de jogo; longe da porta ou em
  movimento, apenas orienta a se aproximar; na fase `enemies` apenas avisa para
  aguardar. Confirmar chama `movement.teleport(destino, direção do passo até a
  porta)`, atualiza `hero`, visão da sala, oclusão, vinheta e câmera, e abre
  exatamente **1 turno** via `_startWorldTurn()` (o contador do Vigia continua
  de onde estava). Cancelar/`Esc`/clique fora fecham sem turno.
- **HUD** (`index.html`/`style.css`/`hud.js`): prompt `#door-overlay` com
  mensagem e botões **Atravessar**/**Cancelar** (`data-action="door-confirm"`/
  `"door-cancel"`), bind via `Hud.bind` e métodos `openDoorPrompt`/
  `closeDoorPrompt`; `destroy()` fecha o prompt.
- **Testes**: `tests/doors.test.js`, `tests/dungeonData.test.js`,
  `tests/sceneModel.test.js` e `tests/navigator.test.js` cobrem lados, células
  de interação, bidirecionalidade, bloqueios, clique na porta, mapa 30×30 e
  adjacência; `tests/movement.test.js` cobre `teleport` e `tests/hud.test.js` o
  prompt de porta.

### Etapa 1 — Fundação

- **Inicialização Phaser 4.3.0** com `Phaser.AUTO` (WebGL com fallback Canvas),
  `pixelArt: true`, escala `RESIZE` e ESM via `importmap`.
- **Carregamento** (`BootScene`): manifesto único de recursos, barra de
  progresso e mensagem de erro amigável, registro das animações.
- **Dungeon isométrica** 30×30 células (tile 64×32) no mapa atual de teste:
  45 pisos transitáveis (20 em `area_inicio` e 25 em `area_norte`), 855 paredes
  e 1 porta interativa (`porta-norte` em `(3, 24)`); a porta aparece em sprite
  próprio e separa as duas salas. Os catálogos de objetos, trilhos, lanternas,
  tochas, animações e inimigos seguem disponíveis e validados pelos testes,
  mas o `dungeon1.js` atual não posiciona nenhum deles.
- **Grade lógica separada da renderização**: `gridToWorld`, projeção inversa
  `worldToFractionalGrid`/`worldToGrid` e teste de losango.
- **Colisão**: validação do mapa em tempo de carga (dimensões, símbolos,
  objetos sobre piso, sobreposição, saída única, tochas em paredes com face
  visível, início livre, inimigos sobre piso livre e patrulha válida).
- **Herói (cavaleiro)**: spritesheets fornecidas pelo usuário e normalizadas
  por `tools/import_hero.py`, com 4 direções isométricas (SE, SW, NE, NW),
  animações de parado, andando, ataque, ajoelhar/erguer (`kneel`) e morte
  (`death`, resultado da inversão de `kneel`), sombra e sincronia com
  `HeroMovement`.
- **Movimento point-and-click com A*** (4 vizinhos ortogonais, sem diagonais),
  com fila de passos interpolada, troca de rota sem salto visual e cancelamento
  seguro (conclui o passo atual e para no centro da célula).
- **Câmera suave** com `startFollow(target, true, lerpX, lerpY)`, limites do
  mundo, zoom com mínimo/máximo e recentralização.
- **Oclusão dinâmica**: paredes à frente do herói ficam translúcidas quando
  cobrem sua silhueta (e as tochas nelas se apagam).
- **Feedback visual**: cursor de célula, marcador de destino pulsante, pontinhos
  de rota, marcador de bloqueio animado e mensagens de status.
- **HUD HTML/CSS** responsivo com painéis de status, controles, inspeção e dica
  de teclas, usando a fonte pixelada `Pixelify Sans`.
- **Ambientação**: fundo tileável do abismo, partículas de poeira e vinheta CSS.
- **Campo de visão visual**: vinheta radial dinâmica centrada no herói (com
  ajuste vertical no tronco), transparente no centro e progressivamente escura
  até quase opaca nas bordas; acompanha posição, zoom, redimensionamento e
  pausa do inventário. Os raios são definidos em células em
  `HERO_FIELD_OF_VIEW` (`js/config/sceneConfig.js`) e convertidos para pixels
  de tela por `computeVisionOverlayLayout` (`js/systems/visionOverlay.js`).
  É apenas estética: cliques atravessam a vinheta (`pointer-events: none`), o
  HUD fica acima dela e nenhuma regra de IA, colisão ou combate muda.

### Etapa 2 — Inimigos, IA e combate

- **Esqueleto Comum (primeiro inimigo definitivo)**: em sua configuração de
  origem nasce em `(20, 14)` olhando para `NW`, com patrulha em ciclo por
  `(20, 15) → (17, 14) → (20, 12) → (22, 13)` e pausas de 1 s nos pontos (no
  `dungeon1.js` atual, mapa de teste 30×30, `enemies` está vazio; os tipos,
  patrulhas e regras continuam no catálogo e nos testes). Usa sprites
  isométricos do pacote
  gratuito *Skeleton | FREE* (Pixiblop): quadros 80×80, 6 colunas por direção,
  origem vertical `55.5/80` (pivô do pacote), linhas `SE, SW, NE, NW`;
  spritesheets derivadas para `idle`, `walk`, `attack` e `death`, sombra e
  barra de vida acima da cabeça. Atributos-base no nível 1: 35 PV, 23 ATK,
  8 DEF, 5% EVA, 15% ACC, 2% CRIT, 0 INT, 0 MDEF; 4 XP e 2 GP (reservado para
  o sistema monetário futuro). O escalonamento parcial por nível do herói
  (teto 10) está descrito na seção de progressão e em `js/systems/enemyScaling.js`.
- **Campo de visão puro** (`vision.js`): alcance de 8 células, cone de 120°
  centrado na direção encarada e linha de visão por Bresenham (paredes e
  objetos bloqueiam).
- **IA em máquina de estados** (`EnemyAI` em `js/systems/enemyAI.js`):
  - `patrol`: percorre waypoints com pausas;
  - `alert`: para brevemente ao ver o herói ou ao ser atacado (`alertWaitTurns`);
  - `chase`: persegue até uma célula ortogonal adjacente livre; quando o herói
    está dentro de `attackRangeCells` com linha de visão livre, **ataca por
    iniciativa própria** (um único evento `attack` no turno, sem mover no mesmo
    turno) e se vira para o alvo; recalcula rota a cada 0,4 s ou quando o alvo
    muda de célula; um herói dentro do alcance com linha de visão livre
    continua visível mesmo que o último passo o tenha deixado fora do cone;
  - `search`: se perde o herói de vista, caminha até a última posição conhecida,
    procura por 0,7 s e desiste após 2,6 s de memória;
  - `return`: volta ao ponto de patrulha atual e retoma o ciclo;
  - `dead`: após ser derrotado, não pensa nem emite eventos.
  - Ser atacado por trás alerta o inimigo, que se vira para o agressor e
    investiga a origem do golpe; o contra-ataque, se possível, acontece pelo
    turno normal da IA. Com o herói derrotado/ausente, o inimigo volta à
    patrulha. Cada inimigo executa no máximo uma ação principal por turno
    (atacar, mover, investigar ou aguardar).
- **Atributos e combate puros** (`stats.js`, `combat.js`):
  - herói no nível 1: 50 PV, 15 ATK, 13 DEF, 3% EVA, 15% ACC, 5 INT, 5 MDEF e
    5% CRIT (CRIT é independente da tabela de níveis; ver seção de progressão);
  - Esqueleto Comum (nível-base 1): 35 PV, 23 ATK, 8 DEF, 5% EVA, 15% ACC,
    2% CRIT, 0 INT e 0 MDEF; escala parcialmente com o nível do herói até o
    teto 10 (ver seção de escalonamento);
  - os cinco novos tipos têm atributos (incluindo ACC/CRIT), velocidade, visão
    e tempos de IA próprios em `ENEMY_TYPES` (`js/config/enemyConfig.js`),
    resumidos na seção abaixo;
  - dano base `max(1, ATK - DEF)`; chance de acerto
    `80 + ACC do atacante − EVA do defensor`, limitada entre 5% e 95%
    (`COMBAT_CONFIG.hitChanceBase`/`minHitChance`/`maxHitChance`);
  - crítico só é sorteado depois de um acerto: chance igual ao CRIT do atacante
    limitada entre 0% e 50% (`minCritChance`/`maxCritChance`), dano
    `max(1, Math.round(danoBase × 1,5))` (`critMultiplier`, arredondamento
    `Math.round`); erro nunca causa dano nem crítico;
  - `stats`/`combat` são imutáveis e devolvem novos objetos a cada golpe;
    `resolveAttack` devolve `outcome`, `hit`, `critical`, `roll`, `chance`,
    `critRoll`, `critChance`, `damage`, `hpBefore`, `hpAfter`, `defeated` e
    `defender` (um sorteio para acerto e, se houver acerto com CRIT > 0, um
    segundo sorteio independente para crítico).
- **Ordem de ataque do herói** (`HeroCombatController`): no máximo uma tentativa
  de ataque por clique, aproximação automática até célula adjacente livre com
  recálculo moderado, ataque nas 4 direções ortogonais, cooldown de 0,6 s;
  clicar no cenário cancela a ordem pendente.
- **Colisão dinâmica com inimigos**: células ocupadas por inimigos vivos
  bloqueiam o planejamento do herói, e cada inimigo também trata a célula do
  herói (e as dos demais inimigos no mesmo turno) como bloqueadas.
- **Profundidade e clique**: inimigos na camada `4.8` (atrás do herói `5`),
  barra de vida `+0.6`; o clique em inimigo vivo tem prioridade sobre piso,
  paredes e objetos, e a área de clique acompanha a interpolação do sprite.
- **Feedback de combate**: animação de ataque, clarão colorido ao levar dano
  (`setTint` + `TintModes.FILL`), faísca aditiva, números flutuantes em DOM
  (`−dano`, `Esquiva!` e, em críticos, `CRÍTICO! −dano` com destaque dourado),
  tremor leve de câmera quando o herói é atingido, animação de morte com fade
  do corpo e remoção da barra/área de clique.
- **HUD ampliado**: vitais do herói (barra de PV, nível/XP/barra de XP e
  ATK, DEF, ACC, EVA, CRIT, INT e MDEF em grade compacta), painel do
  inimigo em destaque com nome, PV e estado da IA traduzido (“Patrulhando”,
  “Alerta”, “Perseguindo”, “Investigando”, “Retornando”, “Derrotado”), toast de
  combate e botão **Cancelar ordem**.
- **Derrota mínima**: ao chegar a 0 PV o herói para no centro da célula, fica
  translúcido, toca a animação de queda (`hero_death`) e congela no último
  quadro; o estado do HUD vira “Derrotado”, o overlay de derrota aparece e
  bloqueia novas ordens; `R` ou **Tentar novamente** reiniciam a cena (herói e
  todos os inimigos restaurados). Não há narrativa nem vitória nesta etapa.

### Turnos, indicador de turno e espera (ampulheta)

- **Fases** (`TURN_PHASES` em `js/systems/turns.js`): `hero` (o herói age) e
  `enemies` (os inimigos executam suas ações). Cada passo concluído pelo herói
  (`runEnemyMoveTurn`), cada tentativa válida de ataque do herói
  (`runHeroAttackTurn`) e cada espera (`runWaitTurn`) abre um turno dos
  inimigos: todo inimigo vivo recebe **uma** ação normal da IA (`EnemyAI.takeTurn`),
  escolhida entre atacar (quando hostil, dentro de `attackRangeCells` e com
  linha de visão livre), mover um passo ou aguardar/investigar — nunca mover e
  atacar no mesmo turno. O alvo de um ataque do herói recebe `onAttacked` antes
  do turno e pode revidar pelo mesmo caminho, sem retaliação separada. O turno
  só retorna ao herói quando nenhum inimigo está se movendo, respeitando a
  duração das animações de ataque (`_worldTurnHoldMs`, máximo do turno).
- **Espera** (`WAIT_DECISIONS`, `runWaitTurn`, `resolveWaitRequest` e
  `shouldConsumeQueuedWait` em `turns.js`, tudo puro): `runWaitTurn` executa o
  turno normal da IA sem células reservadas (a rota do herói já foi encerrada),
  então os inimigos podem atacar por iniciativa se estiverem hostis e ao
  alcance; a espera não incrementa `completedSteps`. Parado na fase do herói, o botão consome a espera na hora
  (`START`); durante um passo ou a fase `enemies`, agenda uma espera para o
  próximo turno do herói (`QUEUE`, no máximo uma; repetir retorna
  `ALREADY_QUEUED`). Com derrota ou inventário aberto o pedido é ignorado
  (`IGNORE`). A espera agendada é consumida automaticamente quando a fase volta
  a `hero` com o herói parado (`shouldConsumeQueuedWait`).
- **Cena** (`DungeonScene`): `waitQueued`, `_onWait`, `_startWaitTurn` e
  `_startWorldTurn({ wait: true })`. Consumir/agendar a espera cancela a ordem de
  ataque e encerra a rota com `dropUnstarted: true` — um passo com
  `progress === 0` é descartado sem sair do centro da célula (via
  `HeroMovement.cancelPath({ dropUnstarted: true })` e `HeroNavigator.cancel`),
  enquanto um passo já iniciado termina normalmente. Uma nova ordem válida de
  movimento/ataque, `Esc`/botão direito/botão **Cancelar ordem**, abrir o
  inventário, a derrota, o reinício e o `SHUTDOWN` limpam a espera; cliques em
  alvo bloqueado a preservam. Com o inventário aberto o mundo continua pausado e
  a espera agendada não é consumida.
- **HUD** (`index.html`/`style.css`/`hud.js`): botão `data-action="wait"`
  (rótulo **Esperar**, com SVG de ampulheta pixelada) e `#hud-wait-tag`;
  `describeWaitButton` (puro) + `Hud.setTurnState` definem os estados
  `hero`/`enemies`/`disabled`, o atributo `data-pending`, o rótulo curto (“1
  turno”, “inimigos”, “agendada”, “—”) e o `title`/`aria-label`. O estado
  desabilitado cobre inventário aberto e derrota; `data-pending` aparece quando
  a espera está agendada. O feedback do clique sai pelo toast do HUD
  (`setStatus`), e o snapshot de `_refreshHud` inclui fase, pendência e bloqueio.
- Testes: `tests/turns.test.js` (turnos, espera, decisões e consumo),
  `tests/movement.test.js`/`tests/navigator.test.js` (`dropUnstarted`) e
  `tests/hud.test.js` (estado do botão e evento).

### Interpolação e continuidade visual (Etapa 2)

- **Modelo puro** (`HeroMovement` em `js/systems/movement.js`): `isStepPending`
  indica que a interpolação chegou ao fim da célula (`progress === 1`) mas a
  conclusão lógica ainda não foi liberada. `advanceVisual(deltaSeconds)`
  interpola até o limite de 1 sem chamar `_completeStep`, sem incrementar
  `completedSteps` e sem iniciar a fila, devolvendo o tempo excedente;
  `completePendingStep()` conclui o passo pendente uma única vez (incrementa
  `completedSteps` e inicia o próximo); `advanceStep(deltaSeconds)` é o atalho
  de um quadro da fase do herói (no máximo uma conclusão, com
  `{ completed, leftoverSeconds }`). `update(delta)` continua compatível.
- **Cena** (`DungeonScene`): na fase `hero`, `_updateHeroPhase` usa
  `advanceStep`, abre exatamente um `_startWorldTurn()` ao concluir e aplica o
  excedente visualmente ao próximo passo já na fase `enemies`. Na fase
  `enemies`, `_updateEnemyPhase` avança apenas a interpolação visual do herói
  (`_advanceHeroVisual`, sem concluir), anima os inimigos e decrementa o hold;
  quando nenhum inimigo se move e o hold termina, volta para `hero`, conclui o
  passo pendente (`completePendingStep`) e reavalia o combate no limite
  (`_evaluateHeroCombat(0)`): pode replanejar ou atacar (abrindo o turno dos
  inimigos) ou, se nada interveio, abrir o turno de movimento. O excedente do
  quadro é aplicado visualmente ao próximo passo sem concluir outra célula —
  não há quadro morto nem duas células por quadro, e a conclusão lógica nunca
  acontece enquanto a fase é `enemies`.
- **Herói** (`Hero`): a animação segue o movimento real (`movement.isMoving`),
  mantendo `walk` contínuo entre passos e durante o avanço visual no turno dos
  inimigos (sem `idle` forçado); ataque e morte continuam prioritários. A cena
  é quem avança o modelo; `Hero.update` cuida dos timers e da sincronização
  (`advanceMovement: true` preserva o atalho antigo). Derrota/`halt` interrompe
  passo parcial ou pendente no centro da célula sem contá-lo como concluído.
- **Regras preservadas**: um turno inimigo por célula concluída, nenhuma
  conclusão durante `enemies`, troca de rota/cancelamento sem salto, espera
  agendada consumida só na fase do herói com ele parado, inventário pausa o
  mundo (inclusive o avanço visual) e derrota/reinício descartam o estado.
- Testes: `tests/movement.test.js` (avanço visual, teto 1, conclusão única,
  excedente, troca/cancelamento no avanço visual) e `tests/turnFlow.test.js`
  (simulação pura com `dt` fixo: rota longa, turnos mais lentos/curtos, troca de
  destino e cancelamento).

### Ritmo, transições e comandos durante animações (Etapa 3)

- **Helper puro** (`js/systems/turnFlow.js`): `COMMAND_TYPES`,
  `COMMAND_REQUEST_DECISIONS`, `createMoveCommand`, `createAttackCommand`,
  `isValidCommand`, `resolveCommandRequest` (fase do herói aplica; fase
  `enemies` guarda; derrota/inventário ignora), `shouldApplyBufferedCommand`,
  `getEnemyTurnRemainingSeconds` (máximo entre o tempo restante dos passos
  animados dos inimigos vivos e o hold de ataque, nunca a soma) e
  `resolveEnemyPhaseTiming` (`{ finished, elapsedSeconds, leftoverSeconds }`),
  que devolve o excedente do quadro para a fase do herói começar no mesmo
  quadro. Nada conhece Phaser, DOM ou cenas.
- **Fluxo de fases na cena** (`DungeonScene.update`): um laço limitado
  (`MAX_PHASE_SEGMENTS = 6`) carrega `remainingSeconds` de um segmento para o
  seguinte (`enemies` → aplica comando guardado → conclui passo pendente →
  `hero` → `enemies`). O tempo excedente do quadro é aproveitado sem quadro
  morto e `hero.update(rawDeltaMs)` roda uma única vez ao fim do quadro.
  `_stepCompletedThisFrame` garante **no máximo uma conclusão de célula por
  quadro**, mesmo quando o excedente enche o próximo passo e o turno inimigo
  seguinte é vazio; `_completePendingStepAtTransition` conclui o passo já com a
  fase `hero`, reavalia o combate no limite e abre exatamente um turno
  (movimento ou ataque do herói).
- **Pausas só em combate**: `_worldTurnHoldMs` continua sendo o máximo das
  animações de ataque dos inimigos no turno, corre em paralelo aos passos deles
  (`resolveEnemyPhaseTiming`) e não é criado para passos comuns nem para a
  espera; os tempos de `COMBAT_CONFIG`/`ENEMY_TYPES` não são encurtados.
- **Comando guardado**: cliques de movimento/ataque na fase `enemies` não
  alteram rota/ordem no meio da fase; são guardados em `pendingCommand`
  (`_queueMoveCommand`/`_queueAttackCommand`) e aplicados por
  `_applyBufferedCommand` no início da fase `hero` (ou consumidos com o
  bloqueio normal se o destino ficou inválido). Movimento cancela a ordem de
  ataque ativa e chama `_requestMoveOrder`; ataque chama `_requestAttackOrder`.
  O replanejamento parte da célula de referência (`movement.cell`), sem
  direção fantasma nem salto.
- **Pendência única**: `pendingCommand` e `waitQueued` são mutuamente
  exclusivos — guardar movimento/ataque zera a espera; esperar zera o comando
  guardado; `_requestAttackOrder` zera a espera. `Esc`, botão direito e
  **Cancelar ordem** limpam pendência, espera, ordem de ataque e rota na hora,
  inclusive durante `enemies`. Cliques em alvo bloqueado/fora do mapa preservam
  rota, espera e comando guardado. Inventário, derrota, reinício e `SHUTDOWN`
  limpam tudo.
- **HUD/ampulheta**: `_finishFrame(dtSeconds)` roda depois de todas as
  transições do quadro e chama `_refreshHud(false)`; o estado da ampulheta
  (`hero`/`enemies`/`disabled`), o rótulo de estado e `data-pending` refletem a
  fase vigente no instante exato da troca. O comando guardado não marca
  `data-pending` (o feedback é o toast).
- Testes: `tests/turnFlow.test.js` cobre os helpers puros e a simulação de
  fases com `dt` fixo (transição com hold, comando guardado aplicado no início
  da fase do herói, excedente que enche o próximo passo com turno vazio e teto
  de uma conclusão por quadro).

### Novos inimigos (pacotes de monstros)

O **Esqueleto Comum** usa sprites isométricos derivados do pacote gratuito
*Skeleton | FREE* de **Pixiblop**; os cinco demais inimigos usam sprites
derivados dos pacotes gratuitos *Free Crypt & Cavern Monster Pack* e *Free
Forest Monster Pack*, de **elie automata** (ver créditos e licença abaixo).
Todos compartilham a mesma IA (`EnemyAI`), a entidade visual `Enemy` e o
catálogo `ENEMY_TYPES` (`js/config/enemyConfig.js`), variando atributos,
velocidade de passo, alcance e cone de visão, tempos de patrulha/memória,
animações e tamanho da área de clique, sombra e barra de vida.

| Tipo | Nome | Onde começa | PV | ATK | DEF | EVA | ACC | CRIT | Passo | Visão | Papel |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `skeleton` | Esqueleto Comum | `(20, 14)` Cripta | 35 | 23 | 8 | 5% | 15% | 2% | 0,36 s | 8 / 120° | Primeiro inimigo definitivo; escala até o nível 10 |
| `goblin_scout` | Goblin Batedor | `(9, 2)` corredor superior | 35 | 8 | 2 | 15% | 12% | 8% | 0,26 s | 7 / 130° | Pequeno, rápido e frágil |
| `skeleton_guard` | Guarda Esqueleto | `(22, 16)` Cripta | 75 | 12 | 5 | 5% | 12% | 4% | 0,40 s | 8 / 120° | Versão mais resistente |
| `wandering_zombie` | Zumbi Errante | `(6, 9)` Câmara do Portal | 80 | 11 | 4 | 0% | 6% | 1% | 0,48 s | 6 / 100° | Lento, resistente e sem evasão |
| `corrupted_forest_wolf` | Lobo Corrompido | `(13, 7)` Salão Principal | 50 | 12 | 2 | 20% | 15% | 10% | 0,24 s | 9 / 140° | Muito rápido, preciso e de visão ampla |
| `stonehide_ogre` | Ogro Pele-de-Pedra | `(20, 4)` Sala da Grade | 110 | 15 | 6 | 0% | 8% | 6% | 0,55 s | 7 / 110° | Grande e lento, com muita vida e ataque |

- Cada tipo tem patrulha própria em piso livre (validada por `DungeonMap` e
  `tests/dungeonData.test.js`); o HUD destaca o alvo da ordem de ataque, o
  inimigo engajado ou o vivo mais próximo.
- **Recompensa de XP** (`xpReward` em `ENEMY_TYPES`): Esqueleto Comum 4 (fixo,
  não escala com o nível), goblin 12, guarda 24, zumbi 26, lobo 16 e ogro 40;
  concedida uma única vez na derrota confirmada, sem alterar atributos ou IA do
  inimigo. O Esqueleto Comum também declara `gpReward: 2`, reservado para o
  sistema monetário futuro (não há moeda/loja nesta etapa).
- **Escalonamento parcial do Esqueleto Comum** (`js/systems/enemyScaling.js`):
  `nivelEfetivo = max(1, min(nivelHeroi, 10))`; crescimento por nível adicional
  de +5 PV, +1 ATK, +1 DEF a cada 2, +1 ACC a cada 3 e +1 EVA a cada 5; CRIT,
  INT e MDEF não crescem. O cálculo é feito uma única vez na criação do inimigo
  (`computeScaledEnemyStats`), sem modificar `ENEMY_TYPES.skeleton`. Valores
  resultantes: herói 1 → 35/23/8/15/5; 5 → 55/27/10/16/5; 8 → 70/30/11/17/6;
  10, 20 e 99 → 80/32/12/18/6 (PV/ATK/DEF/ACC/EVA). Os demais tipos têm
  `maxScalingLevel: 1` e não escalam.
- **Animações**: spritesheets `<tipo>_{idle,walk,attack,death}.png` com quatro
  linhas (`SE, SW, NE, NW`) em `assets/characters/`. O Esqueleto Comum usa
  quadros 80×80, 6/6/6/6 quadros por direção e origem vertical `55.5/80`
  (pivô `[40, 55.5]` do pacote; `walk/attack/death` são adaptações mínimas de
  `idle`, ver créditos). Os cinco novos tipos usam quadros 128×128 (metade dos
  quadros 256×256 dos pacotes), com 6/6/8/6 quadros por direção em
  `idle/walk/attack/death` e origem vertical calculada a partir do apoio dos pés
  (`lowest_pixel_y_by_direction` do pacote). As chaves de animação são
  `<tipo>_<estado>_<direção>` (`enemyAnimationKey`).
- **Pipeline de arte**: `tools/import_skeleton.py` adapta o pacote local
  *Skeleton | FREE* (Pixiblop) e `tools/import_enemies.py` lê os pacotes locais
  de *elie automata* (nenhum pacote bruto é versionado no repositório); o
  segundo amostra os quadros uniformemente, reduz pela metade e grava as 20
  spritesheets derivadas em `assets/characters/`. Os créditos e as licenças
  estão em `assets/characters/CREDITS.md`.

### Vigia do Abismo (inimigo especial)

- **Contador por andar** (`js/systems/abyssalWatcher.js`, puro): cada turno
  consumido pelo herói (passo concluído, ataque válido ou espera) incrementa o
  contador em 1; clique em piso bloqueado, inventário, painéis, cursor, zoom,
  pausa e o herói parado não contam. O contador nunca reinicia ao atingir um
  aviso e os avisos são emitidos uma única vez por andar.
- **Avisos progressivos**: turno 100 “Você escuta correntes sendo arrastadas
  nas profundezas...”, 125 “O ar fica pesado. Algo parece observar seus
  movimentos...”, 140 “Uma presença terrível se aproxima. É melhor encontrar a
  saída!”, 150 “O VIGIA DO ABISMO DESPERTOU!” e 155 “ELE SABE QUE VOCÊ ESTÁ
  AQUI!” (limiares e mensagens em `ABYSSAL_WATCHER_CONFIG`). Cada aviso aparece
  no HUD uma vez.
- **Surgimento**: a partir do turno 155 o sistema escolhe uma célula transitável
  conectada ao herói, livre de inimigos vivos, diferente da célula do herói e
  do selo de saída (`map.exit`); prioriza células fora da visão atual do herói
  (`RoomVision.isVisible`) e, entre elas, as mais distantes. Se não houver
  célula válida, mantém o surgimento pendente e tenta novamente a cada turno
  seguinte sem repetir o aviso.
- **Atributos e sprites**: 500 PV, 60 ATK, 30 DEF, 10% EVA, 35% ACC, 10% CRIT,
  0 INT e 30 MDEF; nível-base 10 sem escalonamento, sem XP, sem GP e sem drops
  (`ENEMY_TYPES.abyssal_watcher`). Spritesheets do usuário
  `abyssal_watcher_{idle,walk,attack,death}.png` (256×256, 4 direções
  `SE/SW/NE/NW`, 6/6/8/6 quadros, origem vertical `1.0`), derivadas por
  `tools/import_abyssal_watcher.py`; pode ser derrotado normalmente (sem
  imunidade), sem conceder XP.
- **IA persistente** (`js/systems/abyssalWatcherAI.js`): não patrulha, entra em
  perseguição ao surgir e não abandona o alvo por sair da visão; usa o A*
  existente sem atravessar paredes e bloqueia a célula do herói/outros
  inimigos; ataca quando está dentro de `attackRangeCells` (1) com linha de
  visão livre, no máximo uma ação por turno (sem mover e atacar no mesmo turno
  e sem duplicar passos enquanto um passo está em andamento).
- **Troca de andar**: `DungeonScene.transitionToFloor(númeroDoAndar)` remove o
  Vigia ativo (sem animação de morte), cancela eventos/pendências e zera
  contador e avisos do novo andar. É apenas o ponto de integração para um
  sistema de andares futuro — não há andares novos nesta etapa.
- **Depuração (`?debug`)**: `F1` avança um turno do contador; `F2` define o
  contador em 99/124/139/149/154 (ciclando e recomeçando o andar limpo); `F3`
  força o turno 155 e tenta o surgimento; `F4` remove o Vigia. Os atalhos só
  agem quando `window.__GAME__` existe e são removidos no `SHUTDOWN`.

### Cenário adicional (pacote Gridwright)

- **Objetos derivados** da amostra gratuita *Gridwright Isometric Dungeon &
  Caves - Free Sample v1.0* (`"Art by Gridwright"`), importados por
  `tools/import_gridwright.py` a partir dos PNGs `2x` (o pacote bruto não é
  versionado): 15 peças de trilho, lanterna animada, baú, carrinho de mina com
  ouro, estalagmite, cristais violetas e cogumelos brilhantes em
  `assets/objects/`, além da água em `assets/tiles/cavewater.png` — 22 arquivos
  derivados. Créditos e licença em `assets/objects/CREDITS.md`.
- **Trilhos** (`DUNGEON_ONE.rails`): 8 células — linha `(8..13, 9)` com desvio
  por `(12, 8)` e `(12, 7)`. São **puramente visuais** (camada
  `FLOOR_OVERLAY = -880`), não bloqueiam movimento nem clique. `DungeonMap`
  calcula o bitmask de conexões pela vizinhança (`NE=1, SE=2, SW=4, NW=8`) e
  escolhe a textura `prop_rail_01..15`; peças de 64×32 (joins 2/4/6) usam origem
  vertical `0` e as de 64×64 usam `0,5`, conforme a âncora 2x do pacote.
- **Lanterna de parede animada** (`DUNGEON_ONE.lanterns`): 4 em paredes simples
  com piso visível na face — `(2, 12)`, `(7, 11)`, `(19, 3)` e `(17, 11)`, com
  lado esquerdo/direito resolvido por `DungeonMap`. Usa spritesheet 4×64×128
  (animação `prop_lantern_burn`, 8 fps), origem vertical `96/128 = 0,75`,
  espelhamento horizontal por lado e participa da oclusão das paredes como as
  tochas.
- **Novos props bloqueantes** (footprint 1×1, rótulos e áreas de clique em
  `props.js`/`sceneConfig.js`): carrinho de mina em `(10, 9)` sobre os trilhos,
  baú de madeira em `(2, 6)`, estalagmite em `(19, 12)`, cristais violetas em
  `(5, 13)` e cogumelos brilhantes em `(5, 14)`. O baú e o carrinho são apenas
  visuais (sem loot ou interação).
- **Água da caverna** (símbolo `w` no mapa): ocupa `(4, 14)` e `(5, 14)` como
  piso decorativo **não transitável** com decalque animado
  `decal_cave_water_flow` (`assets/tiles/cavewater.png`, 4×64×64, 8 fps,
  camada de decalque `-900`), fora da lista de clique. `DungeonMap.isWalkable`
  exige `tile.walkable === true`, então a água bloqueia movimento e A*; clicar
  nela mostra o bloqueio com o rótulo “Água da caverna” (o cogumelo brilhante
  fica sobre `(5, 14)` e prevalece no clique).
- **Estado do mapa (era o mapa 25×19 anterior)**: os 5 props do Gridwright e os
  móveis da taverna somavam 24 objetos (24 células bloqueadas) e 295 pisos,
  dos quais 270 eram transitáveis a partir de `(4, 15)` (2 células de água não
  transitável), com as patrulhas dos seis inimigos e o selo de saída válidos.
  Esses posicionamentos **não estão no `dungeon1.js` atual** (mapa de teste
  30×30 com duas salas e a porta); os assets, catálogos, âncoras 2x e regras
  permanecem no projeto e nos testes. Sombras elípticas em `PROP_SHADOWS`.

### Mobiliário da taverna (pacote Village Tavern)

- **Objetos derivados** do pacote *Village Tavern*
  (`medieval_village_village_tavern_sprites_v1.0`, PtDesigns, **CC0 1.0**),
  importados por `tools/import_tavern.py` a partir dos PNGs de `sprites/` (o
  pacote bruto não é versionado):
  - `01_oak_tavern_table.png` → `assets/objects/table.png` (mesa de carvalho);
  - `02_wooden_bench.png` → `assets/objects/bench.png` (banco de madeira);
  - `04_keg_rack.png` → `assets/objects/keg_rack.png` (suporte de barris);
  - `21_storage_barrel.png` → `assets/objects/barrel.png` (barril de armazenamento).
  Os sprites são recortados pela área opaca (remove a margem de 8 px do pacote),
  reduzidos com Lanczos e têm os pixels de alfa quase nulo limpos para manter as
  bordas nítidas. Créditos e licença em `assets/objects/CREDITS.md`.
- **Substituições**: `prop_barrel` (42×56, origem `0,5, 50/56`) e `prop_table`
  (112×95, origem `40/112, 59/95`, escala `0,5`, footprint 1×1, pick poligonal
  fiel à silhueta, com x de -20 a +36) usam os sprites da taverna. O barril
  mantém footprint 1×1, a mesa tem footprint 1×1 com `depthOffset = 1`, e ambos
  permanecem no catálogo/manifesto (sem instância no mapa de teste 30×30 atual).
- **Props da taverna bloqueantes**: o **Suporte de barris** (`keg_rack`, 52×59,
  origem `0,5, 54/59`, rótulo **Suporte de barris**) tem footprint 1×1 em
  `(3, 8)`, ao lado do barril da Câmara do Portal, com área de clique poligonal
  e sombra própria em `PROP_SHADOWS`. O **Banco** (`bench`, 96×78, origem
  `32/96, 48/78`, rótulo **Banco**, footprint 2×1, `depthOffset = 1`, área de
  clique poligonal) permanece no catálogo de props, no manifesto e nos testes,
  mas **não está posicionado no mapa atual** — as células `(2, 16)` e
  `(3, 16)` estão livres.
- **Silhuetas de clique**: todos os props de `PROP_TYPES` usam polígonos
  congelados derivados da silhueta opaca real dos sprites (`assets/objects/`),
  alinhados à âncora/origem e à escala; paredes usam `WALL_PICK_POLYGON`
  (`sceneConfig.js`), hexágono de 64×88 relativo ao centro da célula. Os
  polígonos evitam que cantos transparentes dos PNGs roubem cliques de pisos
  vizinhos e garantem que toda a parte visível do objeto/parede seja clicável.
- **Estado do mapa (era o mapa 25×19 anterior)**: 24 objetos (24 células
  bloqueadas) e 295 pisos (270 transitáveis, mais as 2 células de água não
  transitável), com as patrulhas dos seis inimigos e o selo de saída válidos.
  Esses posicionamentos **não estão no `dungeon1.js` atual** (mapa de teste
  30×30 com duas salas e a porta); catálogo, manifesto, polígonos de clique e
  regras continuam no projeto e nos testes.

### Inventário e equipamentos

- **Tela modal** em DOM/CSS sobre o jogo, com estética de madeira e moldura
  dourada: paperdoll do herói (sprite idle animado) cercado por **10 espaços de
  equipamento** — Elmo, Armadura, Calça, Bota, Capa, Luva, Escudo, Arma,
  Acessório 1 e Acessório 2 — e **mochila com 20 espaços** (grade 5×4), com
  contadores de ocupação, ícones reais dos itens e painel de detalhes.
- **Configuração única** (`js/config/inventoryConfig.js`): capacidade, colunas,
  linhas, identificadores, rótulos e categorias aceitas por cada espaço.
- **Catálogo de itens** (`js/config/items.js`): **60 itens** congelados:
  - **50 armaduras** do pacote *Idylwild's Armory* (7 elmos, 11 armaduras,
    6 calças, 4 botas, 7 luvas e braçadeiras, 1 capa, 6 escudos e 8 acessórios
    entre anéis e amuletos). Os bônus seguem a aparência: roupas leves e capa
    somam EVA; couro soma defesa e evasão leves; malha e placas somam DEF e
    penalizam EVA (até +6 DEF/−6 EVA); manoplas, luvas tachadas e chifres somam
    ATK; anéis e amuletos dão bônus pequenos.
  - **10 armas** do pacote *Weapons* (todas na categoria `sword`, que ocupa o
    espaço **Arma**): Clava de madeira (+2 ATK), Cajado da natureza (+3 ATK,
    +1 DEF, +1% EVA), Maça de pedra (+4 ATK, −1% EVA), Lança de cristal (+5 ATK,
    +1% EVA), Espada de prata (+5 ATK, +1 DEF), Espada carmesim (+7 ATK, −1%
    EVA), Lâmina de relâmpago (+7 ATK, +2% EVA), Espada crepuscular (+9 ATK,
    −2% EVA), Espada solar (+10 ATK, −1% EVA) e Espada arcana (+12 ATK, +1%
    EVA). As armas pesadas trocam evasão por dano; a arcana é a mais forte.
- **Inventário inicial** (`STARTER_EQUIPMENT`/`STARTER_BACKPACK`): o herói começa
  no nível 1 com 50 PV e Armadura de couro, Sapatos, Anel de cobre e Clava de
  madeira equipados (18 ATK, 14 DEF, 8% EVA, 15% ACC, 5% CRIT, 5 INT, 5 MDEF) e
  18 itens na mochila — 9 peças de armadura variadas
  e as outras 9 armas do catálogo —, deixando 2 espaços livres. Os 39 itens
  restantes do catálogo ficam disponíveis para loot futuro.
- **Modelo puro imutável** (`js/systems/inventory.js`): `createInventory`/
  `createStarterInventory`, getters/setters por espaço/índice,
  `canEquipItem`, `equipItemFromInventory` (equipa, troca com o espaço ocupado ou
  usa `accessory2`; retorna `EQUIP_RESULT`), `unequipSlot` (primeiro espaço
  livre ou `UNEQUIP_RESULT.FULL`), `computeEquipmentBonuses` e contadores.
  Nenhuma regra conhece Phaser, DOM ou cenas.
- **Efeito nos atributos** (`js/systems/stats.js` → `withStatBonuses`): soma os
  bônus ao ATK/DEF/EVA/ACC/CRIT/INT/MDEF base e também aceita bônus de PV
  máximo (`maxHp`/`hp`), preserva os PV atuais limitados ao novo máximo, mantém
  ATK/DEF/INT/MDEF ≥ 0 e limita EVA e ACC a 0..100 e CRIT a 0..50. A cena
  recalcula `heroStats` ao equipar/desequipar, de modo que combate e HUD
  refletem os itens na hora; `computeEquipmentBonuses` aceita
  `maxHp`/`hp`/`acc`/`crit`/`int`/`mdef` em `bonuses` quando presentes (o
  catálogo atual usa atk/def/eva; os demais campos ficam prontos para itens
  futuros, sem criar itens novos).
- **Controles**: tecla `I` ou botão **Inventário** abrem; `I`, `Esc`, botão
  **Fechar** ou clique no fundo escuro fecham. Enquanto aberto, o mundo fica
  pausado e os atalhos de jogo (clique, zoom, centralizar, cancelar ordem) são
  ignorados; a derrota fecha a tela e bloqueia nova abertura. Equipar/desequipar
  é por clique nos espaços; passar o mouse mostra nome e bônus no painel de
  detalhes.

### Progressão, XP, níveis e INT/MDEF

- **Tabela oficial** (`js/config/progressionConfig.js`): `HERO_LEVEL_TABLE` com
  **99 níveis** (1..99) transcritos exatamente da tabela do herói de Secret of
  Mana (`Level, Exp, HP, Str, Agl, Con, Int, Wis, Hit, Def, Eva, MDef`). O
  mapeamento para o jogo é `Exp→xp`, `HP→maxHp`, `Str→atk`, `Agl→acc`, `Def→def`,
  `Eva→eva`, `Int→int` e `MDef→mdef`; `Con`, `Wis` e `Hit` ficam preservados
  como referência, sem efeito nas regras atuais. Os valores são exatos — não há
  fórmulas, arredondamento ou interpolação. Valores de referência:
  - nível 1: 0 XP, 50 PV, 15 ATK, 15 ACC, 13 DEF, 3 EVA, 5 INT, 5 MDEF;
  - nível 10: 2049 XP, 137 PV, 22 ATK, 22 ACC, 22 DEF, 5 EVA, 10 INT, 12 MDEF;
  - nível 20: 25115 XP, 234 PV, 31 ATK, 31 ACC, 31 DEF, 7 EVA, 14 INT, 19 MDEF;
  - nível 50: 763494 XP, 524 PV, 56 ATK, 56 ACC, 56 DEF, 14 EVA, 28 INT, 40 MDEF;
  - nível 99: 9999682 XP, 999 PV, 99 ATK, 99 ACC, 99 DEF, 24 EVA, 50 INT, 75 MDEF.
- **CRIT independente**: não existe na tabela; permanece com base de 5%
  (`HERO_BASE_CRIT`) acrescida apenas por equipamentos, com chance limitada a
  0..50% e dano crítico `Math.round(danoBase × 1,5)`. `HERO_COMBAT_STATS` deriva
  do nível 1 da tabela e mantém `crit: 5`.
- **Regras de XP** (`js/systems/progression.js`): o herói começa no nível 1 com
  0 XP; a XP é acumulada permanentemente (o nível é o maior limiar atingido na
  tabela). Uma recompensa pode subir **vários níveis de uma vez**, preservando o
  excedente; XP insuficiente não evolui; no nível 99 a XP continua acumulando,
  mas não existe nível 100. `getXpProgress` fornece o preenchimento da barra e,
  no nível máximo, sinaliza `isMaxLevel` sem inventar requisito seguinte.
- **Evolução na cena** (`DungeonScene`): ao subir de nível, os atributos-base são
  relidos da tabela, os bônus dos equipamentos são reaplicados do zero (sem
  duplicar nem perder itens) e o HP atual recebe **apenas** o aumento positivo
  do novo PV máximo, sem cura total (ex.: 30/50 → 39/59; o máximo inclui bônus
  de itens). Um único aviso discreto (“NÍVEL N ALCANÇADO!”, com os atributos
  aumentados e “Nível máximo” no 99) é exibido no topo central, sem bloquear
  cliques nem pausar o jogo.
- **Inimigos e XP**: cada tipo em `ENEMY_TYPES` tem `xpReward` inteiro positivo
  (Esqueleto Comum 4 — fixo, sem escalar com o nível —, goblin 12, guarda 24,
  zumbi 26, lobo 16, ogro 40), sem alterar atributos ou IA. A XP só é concedida
  no ramo de derrota confirmada do golpe do herói, com marcação `xpAwarded` por
  inimigo: inimigo vivo não paga e um inimigo já derrotado não paga de novo. O
  toast de derrota mostra “+N XP”.
- **INT e MDEF**: crescem pela tabela, aceitam bônus de equipamentos e são
  exibidos no HUD; ainda não têm efeito em combate físico ou mágico (não há
  magias, mana ou dano mágico nesta etapa).
- **HUD**: além dos vitais já existentes, o painel mostra nível, XP acumulada e
  requisito seguinte (ou “NÍVEL MÁXIMO”), barra de XP e os atributos INT e MDEF.
  O inventário continua abrindo/fechando e recalculando os atributos pelo nível
  atual.

### Limitações e escopo

- A regra de **saída/vitória** não existe: o símbolo `S` no mapa continua
  transitável quando presente (no mapa de teste 30×30 atual não há selo de
  saída posicionado); ainda não há liberação após derrotar inimigos nem
  condição de vitória.
- O **campo de visão** do herói é uma vinheta visual em tela: escurece pela
  distância, mas ainda não bloqueia a luz por paredes/objetos (linha de visão)
  nem esconde inimigos; evoluir para escuridão por células fica para depois.
- O **portal** e a **grade de ferro** seguem apenas visuais.
- O **inventário** tem catálogo, equipar/desequipar e bônus funcionais, mas
  ainda não há loot/drops nem uso de itens; todas as armas não equipadas já vêm
  na mochila inicial para poderem ser testadas. A **progressão** cobre XP,
  níveis 1–99 e INT/MDEF, mas não há escolha de bônus, distribuição de pontos,
  classes, magias, mana, dano mágico, resistências, progressão de inimigos nem
  save; INT/MDEF ainda não alteram o combate. O **escalonamento de inimigos** é
  parcial e existe apenas no Esqueleto Comum (calculado na criação; inimigo
  vivo não muda ao subir de nível; os demais tipos não escalam). Não há moeda,
  loja ou uso de GP (o `gpReward: 2` do esqueleto está apenas reservado), nem
  narrativa ou outras cenas além de `BootScene` e `DungeonScene`.
- A arte de tiles, objetos e efeitos é original e gerada por código em
  `tools/art/`; as spritesheets do herói (cavaleiro) foram fornecidas pelo
  usuário e normalizadas por `tools/import_hero.py`; o **Esqueleto Comum** usa
  sprites derivados do pacote gratuito *Skeleton | FREE* de **Pixiblop**
  (adaptados por `tools/import_skeleton.py`, com `walk/attack/death` derivados
  de `idle` por falta dessas animações no pacote gratuito); os sprites dos
  cinco novos inimigos são derivados dos pacotes de monstros de *elie automata*;
  os 60 ícones de itens vêm dos pacotes *Idylwild's Armory* (50) e *Weapons*
  (10); os objetos decorativos adicionais vêm da amostra *Gridwright Isometric
  Dungeon & Caves - Free Sample v1.0*; a mesa, o banco, o suporte de barris e o
  barril vêm do pacote *Village Tavern* (PtDesigns, CC0) — ver licenças abaixo.
- Para depuração, `?debug` na URL expõe `window.__GAME__`; sem o parâmetro não
  há variável global de jogo.

## Estrutura do projeto

```text
index.html                  página, importmap do Phaser e marcação do HUD/overlays
style.css                   estilos do HUD, barras, floaters, overlays e vinheta
js/
  main.js                   inicialização do Phaser e do HUD
  config/                   dados e constantes centralizadas (sem regras)
    assets.js               manifesto de texturas/spritesheets (inclui trilhos, Gridwright e taverna)
    animations.js           definições e registro das animações (herói/inimigos/props)
    cameraConfig.js         parâmetros de câmera, zoom e limites
    combatConfig.js         atributos do herói (nível 1 derivado da tabela), cooldowns e efeitos de combate
    progressionConfig.js    tabela oficial de 99 níveis (XP/atributos exatos), MAX_LEVEL e MIN_XP
    dungeon1.js             mapa atual 30×30 (duas salas, porta) + início; objetos/trilhos/tochas/lanternas/inimigos vazios neste mapa de teste
    enemyConfig.js          catálogo dos 6 tipos de inimigo (baseLevel, stats, growth, teto, xpReward, gpReward, visão, IA, frames, pick, sombra)
    gridConfig.js           dimensões do tile, origens e camadas de profundidade
    inventoryConfig.js      espaços de equipamento (10) e mochila (20)
    items.js                catálogo dos 60 itens (armaduras e armas), bônus e starter
    mapConfig.js            legenda dos símbolos, rótulos e variações
    movementConfig.js       duração do passo e FPS das animações
    props.js                catálogo de objetos (origem/área de clique), trilhos (bitmask/origem) e helpers
    sceneConfig.js          tochas/portal, sombras, oclusão, ambiência e campo de visão
  systems/                  lógica pura/testável (sem DOM; só câmera usa Phaser)
    isoMath.js              conversões grade ↔ mundo, losango, polígono
    directions.js           SE/SW/NE/NW, deltas, opostos e rótulos
    dungeonMap.js           validação do mapa, colisão, objetos, trilhos, tochas/lanternas, salas, portas e inimigos
    pathfinder.js           A* em grade com heap binário e `findPathToAdjacent`
    movement.js             fila de passos, interpolação, avanço visual sem conclusão, conclusão adiada, cancelamento, `halt` e `teleport` (travessia de porta)
    navigator.js            orquestra clique → A* → movimento (células ocupadas)
    doors.js                sistema puro de portas: lados/sprite, células de interação, adjacência, validação de travessia (`canTraverseDoor`), `allowReturn`/`enabled` e descrições
    stats.js                atributos imutáveis (inclui INT/MDEF), dano, bônus de itens e HP parcial na evolução
    progression.js          XP acumulada, níveis 1–99, barra/próximo nível, deltas e premiação de derrota
    combat.js               resolução de ataques (acerto, dano, derrota)
    vision.js               cone, alcance e linha de visão
    visionOverlay.js        geometria pura da vinheta de campo de visão do herói
    enemyAI.js              máquina de estados pura dos inimigos (ataque por iniciativa, patrulha, visão e perseguição)
    enemyScaling.js         escalonamento parcial puro por nível do herói (nível-base, teto, crescimento por atributo e limites)
    abyssalWatcher.js       Vigia do Abismo: contador por andar, avisos, surgimento e reset de andar
    abyssalWatcherAI.js     IA persistente do Vigia (sem patrulha, A*, ataque por alcance/LOS)
    turns.js                fases do turno, turnos normais da IA (passo/ataque/espera) e decisões da ampulheta
    turnFlow.js             fluxo de fases com tempo remanescente e buffer de comandos durante `enemies`
    heroCombat.js           ordem de ataque/aproximação do herói
    inventory.js            modelo imutável, equipar/desequipar, bônus e starter (inclui campos futuros maxHp/int/mdef)
    sceneModel.js           listas de desenho (piso/decalque/trilho/parede/prop/porta/tocha/lanterna), áreas de clique (inclui porta)
    cameraController.js     adaptador da câmera Phaser 4.3
  scenes/
    BootScene.js            carregamento e registro de animações
    DungeonScene.js         cenário (portas interativas + prompt/travessia, decalque de água animado, trilhos/lanternas/props), IA, progressão/level-up e XP por derrota, turnos e espera (ampulheta), fluxo de fases com excedente e comando guardado, interpolação contínua, combate, entrada, loop, campo de visão e HUD
  entities/
    Hero.js                 sprite, sombra, animações, ataque e derrota
    Enemy.js                sprite genérico por tipo, sombra, barra de vida, ataque e morte
  ui/
    hud.js                  ligação com elementos HTML do HUD/inventário/floaters/overlay, estado do botão-ampulheta, nível/XP/barra, aviso de evolução e prompt de porta (`openDoorPrompt`/`closeDoorPrompt`)
tests/                      testes com node --test (308 testes)
assets/
  tiles/                    pisos, decalques, paredes, portas (wall_porta_0/1.png) e água (cavewater.png, Gridwright)
  objects/                  mesa, banco, suporte de barris e barril (Village Tavern);
                            caixote, pilar, pilar quebrado e tocha (originais);
                            trilhos, lanterna, baú, carrinho, estalagmite, cristais
                            e cogumelos (Gridwright) + CREDITS.md
  fx/                       tocha, chama, brilhos, marcadores, poeira, fundo,
                            faísca de impacto e barra de vida do inimigo
  characters/               hero_* (cavaleiro, fornecidas pelo usuário e normalizadas);
                            skeleton_* (Esqueleto Comum, derivados do pacote gratuito da
                            Pixiblop); *_idle/walk/attack/death dos 5 novos inimigos
                            (derivados); abyssal_watcher_* (Vigia do Abismo, derivados
                            dos sprites fornecidos pelo usuário) + CREDITS.md
  items/                    60 ícones 32×32 de itens (armaduras e armas)
  fonts/                    PixelifySans.ttf + licença OFL
vendor/phaser/              Phaser 4.3.0 (ESM) + licença
tools/                      geradores Python/Pillow da arte
  build_assets.py           executa os geradores originais (tiles, props, fx — 33 arquivos)
  import_hero.py            normaliza as spritesheets do herói (cavaleiro) e deriva hero_death
  import_skeleton.py        adapta as spritesheets do Esqueleto Comum (*Skeleton | FREE*, Pixiblop)
  import_enemies.py         gera as 20 spritesheets derivadas dos pacotes de monstros
  import_gridwright.py      gera os 22 assets derivados da amostra Gridwright
  import_tavern.py          gera os 4 props derivados do pacote Village Tavern
  import_abyssal_watcher.py gera as 4 spritesheets do Vigia do Abismo (sprites do usuário)
  art/                      módulos de desenho (tiles, props, enemy, comum)
```

## Modelo do mapa e da cena

- Grade lógica 30 colunas × 30 linhas no mapa atual (`dungeon1.js`), coordenadas
  base 0 (`x` direita, `y` baixo). O HUD mostra base 1.
- Projeção 2:1: `worldX = (x - y) * 32`, `worldY = (x + y) * 16` (centro do
  losango da célula).
- Direções e deltas: `SE (+1,0)`, `SW (0,+1)`, `NE (0,-1)`, `NW (-1,0)` — mesma
  ordem das linhas dos spritesheets do herói e de todos os inimigos.
- Legenda: `#` parede, `G` parede com grade, `P` parede com portal, `.` piso,
  `,` musgo, `~` poça, `%` rachadura, `r` entulho, `b` ossos, `S` selo de saída
  e `w` água da caverna (piso `walkable: false` com decalque animado). A lista
  `doors` do mapa define portas interativas sobre células `#` (id único, `x`, `y`,
  `side`, `sprite`, `enabled`, `allowReturn`, `label`).
- **Mapa atual (30×30, duas salas)**: `area_inicio` (`rect {x:1,y:25,w:5,h:4}`)
  e `area_norte` (`rect {x:1,y:19,w:5,h:5}`), separadas pela linha de paredes
  `y = 24`; são 45 pisos transitáveis (20 + 25), 855 paredes e a porta
  `porta-norte` em `(3, 24)` (`side: 'left'`, `sprite: 'wall_porta_0'`,
  `enabled: true`, `allowReturn: true`). O herói inicia em `(2, 27)` olhando
  `se`; as células de interação da porta são `(3, 23)` (norte, `area_norte`) e
  `(3, 25)` (sul, `area_inicio`). A célula da porta é parede (`isWalkable`
  falso; o A* não atravessa) e sua travessia só ocorre por confirmação do
  prompt. O mapa de teste não posiciona objetos, trilhos, tochas, lanternas,
  água, saída nem inimigos; os catálogos, assets e regras correspondentes
  continuam no projeto e cobertos por testes.
- Profundidade: piso (`-1000`), decalques (`-900`, incluindo a água) e trilhos
  (`-880`) em camadas fixas negativas; paredes e portas (`DEPTH_LAYERS.WALL`),
  tochas/lanternas, objetos, inimigos (`4.8`), herói (`5`) e barras de vida usam
  `(x + y) * 10 + camada`; objetos usam `max(x + y) * 10 + 4 + depthOffset`
  (mesa e banco com `depthOffset = 1`; o banco fica fora do mapa atual).
- Paredes: imagem 64×88 com origem vertical `72/88`, posicionada no centro da
  célula (topo 56 px acima do losango). Portas usam a mesma origem e profundidade
  das paredes, com sprites 64×88 `wall_porta_0.png` (`side: 'left'`) e
  `wall_porta_1.png` (`side: 'right'`) e o mesmo polígono de clique
  (`WALL_PICK_POLYGON`). Tochas: ponto da face esquerda/direita
  a ±16 px em x e −28,4 px em y, com suporte 16×24, chama 4 quadros 12×18 e
  brilho aditivo 112×64. Lanternas: spritesheet animado 4×64×128 com origem
  `(0.5, 96/128)` no centro da parede +12 px em y. Objetos Gridwright seguem a
  âncora 2x do pacote sobre o centro do losango: 64×64 → origem `0,5`; trilhos
  64×32 → `0`; estalagmite 64×96 → `64/96`; lanterna 64×128 → `96/128`. Móveis da
  taverna: mesa 112×95 → origem `(40/112, 59/95)`; banco 96×78 → `(32/96, 48/78)`;
  barril 42×56 → `(0,5, 50/56)`; suporte de barris 52×59 → `(0,5, 54/59)`.

## Tecnologias e licenças

- [Phaser 4.3.0](https://phaser.io/) — build ESM oficial vendorizado em
  `vendor/phaser/` (licença MIT em `vendor/phaser/LICENSE.md`).
- HTML5, CSS3 e JavaScript ES2022+ (módulos nativos, sem bundler).
- Fonte **Pixelify Sans** (SIL Open Font License) em `assets/fonts/`.
- Ícones dos itens em `assets/items/`: pacotes **Idylwild's Armory** (50 ícones
  de armaduras 32×32) e **Weapons** (10 ícones de armas 32×32), fornecidos pelo
  usuário.
- Sprites do **Esqueleto Comum** em `assets/characters/skeleton_*`: derivados
  do pacote gratuito **Skeleton | FREE**, de **Pixiblop** (uso e modificação em
  projetos pessoais ou comerciais permitidos, inclusive venda de projetos
  finalizados; proibido revender ou reempacotar os assets, incluindo versões
  modificadas). O pacote bruto não é distribuído; os quadros de `idle` foram
  reordenados e `walk`, `attack` e `death` foram derivados como fallback
  mínimo. Detalhes em `assets/characters/CREDITS.md`.
- Sprites dos cinco novos inimigos em `assets/characters/`: derivados dos
  pacotes **Free Crypt & Cavern Monster Pack** e **Free Forest Monster Pack**,
  de **elie automata** (uso comercial/pessoal em jogos e modificações
  permitidos; crédito obrigatório a *elie automata*; proibida revenda ou
  redistribuição avulsa dos assets originais ou modificados). Detalhes e
  créditos completos em `assets/characters/CREDITS.md`.
- Objetos de cenário em `assets/objects/`: trilhos, lanterna, baú, carrinho de
  mina, estalagmite, cristais e cogumelos (e a água em `assets/tiles/cavewater.png`)
  derivados da amostra **Gridwright Isometric Dungeon & Caves - Free Sample v1.0**
  (“Art by Gridwright”). Uso em projetos pessoais/comerciais, modificação e
  inclusão no jogo permitidos; proibido revender/redistribuir o pacote (ou
  versões modificadas) como assets. O pacote bruto não é distribuído: apenas os
  22 arquivos derivados usados pelo jogo ficam em `assets/`. Licença completa e
  créditos em `assets/objects/CREDITS.md`.
- Móveis de cenário em `assets/objects/` (`table.png`, `bench.png`,
  `keg_rack.png` e `barrel.png`): derivados do pacote **Village Tavern**
  (`medieval_village_village_tavern_sprites_v1.0`), de **PtDesigns**, liberado em
  **CC0 1.0 Universal** (uso pessoal/comercial, modificação e redistribuição
  permitidos, sem atribuição obrigatória). O crédito é mantido em
  `assets/objects/CREDITS.md`; o pacote bruto não é distribuído.
- As spritesheets do herói (cavaleiro) e do **Vigia do Abismo**
  (`abyssal_watcher_*`) foram fornecidas pelo usuário e normalizadas por
  `tools/import_hero.py` e `tools/import_abyssal_watcher.py`; os tiles, props e efeitos restantes
  são originais e desenhados por código em `tools/art/` (o gerador do
  esqueleto procedural foi removido).
- Python 3 + Pillow apenas para regerar arte; Node.js apenas para testes.

Consulte `AGENTS.md` para arquitetura, convenções e regras de evolução.
