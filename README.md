# Cripta do Portal — RPG isométrico 2D (Etapa 1 · Fundação)

RPG isométrico 2D em pixel art construído com **Phaser 4.3.0**, HTML5, CSS3 e
JavaScript moderno (módulos ES6), sem etapa de build e sem dependências npm em
tempo de execução.

Esta entrega cobre **somente a Etapa 1 (Fundação)**: uma dungeon isométrica
navegável, com grade lógica, colisões, herói animado em quatro direções,
movimentação point-and-click com A*, câmera com acompanhamento suave e HUD.
Sistemas das etapas seguintes (inimigos, IA, combate, inventário, equipamentos,
narrativa, vitória/derrota) **não** foram implementados — apenas foram deixados
pontos de extensão e arquivos reservados.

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

São **65 testes** cobrindo matemática isométrica, direções, mapa, A*,
movimento, navegador, modelo de cena/clique, animações, câmera e HUD. Toda a
lógica testada roda sem Phaser e sem navegador.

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
| Cancelar a rota (para na próxima célula) | Botão direito, `Esc` ou botão **Cancelar rota** |
| Aproximar / afastar a câmera | Roda do mouse, `+` / `-` ou botões `−` / `+` |
| Recentralizar a câmera no herói | `C` ou botão **Centralizar** |
| Inspecionar célula/obstáculo | Passar o mouse sobre o mapa |

Clicar em parede, portal, grade, mesa, barril, caixote ou pilar mostra o
marcador de bloqueio e **não** altera a rota em andamento. O HUD exibe posição
em base 1, direção encarada, estado, passos restantes, zoom e o que está sob o
cursor.

## O que foi implementado na Etapa 1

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
  visível, início livre) e bloqueio de movimento por paredes/objetos.
- **Herói**: spritesheets originais com 4 direções isométricas (SE, SW, NE, NW),
  animações de parado e andando, sombra e sincronia com o modelo de movimento.
- **Movimentação point-and-click com A*** (4 vizinhos ortogonais, sem
  diagonais), com fila de passos interpolada, troca de rota sem salto visual e
  cancelamento seguro (conclui o passo atual e para no centro da célula).
- **Orientação nas quatro direções** e animação correspondente ao deslocamento.
- **Câmera suave** com `startFollow(target, true, lerpX, lerpY)` do Phaser 4.3,
  limites do mundo, zoom com mínimo/máximo e recentralização.
- **Oclusão dinâmica**: paredes à frente do herói ficam translúcidas quando
  cobrem sua silhueta (e as tochas nelas se apagam), mantendo o personagem
  legível em corredores estreitos.
- **Feedback visual**: cursor de célula, marcador de destino pulsante, pontinhos
  de rota, marcador de bloqueio animado e mensagens de status.
- **HUD HTML/CSS** responsivo com painéis de status, controles, inspeção e dica
  de teclas, usando a fonte pixelada `Pixelify Sans`.
- **Ambientação**: fundo tileável do abismo, partículas de poeira e vinheta CSS.

### Limitações e escopo desta etapa

- O **selo de saída** em (3, 6) é apenas um piso especial com decalque; ainda
  não há condição de vitória nem bloqueio/liberação de saída.
- O **portal** e a **grade de ferro** são elementos visuais de parede; não têm
  interação nesta etapa.
- Não existem inimigos, IA, campo de visão, combate, atributos, inventário,
  equipamentos, introdução narrativa ou tela de derrota/reinício. As pastas
  `assets/enemies/` e `assets/items/` estão reservadas (`.gitkeep`).
- O clique considera o piso pela célula sob o cursor e as áreas de clique de
  paredes/objetos; não há pathfinding com suavização de curvas (o movimento é
  célula a célula, como planejado para o combate por adjacência futuro).
- Para depuração, `?debug` na URL expõe `window.__GAME__`; sem o parâmetro não
  há variável global de jogo.

## Estrutura do projeto

