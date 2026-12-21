# AGENTS.md — Guia de arquitetura e evolução

Este arquivo orienta qualquer pessoa ou agente que for alterar o projeto.
Leia-o antes de modificar código. O objetivo atual é a **Etapa 1 (Fundação)**
concluída e estável; as etapas seguintes só devem ser iniciadas com
autorização explícita do usuário.

## 1. Visão geral e princípios

- Jogo: RPG isométrico 2D em pixel art, mapa 25×19, tile lógico 64×32 (2:1).
- Stack: HTML5, CSS3, JavaScript moderno (módulos ES6 nativos), **Phaser 4.3.0**
  vendorizado em `vendor/phaser/phaser.esm.min.js` e resolvido por `importmap`
  com o nome `"phaser"`. Não há bundler nem dependências npm de runtime.
- Princípios obrigatórios:
  - **Responsabilidade única** e baixo acoplamento: a cena não contém regras de
    negócio; sistemas puros não conhecem Phaser, DOM, sprites ou câmera.
  - **Dados separados da lógica**: mapas, catálogo de objetos, manifesto de
    assets, animações e constantes ficam em `js/config/`.
  - **DRY / KISS**: reutilize helpers e configurações existentes antes de criar
    novos; prefira a solução mais simples que atenda ao requisito.
  - **Lógica testável sem renderização**: tudo que decide algo (conversão iso,
    colisão, A*, movimento, alvo de clique, regras de dano/atributos no futuro)
    deve viver em `js/systems/` como funções/classes puras e ter testes.
  - **Português brasileiro** em comentários, JSDoc, mensagens de erro/UI e
    documentação. Identificadores de código seguem o padrão abaixo.

## 2. Convenções de código

- `PascalCase` para classes e componentes (`DungeonMap`, `HeroMovement`,
  `DungeonScene`, `Hud`).
- `camelCase` para funções, métodos, variáveis e propriedades.
- `UPPER_SNAKE_CASE` para constantes exportadas (`CAMERA_CONFIG`,
  `DEPTH_LAYERS`, `MOVE_STATUS`). Objetos de configuração são congelados com
  `Object.freeze`.
- JSDoc obrigatório em funções/métodos públicos importantes (parâmetros,
  retornos e efeitos colaterais), em português.
- Comentários explicam o **porquê** ou uma regra não óbvia; evite comentários
  que apenas repetem o código.
- Métodos privados de classe usam prefixo `_` (`_createWallsAndPortal`).
- Sem dependências implícitas de ordem de importação; sem variáveis globais,
  exceto o gancho opcional `window.__GAME__` ativado por `?debug`.

## 3. Arquitetura e direção das dependências

```text
js/config/*        dados e constantes (não importa systems/scenes/entities)
js/systems/*       lógica pura + cameraController (adaptador Phaser isolado)
js/entities/*      objetos visuais Phaser (Hero)
js/scenes/*        orquestração Phaser (BootScene, DungeonScene)
js/ui/*            HUD HTML (não conhece Phaser nem regras)
js/main.js         composição: Hud + Phaser.Game + importmap
```

- `js/systems/isoMath.js`, `directions.js`, `dungeonMap.js`, `pathfinder.js`,
  `movement.js`, `navigator.js`, `sceneModel.js` **não podem** importar
  `'phaser'` nem acessar `document`/`window`.
- `js/config/*` também não importa `'phaser'`; `animations.js` recebe a cena
  como parâmetro em `registerAnimations(scene)`.
- Apenas `js/systems/cameraController.js`, `js/entities/Hero.js`,
  `js/scenes/*` e `js/main.js` importam Phaser.

### Responsabilidade de cada pasta

