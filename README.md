# Cripta do Portal — RPG isométrico 2D (Etapa 2 · Combate)

RPG isométrico 2D em pixel art construído com **Phaser 4.3.0**, HTML5, CSS3 e
JavaScript moderno (módulos ES6), sem etapa de build e sem dependências npm em
tempo de execução.

A **Etapa 1 (Fundação)** entregou a dungeon navegável com grade lógica, colisão,
A*, movimento point-and-click, câmera suave e HUD. A **Etapa 2 (Combate)**,
concluída nesta versão, adiciona um **esqueleto** com IA de patrulha, visão,
alerta, perseguição, busca e retorno, além de atributos, ataques corpo a corpo
nas quatro direções, feedback visual, HUD de vitais e tratamento mínimo de
derrota com reinício.

Inventário/equipamentos, liberação da saída, objetivos, introdução narrativa e
tela de vitória continuam **fora do escopo** e não foram implementados.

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

São **109 testes** cobrindo matemática isométrica, direções, mapa (incluindo o
esqueleto e sua patrulha), A* (inclusive `findPathToAdjacent`), movimento,
navegador (células ocupadas por inimigos), modelo de cena/clique (prioridade do
inimigo), animações, câmera, HUD, atributos, combate, visão, IA do esqueleto e
controlador de ataque do herói. Toda a lógica testada roda sem Phaser e sem
navegador.

### Regerar os assets de arte (opcional)

Os PNGs já estão versionados em `assets/`. Para recriá-los:

```bash
python tools/build_assets.py
```

Requer Python 3 e Pillow. O gerador produz pixel art original em `assets/`.

## Controles

| Ação | Controle |
| --- | --- |
| Mover o herói até um piso livre | Clique esquerdo no piso |
| Trocar a rota no meio do caminho | Clique esquerdo em outro piso livre |
| Ordenar ataque ao esqueleto | Clique esquerdo no esqueleto (aproxima e tenta **um** ataque) |
| Cancelar ordem de ataque / rota | Botão direito, `Esc` ou botão **Cancelar ordem** |
| Cancelar apenas a ordem de ataque | Clique esquerdo em qualquer ponto do cenário |
| Reiniciar após ser derrotado | Tecla `R` ou botão **Tentar novamente** |
| Aproximar / afastar a câmera | Roda do mouse, `+` / `-` ou botões `−` / `+` |
| Recentralizar a câmera no herói | `C` ou botão **Centralizar** |
| Inspecionar célula/inimigo | Passar o mouse sobre o mapa |

- Clicar em parede, portal, grade, mesa, barril, caixote ou pilar mostra o
  marcador de bloqueio e **não** altera a rota em andamento.
- Clicar no esqueleto enquanto ele se move ordena uma nova aproximação; cada
  clique gera no máximo uma tentativa de ataque quando o herói fica adjacente
  (respeitando a recarga de 0,6 s). Se o alvo morrer ou ficar inalcançável, a
  ordem é encerrada.
- Com o herói derrotado, cliques e teclas de movimento/ataque ficam bloqueados;
  apenas `R`/botão de reinício agem.
- O HUD exibe posição em base 1, direção, estado, passos restantes, PV/ATK/DEF/EVA
  do herói, painel do esqueleto (PV e estado da IA), zoom e o que está sob o
  cursor.

## O que foi implementado

### Etapa 1 — Fundação

- **Inicialização Phaser 4.3.0** com `Phaser.AUTO` (WebGL com fallback Canvas),
  `pixelArt: true`, escala `RESIZE` e ESM via `importmap`.
- **Carregamento** (`BootScene`): manifesto único de recursos, barra de
  progresso e mensagem de erro amigável, registro das animações.
- **Dungeon isométrica** 25×19 células (tile 64×32) com 140 pisos, 335 paredes,
  17 objetos de cenário, 18 tochas animadas com brilho, portal com brilho
  pulsante e decalques (musgo, poça, rachadura, entulho, ossos, selo de saída).
- **Grade lógica separada da renderização**: `gridToWorld`, projeção inversa
  `worldToFractionalGrid`/`worldToGrid` e teste de losango.
- **Colisão**: validação do mapa em tempo de carga (dimensões, símbolos,
  objetos sobre piso, sobreposição, saída única, tochas em paredes com face
  visível, início livre, inimigos sobre piso livre e patrulha válida).
- **Herói**: spritesheets originais com 4 direções isométricas (SE, SW, NE, NW),
  animações de parado, andando e ataque, sombra e sincronia com `HeroMovement`.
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

### Etapa 2 — Esqueleto, IA e combate

- **Esqueleto como segunda entidade**: nasce em `(20, 14)` olhando para `NW`,
  com patrulha em ciclo por `(20, 15) → (17, 14) → (20, 12) → (22, 13)` e
  pausas de 1 s nos pontos. Spritesheets próprios (`idle`, `walk`, `attack`,
  `death`) nas quatro direções, sombra e barra de vida acima da cabeça.