```text
index.html                  página, importmap do Phaser e marcação do HUD/overlay
style.css                   estilos do HUD, overlay de carregamento e vinheta
js/
  main.js                   inicialização do Phaser e do HUD
  config/                   dados e constantes centralizadas (sem regras)
    assets.js               manifesto de texturas/spritesheets
    animations.js           definições e registro das animações
    cameraConfig.js         parâmetros de câmera, zoom e limites
    dungeon1.js             mapa 25×19 em texto + objetos + tochas + início
    gridConfig.js           dimensões do tile, origens e camadas de profundidade
    mapConfig.js            legenda dos símbolos, rótulos e variações
    movementConfig.js       duração do passo e FPS das animações
    props.js                catálogo de objetos (textura, origem, footprint, pick)
    sceneConfig.js          posicionamento de tochas/portal, sombras, oclusão
  systems/                  lógica pura/testável (sem DOM; só câmera usa Phaser)
    isoMath.js              conversões grade ↔ mundo, losango, polígono
    directions.js           SE/SW/NE/NW, deltas, opostos e rótulos
    dungeonMap.js           validação do mapa, colisão e vizinhos
    pathfinder.js           A* em grade com heap binário
    movement.js             fila de passos, interpolação e cancelamento
    navigator.js            orquestra clique → A* → movimento
    sceneModel.js           listas de desenho, áreas de clique e pick
    cameraController.js     adaptador da câmera Phaser 4.3
  scenes/
    BootScene.js            carregamento e registro de animações
    DungeonScene.js         montagem do cenário, entrada, loop e HUD
  entities/
    Hero.js                 sprite, sombra e animação do herói
  ui/
    hud.js                  ligação com elementos HTML do HUD
tests/                      testes com node --test (65 testes)
assets/
  tiles/                    pisos, decalques e paredes (PNG originais)
  objects/                  barril, caixote, pilar, pilar quebrado, mesa, suporte
  fx/                       tocha, chama, brilhos, marcadores, poeira, fundo
  characters/               hero_idle.png (4×4) e hero_walk.png (6×4)
  enemies/, items/          pastas reservadas para as próximas etapas
  fonts/                    PixelifySans.ttf + licença OFL
vendor/phaser/              Phaser 4.3.0 (ESM) + licença
tools/                      gerador Python/Pillow da pixel art original
  build_assets.py           executa todos os geradores
  art/                      módulos de desenho (tiles, props, hero, comum)
```

## Modelo do mapa e da cena

- Grade lógica 25 colunas × 19 linhas, coordenadas base 0 (`x` direita,
  `y` baixo). O HUD mostra base 1.
- Projeção 2:1: `worldX = (x - y) * 32`, `worldY = (x + y) * 16` (centro do
  losango da célula).
- Direções e deltas: `SE (+1,0)`, `SW (0,+1)`, `NE (0,-1)`, `NW (-1,0)` — mesma
  ordem das linhas dos spritesheets do herói.
- Legenda: `#` parede, `G` parede com grade, `P` parede com portal, `.` piso,
  `,` musgo, `~` poça, `%` rachadura, `r` entulho, `b` ossos, `S` selo de saída.
- Ambiente único com Salão de Entrada, Câmara do Portal, Salão Principal, Sala
  da Grade e Cripta ligados por corredores; 122 células livres, todas
  alcançáveis a partir do início `(4, 15)`.
- Profundidade: piso/decalques em camadas fixas negativas; paredes, tochas,
  objetos e herói usam `(x + y) * 10 + camada`.
- Paredes: imagem 64×88 com origem vertical `72/88`, posicionada no centro da
  célula (topo 56 px acima do losango). Tochas: ponto da face esquerda/direita
  a ±16 px em x e −28,4 px em y, com suporte 16×24, chama 4 quadros 12×18 e
  brilho aditivo 112×64.

## Tecnologias e licenças

- [Phaser 4.3.0](https://phaser.io/) — build ESM oficial vendorizado em
  `vendor/phaser/` (licença MIT em `vendor/phaser/LICENSE.md`).
- HTML5, CSS3 e JavaScript ES2022+ (módulos nativos, sem bundler).
- Fonte **Pixelify Sans** (SIL Open Font License) em `assets/fonts/`.
- Sprites e tiles originais desenhados por código em `tools/art/` (inspirados
  na atmosfera da referência, sem reutilizar arte de terceiros).
- Python 3 + Pillow apenas para regerar arte; Node.js apenas para testes.

Consulte `AGENTS.md` para arquitetura, convenções e regras de evolução.