| Caminho | Responsabilidade |
| --- | --- |
| `js/config/gridConfig.js` | Dimensões do tile, origens de herói/parede, origem do mundo, camadas de profundidade. |
| `js/config/mapConfig.js` | `MAP_LEGEND` (símbolo → tipo/piso/decalque/feição), `TILE_LABELS`, contagem de variações. |
| `js/config/dungeon1.js` | Dados do mapa (id, nome, cols, rows, `layout`, `heroStart`, `objects`, `torches`). |
| `js/config/props.js` | `PROP_TYPES`: textura, origem, footprint, `depthOffset`, forma de clique (`rect`/`polygon`), rótulo. |
| `js/config/assets.js` | `ASSET_MANIFEST`: única fonte de chaves e caminhos carregados no boot. |
| `js/config/animations.js` | Chaves, quadros e FPS das animações; `heroAnimationKey`, `registerAnimations`. |
| `js/config/cameraConfig.js` | Lerp, zoom inicial/min/max, passo, margens e `computeDefaultZoom`/`clampZoom`. |
| `js/config/movementConfig.js` | Duração do passo e FPS de idle/walk. |
| `js/config/sceneConfig.js` | Posicionamento de tochas/portal, sombras, marcadores, oclusão e ambiência. |
| `js/systems/isoMath.js` | Projeção e inversa, célula sob ponto, losango, polígono, profundidade, bounds do mundo. |
| `js/systems/directions.js` | `DIRECTIONS` (se/sw/ne/nw), deltas, ordem das linhas, oposto, `directionFromDelta`/`directionBetween`, rótulos. |
| `js/systems/dungeonMap.js` | Validação do mapa, tiles, objetos (footprint), tochas (face), saída, início, `isWalkable`, vizinhos. |
| `js/systems/pathfinder.js` | A* ortogonal com heap binário; aceita qualquer objeto `{cols, rows, isWalkable}`. |
| `js/systems/movement.js` | `HeroMovement`: fila de células, interpolação, célula de referência, troca de rota sem salto, cancelamento. |
| `js/systems/navigator.js` | `HeroNavigator`: pedido de movimento, bloqueio, chegada, sem rota; `MOVE_STATUS`. |
| `js/systems/sceneModel.js` | Listas de desenho da cena, pickables, `findPickableAt`, `resolvePointerTarget`, `describeCell`. |
| `js/systems/cameraController.js` | Adaptador da câmera: bounds, follow com lerp, zoom acumulado com tween, recentralizar. |
| `js/scenes/BootScene.js` | Preload pelo manifesto, progresso/erro no HUD, registro de animações, início da DungeonScene. |
| `js/scenes/DungeonScene.js` | Montagem visual, tochas/portal, oclusão de paredes, herói, marcadores, entrada, HUD, loop. |
| `js/entities/Hero.js` | Sprite + sombra + animação; sincroniza `HeroMovement` com o mundo. |
| `js/ui/hud.js` | `Hud`: textos do HUD, botões, toast, loading/erro; `formatCell`/`formatDirection`. |
| `js/main.js` | Cria `Hud`, configura `Phaser.Game`, registra HUD no `registry`, hook `?debug`. |

## 4. Regras de jogo da Etapa 1 (não quebrar)

- Mapa 25×19, base 0. `heroStart` em `(4, 15)` com `facing: 'se'`; saída em
  `(3, 6)`; portal em `(3, 5)`; grade em `(16, 5)`; mesa cobre `(10, 8)` e `(11, 8)`.
- Projeção: `worldX = (x - y) * 32`, `worldY = (x + y) * 16`. Inversa em
  `worldToFractionalGrid`; célula por arredondamento `floor(v + 0.5)`.
- Direções: `SE=(+1,0)`, `SW=(0,+1)`, `NE=(0,-1)`, `NW=(-1,0)`. A ordem das
  linhas dos spritesheets é `SE, SW, NE, NW` (`DIRECTION_ORDER`).
- Movimento é por células ortogonais (sem diagonais). Cada passo dura
  `MOVEMENT_CONFIG.stepDurationSeconds`. Trocar de rota no meio do passo mantém
  o passo atual e planeja a partir de `movement.cell`; cancelar conclui o passo
  atual e para no centro de uma célula. Nunca “teleportar” a posição lógica.
- A* usa Manhattan e ordem fixa de expansão das direções; é determinístico.
- Colisão: parede, objeto (footprint), fora do mapa e selo? **O selo de saída é
  transitável nesta etapa** (não há regra de vitória). A saída só será
  bloqueada/liberada quando a etapa de combate/objetivos for autorizada.