- **Campo de visão puro** (`vision.js`): alcance de 8 células, cone de 120°
  centrado na direção encarada e linha de visão por Bresenham (paredes e
  objetos bloqueiam).
- **IA em máquina de estados** (`SkeletonAI`):
  - `patrol`: percorre waypoints com pausas;
  - `alert`: para brevemente (0,26 s) ao ver o herói ou ao ser atacado;
  - `chase`: persegue até uma célula ortogonal adjacente livre, encara o herói e
    ataca a cada 1,05 s; recalcula rota a cada 0,4 s ou quando o alvo muda de
    célula; um herói adjacente dentro do alcance continua visível mesmo que o
    último passo o tenha deixado fora do cone;
  - `search`: se perde o herói de vista, caminha até a última posição conhecida,
    procura por 0,7 s e desiste após 2,6 s de memória;
  - `return`: volta ao ponto de patrulha atual e retoma o ciclo;
  - `dead`: após ser derrotado, não pensa nem emite eventos.
  - Ser atacado por trás também alerta o esqueleto, que investiga a origem do
    golpe. Com o herói derrotado/ausente, o esqueleto volta à patrulha.
- **Atributos e combate puros** (`stats.js`, `combat.js`):
  - herói: 100 PV, 15 ATK, 5 DEF, 10% de evasão;
  - esqueleto: 60 PV, 10 ATK, 3 DEF, 5% de evasão;
  - dano `max(1, ATK - DEF)`; chance de acerto `100% - EVA` do defensor;
  - `stats`/`combat` são imutáveis e devolvem novos objetos a cada golpe.
- **Ordem de ataque do herói** (`HeroCombatController`): no máximo uma tentativa
  de ataque por clique, aproximação automática até célula adjacente livre com
  recálculo moderado, ataque nas 4 direções ortogonais, cooldown de 0,6 s;
  clicar no cenário cancela a ordem pendente.
- **Colisão dinâmica com inimigos**: células ocupadas por esqueletos vivos
  bloqueiam o planejamento do herói, e o esqueleto também trata a célula do
  herói como bloqueada ao perseguir/investigar.
- **Profundidade e clique**: esqueleto na camada `4.8` (atrás do herói `5`),
  barra de vida `+0.6`; o clique em inimigo vivo tem prioridade sobre piso,
  paredes e objetos, e a área de clique acompanha a interpolação do sprite.
- **Feedback de combate**: animação de ataque, clarão colorido ao levar dano
  (`setTint` + `TintModes.FILL`), faísca aditiva, números flutuantes em DOM
  (`−dano`, `Esquiva!`), tremor leve de câmera quando o herói é atingido,
  animação de morte do esqueleto com fade da ossada e remoção da barra/área de
  clique.
- **HUD ampliado**: vitais do herói (barra de PV, ATK, DEF, EVA), painel do
  esqueleto com PV e estado da IA traduzido (“Patrulhando”, “Alerta”,
  “Perseguindo”, “Investigando”, “Retornando”, “Derrotado”), toast de combate e
  botão **Cancelar ordem**.
- **Derrota mínima**: ao chegar a 0 PV o herói para no centro da célula, fica
  translúcido, o estado do HUD vira “Derrotado”, o overlay de derrota aparece e
  bloqueia novas ordens; `R` ou **Tentar novamente** reiniciam a cena (herói e
  esqueleto restaurados). Não há narrativa nem vitória nesta etapa.

### Limitações e escopo

- O **selo de saída** em `(3, 6)` continua transitável: ainda não há regra de
  liberação após derrotar o esqueleto nem condição de vitória.
- O **portal** e a **grade de ferro** seguem apenas visuais.
- Não há inventário, equipamentos, progressão, narrativa ou outras cenas além
  de `BootScene` e `DungeonScene`.
- A arte do esqueleto e do ataque do herói é original e gerada por código em
  `tools/art/` (sem reutilizar arte de terceiros).
- Para depuração, `?debug` na URL expõe `window.__GAME__`; sem o parâmetro não
  há variável global de jogo.

## Estrutura do projeto