- Clique: `resolvePointerTarget` prioriza a região central de um piso livre
  (raio fracionário `FLOOR_CLICK_CENTER_RADIUS = 0.36` em cada eixo) para que
  paredes altas desenhadas à frente não roubem o clique; fora disso, valem as
  áreas de clique de paredes/objetos, testadas da maior para a menor
  profundidade. Clicar em bloqueado mostra marcador e **não altera a rota**.
- Profundidade: piso `-1000`, decalque `-900`; objetos com volume usam
  `(x + y) * 10 + camada` (parede 3, tocha 3.2–3.5, portal 3.6, objeto 4, herói 5,
  mesa soma +1 pela célula mais à frente). Marcadores de rota usam a camada da
  célula; marcador de bloqueio fica acima de tudo (`100000`).
- Paredes: imagem 64×88, origem `(0.5, 72/88)`, posicionada no centro da célula
  (topo 72 px acima do centro, base 16 px abaixo). Não usar alinhamento antigo.
- Tochas: presas a paredes `#` (nunca em portal/grade), com piso visível na face
  escolhida (`left` = piso em `(x, y+1)`, `right` = piso em `(x+1, y)`).
- Oclusão: `DungeonScene._updateWallOcclusion` deixa translúcidas (alpha 0.26)
  paredes com profundidade maior que a do herói cuja caixa se sobrepõe à
  silhueta dele, escondendo o brilho das tochas dessas paredes. Preserve esse
  comportamento ao mexer em profundidades ou tamanhos.
- HUD exibe coordenadas em base 1 (`formatCell`) e rótulos em português.

## 5. Compatibilidade com Phaser 4.3.0

Consulte os tipos oficiais em `vendor/phaser`/documentação da versão antes de
usar APIs novas. Regras específicas já validadas:

- Importar com `import Phaser from 'phaser'` (ESM + importmap); nunca CDN.
- `pixelArt: true` no config do jogo (nearest-neighbor + `roundPixels`).
  `Phaser.AUTO` com fallback Canvas.
- Câmera: `camera.startFollow(target, true, lerpX, lerpY)` (lerp independente de
  FPS). Arredondamento de câmera só ocorre em zoom inteiro.
- Converter ponteiro em mundo com `cameras.main.getWorldPoint(pointer.x, pointer.y)`
  (não usar `pointer.worldX`).
- Tint: `setTintFill` foi removido; use `setTint(cor)` + `setTintMode(Phaser.TintModes.FILL)`.
- Blend aditivo: `setBlendMode(Phaser.BlendModes.ADD)`.
- Eventos de entrada: `Phaser.Input.Events.POINTER_DOWN`, `POINTER_MOVE`,
  `GAME_OUT`; teclado via `this.input.keyboard.on('keydown-...')`; roda via
  `this.input.on('wheel', ...)`; clique esquerdo com `pointer.leftButtonDown()`,
  direito com `pointer.rightButtonDown()`. Desative o menu de contexto com
  `this.input.mouse?.disableContextMenu()`.
- Escala: `Phaser.Scale.RESIZE`; resize em `Phaser.Scale.Events.RESIZE`.
- Sempre limpar listeners criados em `create()` no evento
  `Phaser.Scenes.Events.SHUTDOWN` (input, teclado, scale, HUD). Tweens e
  GameObjects são destruídos pela cena; ainda assim, cancele tweens nomeados
  quando necessário.
- HUD é DOM puro; não usar `Phaser.GameObjects.Text` para a interface.
- `this.registry.get('hud')` fornece a instância única de `Hud` registrada em
  `main.js` via `callbacks.preBoot`.

## 6. Fluxo de trabalho para alterações

1. Leia os arquivos relevantes e identifique se a mudança é **dado**
   (`js/config`), **regra** (`js/systems`) ou **adaptação** (`scenes`/`entities`/`ui`).
2. Altere primeiro a regra/dado com teste em `tests/` (um arquivo por módulo:
   `*.test.js`, usando `node:test` e `node:assert/strict`).
3. Ajuste a camada visual mantendo o padrão de profundidade, origem e pick.
4. Rode `npm test` (ou o caminho do Node disponível com `node --test tests/*.test.js`).
5. Valide no navegador via servidor HTTP local: carregamento sem erros no
   console, clique em piso, clique em parede/objeto, troca de rota, `Esc`,
   zoom, recentralizar e redimensionamento.