```text
index.html                  página, importmap do Phaser e marcação do HUD/overlays
style.css                   estilos do HUD, barras, floaters, overlays e vinheta
js/
  main.js                   inicialização do Phaser e do HUD
  config/                   dados e constantes centralizadas (sem regras)
    assets.js               manifesto de texturas/spritesheets
    animations.js           definições e registro das animações (herói/esqueleto)
    cameraConfig.js         parâmetros de câmera, zoom e limites
    combatConfig.js         atributos do herói, cooldowns e efeitos de combate
    dungeon1.js             mapa 25×19 + objetos + tochas + início + inimigos
    enemyConfig.js          catálogo de inimigos, visão, IA, barras e animações
    gridConfig.js           dimensões do tile, origens e camadas de profundidade
    mapConfig.js            legenda dos símbolos, rótulos e variações
    movementConfig.js       duração do passo e FPS das animações
    props.js                catálogo de objetos (textura, origem, footprint, pick)
    sceneConfig.js          posicionamento de tochas/portal, sombras, oclusão
  systems/                  lógica pura/testável (sem DOM; só câmera usa Phaser)
    isoMath.js              conversões grade ↔ mundo, losango, polígono
    directions.js           SE/SW/NE/NW, deltas, opostos e rótulos
    dungeonMap.js           validação do mapa, colisão, objetos, inimigos
    pathfinder.js           A* em grade com heap binário e `findPathToAdjacent`
    movement.js             fila de passos, interpolação, cancelamento e `halt`
    navigator.js            orquestra clique → A* → movimento (células ocupadas)
    stats.js                atributos imutáveis e dano
    combat.js               resolução de ataques (acerto, dano, derrota)
    vision.js               cone, alcance e linha de visão
    skeletonAI.js           máquina de estados pura do esqueleto
    heroCombat.js           ordem de ataque/aproximação do herói
    sceneModel.js           listas de desenho, áreas de clique (inclui inimigos)
    cameraController.js     adaptador da câmera Phaser 4.3
  scenes/
    BootScene.js            carregamento e registro de animações
    DungeonScene.js         cenário, IA, combate, entrada, loop e HUD
  entities/
    Hero.js                 sprite, sombra, animações, ataque e derrota
    Skeleton.js             sprite, sombra, barra de vida, ataque e morte
  ui/
    hud.js                  ligação com elementos HTML do HUD/floaters/overlay
tests/                      testes com node --test (109 testes)
assets/
  tiles/                    pisos, decalques e paredes (PNG originais)
  objects/                  barril, caixote, pilar, pilar quebrado, mesa, suporte
  fx/                       tocha, chama, brilhos, marcadores, poeira, fundo,
                            faísca de impacto e barra de vida do inimigo
  characters/               hero_idle/walk/attack (4 direções)
  enemies/                  skeleton_idle/walk/attack/death (4 direções)
  items/                    pasta reservada para etapas futuras
  fonts/                    PixelifySans.ttf + licença OFL
vendor/phaser/              Phaser 4.3.0 (ESM) + licença
tools/                      gerador Python/Pillow da pixel art original
  build_assets.py           executa todos os geradores
  art/                      módulos de desenho (tiles, props, hero, enemy, comum)
```

## Modelo do mapa e da cena

- Grade lógica 25 colunas × 19 linhas, coordenadas base 0 (`x` direita,
  `y` baixo). O HUD mostra base 1.
- Projeção 2:1: `worldX = (x - y) * 32`, `worldY = (x + y) * 16` (centro do
  losango da célula).
- Direções e deltas: `SE (+1,0)`, `SW (0,+1)`, `NE (0,-1)`, `NW (-1,0)` — mesma
  ordem das linhas dos spritesheets do herói e do esqueleto.
- Legenda: `#` parede, `G` parede com grade, `P` parede com portal, `.` piso,
  `,` musgo, `~` poça, `%` rachadura, `r` entulho, `b` ossos, `S` selo de saída.
- Ambiente único com Salão de Entrada, Câmara do Portal, Salão Principal, Sala
  da Grade e Cripta ligados por corredores; 122 células livres, todas
  alcançáveis a partir do início `(4, 15)`. O esqueleto ocupa uma delas ao
  iniciar (`(20, 14)`), e a patrulha passa por células de piso livres.
- Profundidade: piso/decalques em camadas fixas negativas; paredes, tochas,
  objetos, inimigos (`4.8`), herói (`5`) e barras de vida usam
  `(x + y) * 10 + camada`; mesa soma `+1` pela célula mais à frente.
- Paredes: imagem 64×88 com origem vertical `72/88`, posicionada no centro da
  célula (topo 56 px acima do losango). Tochas: ponto da face esquerda/direita
  a ±16 px em x e −28,4 px em y, com suporte 16×24, chama 4 quadros 12×18 e
  brilho aditivo 112×64.

## Tecnologias e licenças

- [Phaser 4.3.0](https://phaser.io/) — build ESM oficial vendorizado em
  `vendor/phaser/` (licença MIT em `vendor/phaser/LICENSE.md`).
- HTML5, CSS3 e JavaScript ES2022+ (módulos nativos, sem bundler).
- Fonte **Pixelify Sans** (SIL Open Font License) em `assets/fonts/`.
- Sprites e tiles originais desenhados por código em `tools/art/`.
- Python 3 + Pillow apenas para regerar arte; Node.js apenas para testes.

Consulte `AGENTS.md` para arquitetura, convenções e regras de evolução.