6. Atualize `README.md`/`AGENTS.md` quando mudar comportamento, estrutura ou
   controles.

### Editar o mapa com segurança

- Altere `DUNGEON_ONE.layout`, `objects`, `torches` ou `heroStart` em
  `js/config/dungeon1.js`. Cada linha deve ter exatamente `cols` caracteres e
  usar apenas símbolos de `MAP_LEGEND`.
- Objetos precisam ficar sobre piso, sem sobreposição, fora do selo de saída;
  cada footprint conta como célula bloqueada.
- `tests/dungeonData.test.js` verifica conectividade total, contagem de células
  livres, objetos/tochas e pontos-chave. Se o mapa mudar de propósito, atualize
  as expectativas desse teste (ex.: `reachable.size`) com intenção.
- Tochas novas precisam de uma parede `#` com piso na face correspondente.

### Editar/gerar arte

- Não edite PNGs manualmente: ajuste os geradores em `tools/art/` e rode
  `python tools/build_assets.py` (Python 3 + Pillow).
- Toda textura nova deve entrar em `js/config/assets.js` **e** ser usada por uma
  chave existente; `tests/animations.test.js` valida o manifesto.
- Spritesheets do herói: linhas `SE, SW, NE, NW`; `hero_idle` 4 quadros,
  `hero_walk` 6 quadros, quadro 64×80, origem vertical `74/80`. O gerador
  (`tools/art/hero.py`) e `js/config/animations.js`/`gridConfig.js` precisam
  concordar.
- Fontes e licenças ficam em `assets/fonts/`; Phaser em `vendor/phaser/` — não
  alterar os arquivos vendorizados.

## 7. Preparação para etapas futuras (não implementar sem autorização)

Requisitos já conhecidos que devem orientar a extensão da arquitetura, mas
**não** fazer parte da Etapa 1:

- **Inimigos/IA**: esqueleto como entidade separada; `findPath` já é genérico
  para qualquer grade; `directionFromDelta`/`directionBetween`/`oppositeDirection`
  servirão para orientação de ataque (4 direções ortogonais) e visão.
- **Combate/atributos**: herói 100 HP, 15 ATK, 5 DEF, 10% EVA; esqueleto 60 HP,
  10 ATK, 3 DEF, 5% EVA; dano `max(1, ATK - DEF)`; acerto `100% - EVA`. Criar
  sistemas puros em `js/systems/` (ex.: `combat.js`, `stats.js`) com testes.
- **Interação com inimigo**: no máximo uma tentativa de ataque por clique;
  aproximação automática até célula adjacente livre com recálculo moderado;
  cancelamento ao clicar no cenário. `HeroNavigator`/`HeroMovement` já suportam
  troca e cancelamento de rota sem salto.
- **Inventário/equipamentos**: 20 espaços e 10 slots (espada, escudo, capa,
  armadura, capacete, luvas, calça, botas, acessório 1, acessório 2). Modelar
  dados puros antes de UI; pastas `assets/items/` e `assets/enemies/` reservadas.
- **Saída/objetivos/narrativa/derrota**: o símbolo `S` já marca a saída no mapa
  e é transitável hoje; a regra de liberação após derrotar o esqueleto, a
  introdução narrativa e o reinício entram nas etapas correspondentes.
- **Cenas extras**: `BootScene` e `DungeonScene` são registradas em
  `js/main.js`; novas cenas devem seguir o mesmo padrão de limpeza no
  `SHUTDOWN` e carregar dados de `js/config/`.

## 8. Definição de pronto (checklist)

- [ ] `npm test` (ou `node --test`) 100% verde, com novos testes para novas regras.
- [ ] Nenhuma regra de negócio dentro de cenas/entidades; sem Phaser em
      `systems` puros.
- [ ] Nenhum erro/aviso no console do navegador; carregamento e resize OK.
- [ ] Colisão, A*, troca/cancelamento de rota e HUD continuam funcionando.
- [ ] Assets referenciados existem em `assets/` e estão no manifesto.
- [ ] Comentários/JSDoc em português e documentação atualizada.
- [ ] Nada de etapas futuras implementado sem autorização explícita.
