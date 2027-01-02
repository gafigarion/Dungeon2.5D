# AGENTS.md — Guia de arquitetura e evolução

Este arquivo orienta qualquer pessoa ou agente que for alterar o projeto.
Leia-o antes de modificar código. As **Etapas 1 (Fundação)** e **2 (Esqueleto,
IA e combate)**, o **inventário/equipamentos com itens** e as regras de turnos
estão concluídas e estáveis; as etapas seguintes (saída/objetivos, narrativa,
loot/uso de itens) só devem ser iniciadas com autorização explícita do usuário.

## 1. Visão geral e princípios

- Jogo: RPG isométrico 2D em pixel art, mapa atual 30×30 (duas salas ligadas por
  porta interativa), tile lógico 64×32 (2:1).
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
    colisão, A*, movimento, alvo de clique, atributos, dano, visão, IA e ordem de
    ataque) deve viver em `js/systems/` como funções/classes puras e ter testes.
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
js/entities/*      objetos visuais Phaser (Hero, Enemy)
js/scenes/*        orquestração Phaser (BootScene, DungeonScene)
js/ui/*            HUD HTML (não conhece Phaser nem regras)
js/main.js         composição: Hud + Phaser.Game + importmap
```

- `js/systems/isoMath.js`, `directions.js`, `dungeonMap.js`, `pathfinder.js`,
  `movement.js`, `navigator.js`, `doors.js`, `sceneModel.js`, `stats.js`,
  `combat.js`, `vision.js`, `visionOverlay.js`, `enemyAI.js`, `turns.js`,
  `turnFlow.js`, `heroCombat.js`, `inventory.js` e `progression.js` **não
  podem** importar `'phaser'` nem acessar `document`/`window`.
- `js/config/*` também não importa `'phaser'`; `animations.js` recebe a cena
  como parâmetro em `registerAnimations(scene)`.
- Apenas `js/systems/cameraController.js`, `js/entities/Hero.js`,
  `js/entities/Enemy.js`, `js/scenes/*` e `js/main.js` importam Phaser.

### Responsabilidade de cada pasta

| Caminho | Responsabilidade |
| --- | --- |
| `js/config/gridConfig.js` | Dimensões do tile, origens de herói/parede, origem do mundo, camadas de profundidade (inclui `FLOOR_OVERLAY = -880` e `LANTERN = 3.45`). |
| `js/config/mapConfig.js` | `MAP_LEGEND` (símbolo → tipo/piso/decalque/feição; `w` é piso com `walkable: false` e decalque `cave_water`), `TILE_LABELS` (inclui os props Gridwright, a água da caverna e os móveis da taverna), contagem de variações. |
| `js/config/dungeon1.js` | Mapa atual de teste **30×30**: id, nome, `cols`, `rows`, `layout` (duas salas separadas pela linha de paredes `y = 24`), `rooms` (`area_inicio` em `{x:1,y:25,w:5,h:4}` e `area_norte` em `{x:1,y:19,w:5,h:5}`), `heroStart` em `(2, 27)` `facing: 'se'`, `doors` (`porta-norte` em `(3, 24)`, `side: 'left'`, `sprite: 'wall_porta_0'`, `enabled: true`, `allowReturn: true`, `label: 'Porta da Câmara Norte'`) e listas vazias de `objects`/`rails`/`torches`/`lanterns`/`enemies` (os catálogos e assets de objetos/inimigos continuam no projeto e cobertos por testes). |
| `js/config/props.js` | `PROP_TYPES` (origem, footprint, `depthOffset`, clique poligonal fiel à silhueta do sprite, rótulo, `animation`; a mesa da taverna tem footprint 1×1, escala 0,5 e pick poligonal com x de -20 a +36; inclui mesa, banco, barril e suporte de barris — o banco fica no catálogo, fora do mapa atual; a água é decalque, não prop), `RAIL_JOIN_BITS`, `railTextureKey`, `railOriginY`. |
| `js/config/assets.js` | `ASSET_MANIFEST`: única fonte de chaves e caminhos carregados no boot (inclui os 15 trilhos, imagens e spritesheets Gridwright, `decal_cave_water` de `assets/tiles/cavewater.png`, os props da taverna e as portas `wall_porta_0`/`wall_porta_1` de `assets/tiles/wall_porta_0.png`/`wall_porta_1.png`). |
| `js/config/animations.js` | Chaves, quadros e FPS das animações do herói (`idle`, `walk`, `attack`, `kneel`, `death`), de todos os inimigos e dos props/decalques animados (`decal_cave_water_flow`, `prop_lantern_burn`); `heroAnimationKey`, `enemyTextureKey`, `enemyAnimationKey`, `skeletonAnimationKey` (compatível), `registerAnimations`. |
| `js/config/cameraConfig.js` | Lerp, zoom inicial/min/max, passo, margens e `computeDefaultZoom`/`clampZoom`. |
| `js/config/combatConfig.js` | `HERO_COMBAT_STATS` (nível 1 derivado de `progressionConfig.js`: 50 PV, 15 ATK, 13 DEF, 3% EVA, 15% ACC, 5 INT, 5 MDEF, 5% CRIT), `HERO_BASE_CRIT = 5` (CRIT independente do nível) e `COMBAT_CONFIG` (fórmulas/limites: base de acerto 80%, acerto 5..95%, crítico 0..50%, multiplicador 1,5×; cooldowns, recálculo, tempos de feedback, tints). |
| `js/config/progressionConfig.js` | Tabela oficial congelada de 99 níveis (`HERO_LEVEL_TABLE`: `level`, `xp`, `maxHp`, `atk`, `acc`, `def`, `eva`, `int`, `mdef` + referência `con`, `wis`, `hit`), `MAX_LEVEL = 99`, `MIN_XP = 0`; valores exatos da tabela do herói (sem fórmulas ou arredondamento), sem registro para o nível 100. |
| `js/config/enemyConfig.js` | `ENEMY_ANIMATION_STATES` e `ENEMY_TYPES` (7 tipos, incluindo o Vigia) via `defineEnemyType` (congela e valida `baseLevel`, `maxScalingLevel`, `stats`, `growth`, `xpReward` inteiro não negativo, `gpReward` inteiro ≥ 0): atributos, velocidade, visão (alcance/cone), tempos de IA, animações/FPS, quadros por estado, dimensões do quadro, origem vertical, pick, sombra e barra de vida. O `skeleton` (Esqueleto Comum) tem `baseLevel: 1`, `maxScalingLevel: 10`, stats `35/23/8/5/15/2/0/0` (PV/ATK/DEF/EVA/ACC/CRIT/INT/MDEF), `growth` `{maxHp: +5/1, atk: +1/1, def: +1/2, acc: +1/3, eva: +1/5}`, `xpReward: 4`, `gpReward: 2` (GP reservado), quadros 80×80, 6/6/6/6 e `originY: 55.5/80`; os demais tipos comuns têm `baseLevel: 1`, `maxScalingLevel: 1`, `growth: {}`, `gpReward: 0`. O `abyssal_watcher` (Vigia do Abismo, seção 4.12) tem stats `500/60/30/10/35/10/0/30` (PV/ATK/DEF/EVA/ACC/CRIT/INT/MDEF), `baseLevel: 10`, `maxScalingLevel: 10`, `growth: {}`, `xpReward: 0`, `gpReward: 0`, passo 0,45 s, visão 12/150°, quadros 256×256, 6/6/8/6 e `originY: 1.0`. |
| `js/config/inventoryConfig.js` | `INVENTORY_CONFIG` (20 espaços, 5×4) e `EQUIPMENT_SLOTS` (10 espaços com id, rótulo e categoria aceita). |
| `js/config/items.js` | `ITEMS` (60 itens: 50 armaduras de Idylwild's Armory + 10 armas do pacote Weapons, com id, nome, categoria, ícone e `bonuses` congelados), `ITEMS_BY_ID`, `STARTER_EQUIPMENT` e `STARTER_BACKPACK`. |
| `js/config/movementConfig.js` | Duração do passo e FPS de idle/walk. |
| `js/config/sceneConfig.js` | Posicionamento de tochas/lanternas/portal, `WALL_PICK_POLYGON` (hexágono da silhueta real da parede 64×88, relativo ao centro da célula), `PROP_SHADOWS`, marcadores, oclusão, ambiência e `HERO_FIELD_OF_VIEW` (raios/opacidades da vinheta de campo de visão). |
| `js/systems/isoMath.js` | Projeção e inversa, célula sob ponto, losango, polígono, profundidade, bounds do mundo. |
| `js/systems/directions.js` | `DIRECTIONS` (se/sw/ne/nw), deltas, ordem das linhas, oposto, `directionFromDelta`/`directionBetween`, rótulos. |
| `js/systems/dungeonMap.js` | Validação do mapa, tiles, objetos (footprint), trilhos (`rails`, joins por vizinhança), tochas/lanternas (face em parede `#`), salas (`rooms`: cada piso em exatamente uma sala; `getRoomId`/`getRoom`/`getRoomTiles`), portas (`doors`: id único, sobre parede `#` sem portal/grade, `side` `'left'`/`'right'`, sprite coerente `wall_porta_0`/`wall_porta_1`, células de interação transitáveis em salas; `getDoorAt`/`getDoorById`/`doors`), saída, início, inimigos (`enemies`), `isWalkable` (exige `tile.walkable === true`: água com `walkable: false` e a célula da porta bloqueiam), vizinhos. |
| `js/systems/pathfinder.js` | A* ortogonal com heap binário e `findPathToAdjacent`; aceita qualquer objeto `{cols, rows, isWalkable}`. |
| `js/systems/movement.js` | `HeroMovement`: fila de células, interpolação, célula de referência, troca de rota sem salto, `cancelPath({ dropUnstarted })` (descarta passo com `progress === 0`), `halt`, `isStepPending`, `advanceVisual` (avança só a interpolação, teto 1, sem concluir, devolve o excedente), `completePendingStep` (conclusão lógica adiada única), `advanceStep` (um quadro da fase do herói, no máximo uma conclusão) e `teleport(x, y, facing)` (limpa fila/rota, posiciona no centro da célula sem contar passo, mantém `completedSteps`). `update` permanece compatível. |
| `js/systems/navigator.js` | `HeroNavigator`: pedido de movimento, bloqueio (inclui `isOccupied`), `cancel(options)` repassando `dropUnstarted`, chegada, sem rota; `MOVE_STATUS`. |
| `js/systems/doors.js` | Sistema puro de portas: `DOOR_SIDES`, `DOOR_SPRITES` (`left` → `wall_porta_0`, `right` → `wall_porta_1`), `getDoorSideSprite`, `doorSideCells` (células de interação: `left` → `(x, y+1)`/`(x, y-1)`; `right` → `(x+1, y)`/`(x-1, y)`), `isHeroAdjacentToDoor`, `getDoorHeroSide`, `getDoorInteractionResult`, `canTraverseDoor` (bidirecional; bloqueia `enabled: false`, retorno com `allowReturn: false`, destino fora do mapa/não transitável/ocupado por inimigo) e `describeDoor`. Sem Phaser/DOM. |
| `js/systems/stats.js` | `createStats` imutável (acc/crit/int/mdef opcionais com padrão 0; int/mdef não negativos), `withStatBonuses` (bônus de itens em atk/def/eva/acc/crit/int/mdef e em PV máximo via `maxHp`/alias `hp`, preservando PV atuais limitados ao novo máximo, clamps de EVA/ACC e CRIT 0..50), `carryHpOnMaxHpIncrease` (evolução soma ao HP atual apenas o aumento positivo do máximo), `computeDamage`, `computeHitChance` (80 + ACC − EVA, 5..95), `computeCritChance` (CRIT, 0..50), `computeCriticalDamage` (`Math.round` × multiplicador, mínimo 1), `applyDamage`, `isDefeated`, `hpFraction`. |
| `js/systems/combat.js` | `ATTACK_OUTCOMES`, `canMeleeAttack`, `resolveAttack` (acerto com ACC/EVA, dano base, crítico sorteado só após acerto, PV antes/depois, derrota; devolve `critical`, `critChance`, `critRoll`). |
| `js/systems/vision.js` | `angleBetweenDegrees`, `isWithinVisionCone`, `hasLineOfSight` (Bresenham), `canSeeTarget`. |
| `js/systems/visionOverlay.js` | `computeVisionOverlayLayout`: geometria pura da vinheta do campo de visão (posição do herói em tela, raios em px e opacidades; sem Phaser/DOM). |
| `js/systems/enemyAI.js` | `AI_STATES`, `AI_STATE_LABELS`, `AI_EVENTS`, `facingToward` e `EnemyAI` (um turno por chamada com no máximo uma ação principal: ataque por iniciativa em `CHASE` dentro de `attackRangeCells` com LOS, passo, investigação/espera; patrulha, alerta, perseguição, busca, retorno, morte; `onAttacked` vira para o agressor e alerta; sem `retaliate` separado). |
| `js/systems/enemyScaling.js` | Escalonamento parcial puro (sem Phaser/DOM): `ENEMY_SCALING_FIELDS` (congelado: `maxHp`, `atk`, `def`, `eva`, `acc`, `crit`, `int`, `mdef`), `resolveEnemyScaling` (retorna congelado `{baseLevel, maxScalingLevel, heroLevel, effectiveLevel, additionalLevels}` com `effectiveLevel = max(baseLevel, min(heroLevel, maxScalingLevel))`), `getEffectiveEnemyLevel` e `computeScaledEnemyStats` (resultado congelado `{maxHp, hp, atk, def, eva, acc, crit, int, mdef}` com `hp = maxHp`; cresce `floor(additionalLevels / everyLevels) * amount` por atributo em `growth`; ACC/EVA 0..100, CRIT 0..50, ATK/DEF/INT/MDEF ≥ 0; valida definição, nível e stats lançando `TypeError`/`RangeError`, inclusive para `NaN`, níveis fracionários, `maxScalingLevel < baseLevel`, `everyLevels < 1` e crescimento negativo/desconhecido). |
| `js/systems/abyssalWatcher.js` | Sistema puro do Vigia do Abismo (sem Phaser/DOM): `ABYSSAL_WATCHER_TYPE`, `WARNING_KEYS`, `ABYSSAL_WATCHER_CONFIG` (limiares 100/125/140/150/155, mensagens, `enabled`), `createAbyssalWatcherState`, `resetForNewFloor`, `advanceTurn` (incrementa 1 turno e emite cada aviso/surgimento uma vez), `trySpawnWatcher` (célula transitável, conectada ao herói via BFS, livre de herói/inimigos vivos/saída; prioriza fora da visão e mais distante; mantém pendente se falhar), `removeWatcher`, `isWatcherActive`, `getWatcherId`, `getTurnCount`, `wasWarningShown`, `isEnabled`, `setTurnCountForDebug`. |
| `js/systems/abyssalWatcherAI.js` | `WATCHER_AI_STATES`, `WATCHER_AI_CONFIG` e `AbyssalWatcherAI`: perseguição persistente sem patrulha, usa `findPath`/`findPathToAdjacent` existentes (sem atravessar paredes), bloqueia herói/outros inimigos, ataca uma vez por turno quando `attackRangeCells` + LOS, `onAttacked` registra a posição e vira para o agressor, `kill` interrompe movimento; ignora turno enquanto um passo está em andamento. |
| `js/systems/turns.js` | `TURN_PHASES`, `TURN_ACTIONS` (`MOVE`/`ATTACK`/`WAIT`), `WAIT_DECISIONS`, `runEnemyMoveTurn`, `runWaitTurn`, `runHeroAttackTurn`, `resolveWaitRequest` e `shouldConsumeQueuedWait`: orquestração pura dos turnos e das decisões da ampulheta; todos os turnos executam o turno normal da IA (`EnemyAI.takeTurn`) uma única vez por inimigo vivo. |
| `js/systems/turnFlow.js` | Fluxo puro de transição de fases e buffer de comandos: `COMMAND_TYPES`, `COMMAND_REQUEST_DECISIONS`, `createMoveCommand`, `createAttackCommand`, `isValidCommand`, `resolveCommandRequest`, `shouldApplyBufferedCommand`, `getEnemyTurnRemainingSeconds`, `resolveEnemyPhaseTiming` (tempo restante da fase `enemies` = máximo entre passos animados e hold de ataque, com excedente do quadro). |
| `js/systems/heroCombat.js` | `HERO_COMBAT_EVENTS` e `HeroCombatController` (ordem de ataque, aproximação, recálculo, cancelamento). |
| `js/systems/inventory.js` | Modelo imutável de inventário/equipamentos: `createInventory`, `createStarterInventory`, getters/setters, `canEquipItem`, `equipItemFromInventory` (`EQUIP_RESULT`), `unequipSlot` (`UNEQUIP_RESULT`), `computeEquipmentBonuses` (soma `maxHp`/alias `hp`, `atk`, `def`, `eva`, `acc`, `crit`, `int`, `mdef` de itens equipados), primeiro espaço livre e contadores. |
| `js/systems/progression.js` | Progressão pura: `LEVEL_STAT_FIELDS`, `createProgression` (`{level: 1, xp: 0}` congelado), `getLevelEntry`, `getXpThreshold`, `getXpToNextLevel` (`null` no 99), `getLevelForXp`, `getXpProgress` (XP no nível, próximo requisito, fração e `isMaxLevel`), `grantExperience` (acumula XP, sobe vários níveis, preserva excedente, teto 99), `getLevelStatDeltas` (sem CRIT) e `awardDefeatExperience` (paga `xpReward` uma única vez só com derrota confirmada). |
| `js/systems/sceneModel.js` | Listas de desenho da cena (`floors`, `decals`, `rails`, `walls`, `doors`, `props`, `torches`, `lanterns`, `portals` — portas ficam fora de `walls`), pickables com polígonos de silhueta (paredes/portas por `WALL_PICK_POLYGON` e props por `PROP_TYPES[].pick`; pickables de porta com `kind: 'door'` e `doorId`), `buildEnemyPickable`, `findPickableAt` (com opção `translucentWalls`), `resolvePointerTarget` (inimigos → pickables → fora → célula; bloqueio de porta devolve `doorId`), `describeCell` (porta mostra `door.label`). |
| `js/systems/cameraController.js` | Adaptador da câmera: bounds, follow com lerp, zoom acumulado com tween, recentralizar. |
| `js/scenes/BootScene.js` | Preload pelo manifesto, progresso/erro no HUD, registro de animações, início da DungeonScene. |
| `js/scenes/DungeonScene.js` | Montagem visual (decalque de água animado, trilhos, props estáticos/animados, lanternas, portas), tochas/portal, oclusão de paredes, herói, inimigos (IA/combate em turnos), progressão (`progression`, `_buildHeroBaseStats`, `_computeHeroStats`, `_recomputeHeroStats`, `_awardEnemyXp`, `_applyLevelUp` com HP parcial e flag `xpAwarded` por inimigo), turnos e espera agendada (`waitQueued`/ampulheta), buffer de comando (`pendingCommand`), fluxo de fases em laço com tempo remanescente (`update`/`_finishFrame`, `_updateHeroPhase`, `_updateEnemyPhase` via `resolveEnemyPhaseTiming`, `_completePendingStepAtTransition`, `_advanceHeroVisual`, `_applyBufferedCommand`, `_stepCompletedThisFrame`), Vigia do Abismo (`abyssalWatcher`, avanço do contador em `_startWorldTurn`, `_trySpawnAbyssalWatcher` com retry por pendência e visão real, `_removeAbyssalWatcher`, `transitionToFloor`, teclas `F1`–`F4` só com `?debug`), portas interativas (`doorPromptOpen`, `_tryDoorInteraction`, `_openDoorPrompt`, `_closeDoorPrompt`, `_onDoorConfirm` com `movement.teleport` + atualização de visão/oclusão/vinheta/câmera + `_startWorldTurn`, `_onDoorCancel`; pause do mundo e bloqueio de entrada com o prompt aberto; `Esc` fecha o prompt antes dos painéis), marcadores, entrada, HUD sincronizado ao fim do quadro (inclui estado da ampulheta, inimigo em destaque e nível/XP), campo de visão (sincroniza a vinheta), inventário (abre/fecha, pausa o mundo, limpa espera e comando guardado, equipa/desequipa e recalcula atributos), derrota/reinício, loop. |
| `js/entities/Hero.js` | Sprite + sombra + animações; a cena avança o `HeroMovement` e o `Hero` sincroniza sprite/sombra e animação pelo movimento real (`movement.isMoving`, `walk` contínuo inclusive no avanço visual da fase `enemies`; ataque e morte prioritários); ataque, clarão de dano e derrota com animação de queda (`hero_death`). |
| `js/entities/Enemy.js` | Entidade visual genérica de inimigo (dirigida por `definition`): sprite + sombra + barra de vida; sincroniza `EnemyAI`/`AbyssalWatcherAI`; ataque, clarão de dano, morte com fade, área de clique dinâmica e `destroy()` para desaparecimento imediato (troca de andar/remoção). |
| `js/ui/hud.js` | `Hud`: textos do HUD, vitais (PV, ATK, DEF, ACC, EVA, CRIT, INT e MDEF), progressão (`setProgression`: nível, XP acumulada, requisito seguinte/nível máximo, barra), aviso de evolução (`showLevelUp`/`clearLevelUp`, não bloqueante), painel do inimigo, floaters, overlay de derrota, tela de inventário/equipamentos (ícones dos itens, cliques para equipar/desequipar, detalhes, contadores), vinheta de campo de visão (variáveis CSS), botão-ampulheta (`describeWaitButton`/`setTurnState`), prompt de porta (`openDoorPrompt`/`closeDoorPrompt`, botões `door-confirm`/`door-cancel` ligados em `bind`), botões, toast, loading/erro; `formatCell`/`formatDirection`/`formatItemBonuses`/`formatItemSummary`/`formatProgressionText`/`describeLevelUp`. |
| `js/main.js` | Cria `Hud`, configura `Phaser.Game`, registra HUD no `registry`, hook `?debug`. |

## 4. Regras de jogo da Etapa 1 (não quebrar)

- Mapa atual de teste **30×30**, base 0. `heroStart` em `(2, 27)` com
  `facing: 'se'`; duas salas (`area_inicio` rect `{x:1,y:25,w:5,h:4}` e
  `area_norte` rect `{x:1,y:19,w:5,h:5}`) separadas pela linha de paredes
  `y = 24`; porta interativa `porta-norte` em `(3, 24)` (`side: 'left'`,
  `sprite: 'wall_porta_0'`, `enabled: true`, `allowReturn: true`,
  `label: 'Porta da Câmara Norte'`), com células de interação `(3, 25)` e
  `(3, 23)`. O mapa não posiciona objetos, trilhos, tochas, lanternas, água,
  saída nem inimigos; os catálogos/assets e as regras das seções 4.1–4.5 e 4.11
  continuam no projeto e cobertos pelos testes (a célula da porta é parede `#`
  com `walkable: false`, o A* não atravessa; ver seção 4.13).
- Projeção: `worldX = (x - y) * 32`, `worldY = (x + y) * 16`. Inversa em
  `worldToFractionalGrid`; célula por arredondamento `floor(v + 0.5)`.
- Direções: `SE=(+1,0)`, `SW=(0,+1)`, `NE=(0,-1)`, `NW=(-1,0)`. A ordem das
  linhas dos spritesheets é `SE, SW, NE, NW` (`DIRECTION_ORDER`).
- Movimento é por células ortogonais (sem diagonais). Cada passo dura
  `MOVEMENT_CONFIG.stepDurationSeconds`. Trocar de rota no meio do passo mantém
  o passo atual e planeja a partir de `movement.cell`; cancelar conclui o passo
  atual e para no centro de uma célula. A posição lógica nunca “teleporta” por
  movimento/rota; a única exceção é `movement.teleport(x, y, facing)` na
  travessia confirmada de porta (seção 4.13), que limpa a fila e não conta
  passo.
  O avanço visual e a conclusão lógica do passo são separados (`isStepPending`,
  `advanceVisual`, `completePendingStep`, `advanceStep`; ver seção 4.7).
- A* usa Manhattan e ordem fixa de expansão das direções; é determinístico.
- Colisão: parede, objeto (footprint), fora do mapa e célula ocupada por
  inimigo vivo. **O selo de saída é transitável nesta etapa** (não há regra de
  vitória); a liberação/bloqueio da saída fica para a etapa de objetivos.
- Clique: `resolvePointerTarget` prioriza inimigos visíveis vivos (área de
  clique dinâmica do inimigo, testada primeiro); em seguida as silhuetas
  poligonais das paredes e objetos, testadas da maior para a menor profundidade
  (sem prioridade especial para o centro do piso); fora do mapa → `outside`;
  por fim a célula sob o ponteiro decide entre piso transitável e bloqueado
  (`describeCell`). Paredes translúcidas por oclusão do herói
  (`_translucentWallCells`) não capturam o clique, deixando-o atravessar até o
  piso visível atrás. Clicar em bloqueado mostra marcador e **não altera a
  rota**. A regra completa está na seção 4.9.
- Profundidade: piso `-1000`, decalque `-900`; objetos com volume usam
  `(x + y) * 10 + camada` (parede 3, tocha 3.2–3.5, portal 3.6, objeto 4,
  inimigo 4.8, herói 5; objetos usam `max(x+y)*10 + 4 + depthOffset`, com
  `depthOffset = 1` na mesa e no banco). Barra de vida
  do inimigo usa a camada do inimigo `+0.6`. Marcadores de rota usam a
  camada da célula; marcador de bloqueio fica acima de tudo (`100000`).
- Paredes: imagem 64×88, origem `(0.5, 72/88)`, posicionada no centro da célula
  (topo 72 px acima do centro, base 16 px abaixo). Não usar alinhamento antigo.
- Tochas: presas a paredes `#` (nunca em portal/grade), com piso visível na face
  escolhida (`left` = piso em `(x, y+1)`, `right` = piso em `(x+1, y)`).
- Oclusão: `DungeonScene._updateWallOcclusion` deixa translúcidas (alpha 0.26)
  paredes com profundidade maior que a do herói cuja caixa se sobrepõe à
  silhueta dele, escondendo o brilho das tochas dessas paredes. Preserve esse
  comportamento ao mexer em profundidades ou tamanhos.
- HUD exibe coordenadas em base 1 (`formatCell`) e rótulos em português.

## 4.1 Regras da Etapa 2 (combate — não quebrar)

- **Inimigos** no catálogo `ENEMY_TYPES` (6 tipos comuns, na ordem original de
  posicionamento):
  `skeleton` em `(20, 14)` `nw`, `goblin_scout` em `(9, 2)` `sw`,
  `corrupted_forest_wolf` em `(13, 7)` `nw`, `wandering_zombie` em `(6, 9)`
  `nw`, `skeleton_guard` em `(22, 16)` `nw` e `stonehide_ogre` em `(20, 4)`
  `sw`; cada um com sua patrulha em ciclo. No `dungeon1.js` atual (mapa de teste
  30×30, seção 4.13) `DUNGEON_ONE.enemies` está vazio; as regras de posição e
  patrulha continuam validadas por `tests/dungeonMap.test.js` com mapas de
  teste. Id derivado `<tipo>-<índice>` (`skeleton-0`). `DungeonMap` valida tipo
  em `ENEMY_TYPES`, piso livre, sem sobreposição com objetos/herói e patrulha
  em piso livre.
- **Catálogo `ENEMY_TYPES`** (`enemyConfig.js`, congelado): `skeleton`
  (**Esqueleto Comum**, nível-base 1: `35 PV, 23 ATK, 8 DEF, 5% EVA, 15% ACC,
  2% CRIT, 0 INT, 0 MDEF`, 4 XP, 2 GP reservado, passo 0,36 s, visão 8/120°;
  escala até o nível 10 conforme a seção 4.11);
  `goblin_scout` (`35 PV, 8 ATK, 2 DEF, 15% EVA, 12% ACC, 8% CRIT`, passo
  0,26 s, visão 7/130°); `skeleton_guard` (`75 PV, 12 ATK, 5 DEF, 5% EVA, 12%
  ACC, 4% CRIT`, passo 0,40 s, visão 8/120°); `wandering_zombie` (`80 PV, 11
  ATK, 4 DEF, 0% EVA, 6% ACC, 1% CRIT`, passo 0,48 s, visão 6/100°);
  `corrupted_forest_wolf` (`50 PV, 12 ATK, 2 DEF, 20% EVA, 15% ACC, 10% CRIT`,
  passo 0,24 s, visão 9/140°); `stonehide_ogre` (`110 PV, 15 ATK, 6 DEF, 0%
  EVA, 8% ACC, 6% CRIT`, passo 0,55 s, visão 7/110°). `ai` traz padrões (`alertWaitTurns`, `patrolPauseTurns`,
  `searchPauseTurns`, `memoryTurns`, `patrolRetryTurns`, `attackRangeCells`),
  sobrescritos por tipo; a IA (`EnemyAI`) é orientada a dados e não hardcoda
  tipo. `Enemy.js` é a entidade visual genérica única.
- **Frames e chaves**: todos os spritesheets de inimigo têm 4 linhas
  (`SE, SW, NE, NW`); chaves `<tipo>_<estado>_<direção>`
  (`enemyAnimationKey`/`enemyTextureKey`) e texturas `<tipo>_<estado>`
  registradas no manifesto. `skeleton` (sprites do pacote gratuito *Skeleton |
  FREE*, Pixiblop) usa quadros 80×80, origem `55.5/80` (pivô `[40, 55.5]`) e
  `idle/walk/attack/death = 6/6/6/6`; `walk` reutiliza quadros de `idle`,
  `attack` desloca 0–3 px e `death` colapsa verticalmente (fallback mínimo de
  `tools/import_skeleton.py`, pois o pacote gratuito só traz `idle`). Os cinco
  novos usam quadros 128×128, `idle/walk/attack/death = 6/6/8/6`, origem
  vertical calculada do apoio dos pés (`lowest_pixel_y_by_direction` do pacote,
  pela metade), com `pick`, `shadow`, `hpBar.offsetY` e FPS próprios em
  `enemyConfig.js`.
- **Atributos** (fonte: `progressionConfig.js`/`combatConfig.js`/`enemyConfig.js`):
  herói no nível 1 com `50 PV, 15 ATK, 13 DEF, 3% EVA, 15% ACC, 5 INT, 5 MDEF
  e 5% CRIT`; níveis superiores vêm da tabela de progressão (seção 4.10), com
  CRIT sempre independente (base 5% + equipamentos); inimigos conforme a tabela
  de `ENEMY_TYPES` acima. Dano base `max(1, ATK - DEF)`; acerto
  `80 + ACC do atacante - EVA do defensor`, limitado a 5%..95%; crítico só
  depois de acertar, chance = CRIT do atacante limitada a 0%..50%, dano
  `max(1, Math.round(danoBase × 1,5))` (`critMultiplier` configurável,
  arredondamento `Math.round`); erro nunca é crítico. `stats`/`combat` são
  puros e imutáveis; `resolveAttack` devolve `{outcome: 'miss'|'hit'|'defeated',
  hit, critical, roll, chance, critRoll, critChance, damage, hpBefore, hpAfter,
  defeated, defender}` (um sorteio para acerto e, se acertar com CRIT > 0, um
  segundo sorteio independente para crítico).
- **Visão** (`vision.js`): alcance e cone vêm de `definition.vision` (limites
  atuais 6–9 células, 100°–140°; esqueleto 8 células/120°), linha de visão por
  Bresenham bloqueada por paredes/objetos. Em `chase`, um herói adjacente
  dentro de `attackRangeCells` com linha de visão livre continua visível mesmo
  fora do cone.
- **IA** (`enemyAI.js`, parâmetros padrão do esqueleto): estados `patrol`,
  `alert`, `chase`, `search`, `return`, `dead`; `alertSeconds = 0.26`; passo
  `0.36 s` (sobrescrito por `definition.tileDurationSeconds`); pausa de
  patrulha `1.0 s`; recarga de ataque `1.05 s`; memória `2.6 s`; pausa de busca
  `0.7 s`; recálculo `0.4 s` (pausas em turnos vêm de `definition.ai`). Ao parar
  um passo em `chase`, o inimigo encara o herói. Ser atacado (`onAttacked`)
  alerta, vira o inimigo para o agressor e registra a célula do atacante como
  última posição conhecida. **Ataque por iniciativa**: `takeTurn()` emite no
  máximo um evento `AI_EVENTS.ATTACK` congelado (com `enemyId`, `direction`,
  `target`), sem iniciar passo no mesmo turno, quando o estado é `chase`, o
  herói está vivo, a distância Manhattan está entre 1 e
  `definition.ai.attackRangeCells` e há linha de visão livre (`hasLineOfSight`);
  em `alert` com `waitTurns` esgotado e herói visível, muda para `chase` e
  decide no mesmo turno. `TURN_ACTIONS` (`turns.js`) mapeia o evento para
  `ATTACK`, o passo iniciado para `MOVE` e o resto para `WAIT`; cada inimigo
  recebe uma única chamada por turno (se `movement.isMoving`, a chamada é
  ignorada). Herói morto/ausente (`alive: false`) faz o inimigo voltar à
  patrulha sem atacar; `dead` não age nem emite eventos. A grade de pathfinding
  bloqueia a célula do herói e `findPathToAdjacent` resolve a aproximação.
  `retaliate()` foi removido: o alvo de um ataque do herói revida pelo mesmo
  caminho (`onAttacked` → `alertWaitTurns` → `chase` → ataque no turno normal),
  sem segunda retaliação e sem mover no turno em que ataca.
- **Ordem de ataque do herói** (`heroCombat.js`): cada clique em um inimigo
  chama `requestAttack(id)` e gera no máximo **uma** tentativa de ataque quando
  o herói está adjacente e sem recarga (`heroAttackCooldownSeconds = 0.6`,
  `heroRepathSeconds = 0.35`). A aproximação bloqueia a célula do alvo e as
  células ocupadas por outros inimigos vivos, e mira vizinhos ortogonais
  livres. Clicar em piso/parede/fora cancela a ordem
  pendente; botão direito/`Esc`/botão **Cancelar ordem** cancela ordem e rota;
  clicar em outro inimigo reordena para o novo alvo. O HUD destacado mostra o
  alvo da ordem, senão um inimigo em alerta/perseguição/busca, senão o vivo
  mais próximo.
- **Caminhos ocupados**: `HeroNavigator` recebe `isOccupied(x, y)` e bloqueia
  células com inimigos vivos; cada inimigo bloqueia a célula do herói, as dos
  demais inimigos no mesmo turno e as `blockedCells` reservadas pela rota do
  herói (`runEnemyMoveTurn`/`runHeroAttackTurn` recebem `blockedCells`; a cena
  passa `movement.remainingCells`), evitando que inimigo e herói terminem o
  passo na mesma célula.
- **Derrota/reinício**: herói com 0 PV para imediatamente (`movement.halt()`),
  `hero.defeated = true`, toca a animação de queda `hero_death` (8 fps, congela
  no último quadro), HUD “Derrotado”, overlay de derrota visível e ordens
  bloqueadas. `R` ou o botão `data-action="restart"` chamam `scene.restart()`
  somente quando `defeated`; o estado (`heroStats`, IA, todos os inimigos) é
  recriado do zero em `create()`. O inimigo derrotado chama `ai.kill()`, toca
  morte e fade, oculta barra e deixa de ser alvo. Não há vitória/narrativa nesta
  etapa.
- **Feedback**: clarão de dano via `setTint` + `Phaser.TintModes.FILL` e
  `clearTint`; faísca aditiva `fx_hit_spark`; tremor `camera.shake(140, 0.004)`;
  floaters DOM posicionados por `(mundo - camera.worldView) * camera.zoom`. No
  `SHUTDOWN`, limpar listeners de teclado/input, HUD, floaters e overlay.

## 4.2 Inventário, itens e equipamentos (não quebrar)

- **Configuração** (`inventoryConfig.js`): `INVENTORY_CONFIG = { capacity: 20,
  columns: 5, rows: 4 }`; `EQUIPMENT_SLOTS` na ordem Elmo (`helmet`), Armadura
  (`armor`), Calça (`legs`), Bota (`boots`), Capa (`cape`), Luva (`gloves`),
  Escudo (`shield`), Arma (`sword`), Acessório 1 (`accessory1`) e Acessório 2
  (`accessory2`). As duas categorias de acessório usam `accepts: 'accessory'`;
  todas as armas (espadas, clava, maça, lança e cajado) usam `accepts: 'sword'`.
- **Catálogo** (`items.js`): 60 itens congelados
  `{id, name, category, icon: 'assets/items/<id>.png', bonuses: {atk, def, eva}}`:
  - 50 armaduras do pacote *Idylwild's Armory* (7 elmos, 11 armaduras, 6 calças,
    4 botas, 7 luvas/braçadeiras, 1 capa, 6 escudos, 8 acessórios — 4 anéis e
    4 amuletos `tile046`–`tile049`);
  - 10 armas do pacote *Weapons*, todas `category: 'sword'`: `wooden_club`
    (+2 ATK), `nature_staff` (+3 ATK/+1 DEF/+1 EVA), `stone_mace` (+4 ATK/−1
    EVA), `crystal_lance` (+5 ATK/+1 EVA), `silver_sword` (+5 ATK/+1 DEF),
    `crimson_sword` (+7 ATK/−1 EVA), `lightning_blade` (+7 ATK/+2 EVA),
    `twilight_sword` (+9 ATK/−2 EVA), `solar_sword` (+10 ATK/−1 EVA) e
    `arcane_sword` (+12 ATK/+1 EVA).
  `eva` é em pontos percentuais e pode ser negativa. Ícones são assets DOM
  (não entram em `ASSET_MANIFEST`); `tests/items.test.js` valida existência,
  tamanho 32×32 e a escala de ATK das armas.
- **Inventário inicial**: `STARTER_EQUIPMENT = { armor: 'leather_jacket',
  boots: 'cloth_shoes', accessory1: 'copper_ring', sword: 'wooden_club' }`
  (herói no nível 1 começa com 50 PV, 18 ATK, 14 DEF, 8% EVA, 15% ACC, 5% CRIT,
  5 INT e 5 MDEF) e `STARTER_BACKPACK` com 18 itens
  (9 armaduras variadas + as 9 demais armas, para todas serem testáveis),
  deixando 2 espaços livres; os 39 itens restantes ficam para loot futuro.
- **Modelo puro** (`inventory.js`): estado congelado com `equipment` e `slots`.
  `equipItemFromInventory(inventory, index, slotId = null)` equipa no primeiro
  espaço compatível vazio ou troca com o primeiro compatível (acessórios usam
  `accessory2` se `accessory1` estiver ocupado; o item antigo volta ao índice de
  origem); retorna `{inventory, changed, reason, slotId, item, previousItem}`
  com `EQUIP_RESULT = { EQUIPPED, SWAPPED, EMPTY, INCOMPATIBLE }`.
  `unequipSlot(inventory, slotId)` guarda no primeiro espaço vazio
  (`UNEQUIP_RESULT = { UNEQUIPPED, EMPTY, FULL }`; mochila cheia não altera o
  estado). `computeEquipmentBonuses(inventory)` soma bônus de itens equipados
  em `{maxHp, atk, def, eva, acc, crit, int, mdef}` (`maxHp` também aceita o
  alias `hp`; tolera itens sem `bonuses`/valores não finitos; campos ausentes
  valem zero). Índice/espaço inválidos lançam `RangeError`.
- **Atributos**: `withStatBonuses(stats, bonuses)` em `stats.js` soma
  ATK/DEF/EVA/ACC/CRIT/INT/MDEF e bônus de PV máximo (`maxHp`/alias `hp`),
  preserva `hp` limitado ao novo `maxHp`, mantém ATK/DEF/INT/MDEF ≥ 0 e limita
  EVA e ACC a 0..100 e CRIT a 0..50 (`COMBAT_CONFIG.maxCritChance`).
  `DungeonScene` recalcula `heroStats` a cada equipar/desequipar
  (`_recomputeHeroStats`, usando o nível atual da progressão) e o
  combate/HUD usam o valor atualizado.
- **UI** (`index.html`/`style.css`/`hud.js`): overlay modal em DOM puro com
  paperdoll do herói (`hero_idle` animado em CSS), 10 slots ao redor (2
  acessórios na base), grade 5×4 com 20 espaços, contadores `x/10` e `x/20`,
  painel `#inventory-details` e botão **Fechar**. Slots são `<button>` gerados a
  partir da configuração; ocupados exibem `<img>` 32×32 (`image-rendering:
  pixelated`), vazios exibem silhueta SVG. Hover mostra nome + bônus; clique
  chama `onEquipItem(index)`/`onUnequipSlot(slotId)` via delegação de eventos
  registrada em `Hud.bind` (removida no retorno do bind). Mensagens de feedback
  vão para `#inventory-details` (`setInventoryMessage`).
- **Abertura/fechamento**: tecla `I` (`keydown-I`) ou botão
  `data-action="inventory"` alternam; fechar também por `Esc` (tem prioridade
  sobre cancelar ordem), botão `data-action="inventory-close"` ou clique no
  backdrop. Com o inventário aberto `DungeonScene.update` retorna cedo (mundo
  pausado: passos, turnos e animações de movimento não avançam), cliques,
  roda, `C` e `+/-` são ignorados e a ampulheta fica desabilitada; abrir a tela
  limpa uma espera agendada (seção 4.6). A derrota fecha a tela e bloqueia nova
  abertura; `SHUTDOWN` e reinício fecham a tela e restauram o inventário
  inicial.
- **Escopo**: não há loot/drops, uso de itens, durabilidade, classes, magias ou
  mana; INT e MDEF crescem pela tabela e aceitam bônus de itens, mas ainda não
  têm efeito em combate físico/magia. `tests/inventory.test.js`, `tests/items.test.js`,
  `tests/stats.test.js` e `tests/progression.test.js` cobrem modelo, catálogo,
  ícones, inventário inicial, equipar/trocar/desequipar, mochila cheia, bônus e
  evolução de nível com equipamentos.

## 4.3 Campo de visão visual do herói (não quebrar)

- `HERO_FIELD_OF_VIEW` em `sceneConfig.js` define `innerRadiusCells = 3.5`,
  `midRadiusCells = 5.5`, `outerRadiusCells = 8.5`, `midOpacity = 0.46`,
  `maxOpacity = 0.93`, `focusOffsetY = -28` e `worldPixelsPerCell =
  hypot(32, 16)` (passo ortogonal isométrico). O efeito é **apenas visual**:
  não altera colisão, IA, visão dos inimigos, linha de visão nem combate.
- `computeVisionOverlayLayout` (`js/systems/visionOverlay.js`) é pura e recebe
  posição do herói, canto visível da câmera (`camera.worldView`) e zoom;
  devolve centro em px de tela, raios em px e opacidades limitadas a 0..1.
- A cena chama `_syncVisionOverlay()` em `create`, no `update` (inclusive com o
  inventário aberto), no `RESIZE` e passa o layout para `Hud.setVisionOverlay`,
  que atualiza variáveis CSS de `#vignette`. A vinheta fica em `z-index: 5`,
  abaixo do HUD (`10`), inventário (`15`) e overlays, com `pointer-events: none`
  para não roubar cliques. O `#vignette` também mantém o gradiente linear
  superior/inferior.
- Ajustes visuais devem ser feitos em `HERO_FIELD_OF_VIEW`/CSS; o teste
  `tests/visionOverlay.test.js` cobre conversão tela/mundo, escala por zoom,
  raios crescentes, clamp de opacidades e entradas inválidas.

## 4.4 Cenário adicional (amostra Gridwright — não quebrar)

- **Licença**: amostra *Gridwright Isometric Dungeon & Caves - Free Sample
  v1.0* (“Art by Gridwright”). Uso pessoal/comercial, modificação e distribuição
  dentro do jogo final permitidos; proibido revender/redistribuir o pacote (ou
  versões modificadas) como assets; crédito mantido em `assets/objects/CREDITS.md`
  e no `README.md`. O pacote bruto **não** entra no repositório.
- **Assets**: 22 arquivos derivados da amostra — `rail_01..15.png` (64×64 ou
  64×32), `lantern.png` (tira 256×128, 4 quadros 64×128), `chest_wood.png`,
  `minecart_gold.png`, `stalagmite_large.png` (64×96), `crystals_violet.png` e
  `mushrooms_glowing.png` em `assets/objects/`, e a água `cavewater.png` (tira
  256×64, 4 quadros 64×64) em `assets/tiles/`. Gerados por `python
  tools/import_gridwright.py --pack <pasta da amostra>`; não editar PNGs à mão.
- **Âncoras (corrigidas em relação ao 1x)**: o pacote 2x posiciona o desenho em
  `cellRef - anchor2x`, onde `cellRef` é o centro do losango. Origens Phaser:
  - peças de trilho 64×64 (joins 1, 3, 5, 7–15): `originX = 0.5`,
    `originY = 0.5` (`railOriginY` devolve `0.5`);
  - peças de trilho 64×32 (joins 2, 4, 6): `originY = 0` (a âncora 2x fica no
    topo da imagem);
  - `minecart_gold`, `chest_wood`, `crystals_violet` e `mushrooms_glowing`
    (64×64): `originY = 0.5`;
  - `stalagmite_large` (64×96): `originY = 64/96`;
  - lanterna (64×128): `originY = 96/128 = 0.75` (`LANTERN_LAYOUT`), `offsetY =
    12` no centro da parede e `flipX` quando presa à face esquerda;
  - água: é **decalque de piso** (`decal_cave_water`, `assets/tiles/cavewater.png`,
    spritesheet 4×64×64, `originY = 0.5`, camada `DEPTH_LAYERS.DECAL = -900`,
    animação `decal_cave_water_flow`, 8 fps), não é prop nem pickable.
  `tests/props.test.js`, `tests/sceneModel.test.js` e `tests/animations.test.js`
  cobrem essas origens e dimensões.
- **Trilhos** (`rails` em `dungeon1.js`): 8 células — `(8..13, 9)`, `(12, 8)`,
  `(12, 7)`. São overlay de piso (`DEPTH_LAYERS.FLOOR_OVERLAY = -880`), **não
  bloqueiam** movimento nem clique e não entram em `pickables`. O bitmask de
  joins é calculado por `DungeonMap` pela vizinhança ortogonal (`NE=1` →
  `(x, y-1)`, `SE=2` → `(x+1, y)`, `SW=4` → `(x, y+1)`, `NW=8` → `(x-1, y)`),
  escolhendo `railTextureKey(joins)` = `prop_rail_XX`. Células precisam ser piso
  livre (sem parede/objeto) e únicas.
- **Lanternas** (`lanterns` em `dungeon1.js`): 4 em paredes simples (`#`, nunca
  portal/grade) com piso visível na face: `(2, 12)` left, `(7, 11)` right,
  `(19, 3)` left e `(17, 11)` left. `side` é derivado quando omitido; a face
  esquerda exige piso em `(x, y+1)` e a direita em `(x+1, y)`. Animação
  `prop_lantern_burn` (4 quadros, 8 fps), profundidade
  `cellDepth(x, y, DEPTH_LAYERS.LANTERN = 3.45)` e registro em
  `_registerWallItem` com `lantern.x/lantern.y` para participar da oclusão.
- **Água da caverna** (`w` em `layout` → `MAP_LEGEND.w = { type: 'floor',
  walkable: false, decal: 'cave_water' }`): duas células em `(4, 14)` e
  `(5, 14)`, renderizadas como `Sprite` animado na camada de decalque
  (`decal_cave_water_flow`), fora de `pickables`. `DungeonMap.isWalkable` exige
  `tile.walkable === true`, então essas células bloqueiam movimento e A*;
  clicar nelas mostra o bloqueio com o rótulo **Água da caverna**
  (`describeCell`). O cogumelo brilhante fica sobre `(5, 14)` (`blockedBy` do
  objeto prevalece). As antigas células `(3, 13)` e `(4, 13)` agora são piso
  livre.
- **Props novos**: `minecart_gold` em `(10, 9)`, `chest_wood` em `(2, 6)`,
  `stalagmite_large` em `(19, 12)`, `crystals_violet` em `(5, 13)` e
  `glowing_mushrooms` em `(5, 14)`. Todos têm footprint 1×1, bloqueiam movimento
  e exibem rótulo/hover; são imagens estáticas com sombra em `PROP_SHADOWS`. O
  baú e o carrinho são apenas visuais: **não** há loot, interação nem novas
  regras.
- **Mapa atual**: o `dungeon1.js` vigente é o mapa de teste 30×30 com duas
  salas e a porta (seção 4.13); os 24 objetos, a água, os trilhos, as tochas, as
  lanternas, a saída e os 6 inimigos descritos nas seções 4.1–4.5 **não estão
  posicionados** no mapa atual — permanecem nos catálogos/assets e nos testes
  (`tests/dungeonMap.test.js`, `tests/props.test.js`,
  `tests/animations.test.js`); `tests/dungeonData.test.js` cobre o mapa atual.

## 4.5 Mobiliário da taverna (pacote Village Tavern — não quebrar)

- **Licença**: pacote *Village Tavern*
  (`medieval_village_village_tavern_sprites_v1.0`), de **PtDesigns**, liberado em
  **CC0 1.0 Universal** (uso pessoal/comercial, modificação e redistribuição
  permitidos, sem atribuição obrigatória). Créditos e texto da licença em
  `assets/objects/CREDITS.md` e no `README.md`; o pacote bruto **não** entra no
  repositório.
- **Assets**: 4 arquivos derivados em `assets/objects/` gerados por
  `python tools/import_tavern.py --pack <pasta do pacote>` a partir de `sprites/`
  (recorte da área opaca, redução Lanczos e limpeza do alfa das bordas):
  - `01_oak_tavern_table.png` → `table.png` (112×95);
  - `02_wooden_bench.png` → `bench.png` (96×78);
  - `04_keg_rack.png` → `keg_rack.png` (52×59);
  - `21_storage_barrel.png` → `barrel.png` (42×56).
  Não editar esses PNGs à mão.
- **Substituições de arte**: `prop_barrel` usa `barrel.png` (origem
  `(0.5, 50/56)`, pick poligonal, rótulo **Barril**) e `prop_table` usa
  `table.png` (origem `(40/112, 59/95)`, escala `0,5`, footprint 1×1,
  `depthOffset = 1`, pick poligonal, rótulo **Mesa**), com duas instâncias no
  mapa: `(3, 17)` no Salão de Entrada e `(10, 8)` no Salão Principal. Colisão,
  profundidade e áreas de clique continuam compatíveis com o restante do mapa.
- **Props da taverna no catálogo**: `bench` (96×78, origem `(32/96, 48/78)`,
  footprint 2×1, `depthOffset = 1`, pick poligonal, rótulo **Banco**, sombra em
  `PROP_SHADOWS`) permanece em `PROP_TYPES`, no manifesto (`prop_bench`) e nos
  testes, mas **não está posicionado no mapa atual** (as células `(2, 16)` e
  `(3, 16)` ficaram livres); `keg_rack` (52×59, origem `(0.5, 54/59)`, footprint
  1×1, pick poligonal, rótulo **Suporte de barris**) permanece em `(3, 8)`, ao
  lado do barril em `(2, 8)`. Quando posicionados, ambos bloqueiam movimento,
  entram em `pickables` e têm sombra em `PROP_SHADOWS`.
- **Mapa atual**: o `dungeon1.js` vigente é o mapa de teste 30×30 com duas
  salas e a porta (seção 4.13); os props da taverna (mesa, barril, suporte de
  barris), a água, os trilhos, as tochas, as lanternas e os inimigos descritos
  acima **não estão posicionados** no mapa atual — permanecem no catálogo, no
  manifesto e nos testes. O banco nunca pode voltar para `(10, 7)`/`(11, 7)`
  (isolava o corredor superior) nem bloquear passagens estreitas quando o mapa
  completo for restaurado.
- `tests/props.test.js` valida dimensões dos PNGs, origens, footprint, rótulos e
  manifesto; `tests/sceneModel.test.js` e `tests/animations.test.js` cobrem
  clique/modelo e chaves, e `tests/dungeonData.test.js` cobre o mapa atual.

## 4.6 Turnos, indicador de turno e espera (ampulheta — não quebrar)

- **Modelo de turnos** (`js/systems/turns.js`, puro): fases `TURN_PHASES.HERO`
  (`'hero'`) e `TURN_PHASES.ENEMIES` (`'enemies'`). São turnos válidos: cada
  passo concluído pelo herói (`runEnemyMoveTurn`), cada tentativa válida de
  ataque do herói (`runHeroAttackTurn`) e cada espera (`runWaitTurn`). Em todos
  eles cada inimigo vivo recebe **uma** chamada a `EnemyAI.takeTurn`, com no
  máximo uma ação principal: `ATTACK` (evento `AI_EVENTS.ATTACK`), `MOVE` (passo
  iniciado, `moved: true`) ou `WAIT` (investigar/aguardar/blocked). Inimigos
  hostis atacam por iniciativa própria quando estão em `chase`, dentro de
  `attackRangeCells` e com LOS, sem precisar ser atacados antes. `blockedCells`
  (próximos passos da rota do herói, vindos de `movement.remainingCells`) é
  repassado a `runEnemyMoveTurn` e `runHeroAttackTurn`; no ataque do herói o
  alvo recebe `onAttacked` na cena antes do turno e revida pelo mesmo caminho,
  sem retaliação separada. `runHeroAttackTurn` aceita `targetId` por
  compatibilidade (a decisão ofensiva é do turno normal da IA). A cena resolve
  cada evento `ATTACK` por `_handleEnemyAttack`, calcula
  `_worldTurnHoldMs` como o máximo das animações de ataque do turno e só volta à
  fase do herói quando nenhum inimigo está se movendo e o hold terminou — não
  encurtar essas animações.
- **Espera**: `runWaitTurn` executa o turno normal da IA **sem** `blockedCells`
  (a rota do herói já foi encerrada), então os inimigos podem atacar por
  iniciativa se estiverem hostis e ao alcance, ou mover/aguardar; a espera não
  altera `completedSteps`. Decisões em
  `WAIT_DECISIONS`: `START` (parado na fase do herói — consome a espera na
  hora), `QUEUE` (herói em passo ou fase `enemies` — agenda para o próximo
  turno do herói), `ALREADY_QUEUED` (já existe espera agendada; no máximo uma)
  e `IGNORE` (derrota ou inventário aberto), resolvidas por
  `resolveWaitRequest({ defeated, inventoryOpen, phase, moving, waitQueued })`.
  `shouldConsumeQueuedWait({ phase, moving, waitQueued, defeated,
  inventoryOpen })` só consome a espera na fase do herói, com o herói parado e
  sem derrota/inventário aberto.
- **Cena** (`DungeonScene`): `waitQueued` (resetado em `create`, derrota,
  reinício e `SHUTDOWN`), `_onWait`, `_startWaitTurn` e
  `_startWorldTurn({ attackTargetId, wait })`. Consumir/agendar a espera cancela
  a ordem de ataque e chama `navigator.cancel({ dropUnstarted: true })`
  (`HeroMovement.cancelPath({ dropUnstarted: true })`): um passo ainda com
  `progress === 0` é descartado sem sair do centro da célula, mas um passo já
  iniciado termina normalmente. `update` consome a espera agendada antes de
  `_updateHeroPhase` (no laço de fases, início de cada segmento da fase do
  herói — ver seção 4.8). A espera compartilha a **pendência única** com o
  comando guardado (`pendingCommand`): `_onWait` limpa `pendingCommand` e
  `_queueMoveCommand`/`_queueAttackCommand` limpam `waitQueued`. Uma nova ordem
  válida de movimento/ataque, `Esc`/botão direito/botão **Cancelar ordem**,
  abrir o inventário, a derrota, o reinício e o `SHUTDOWN` limpam
  `waitQueued` e `pendingCommand`; cliques em alvo bloqueado/fora do mapa a
  preservam (e também preservam a rota). Com o inventário aberto o mundo fica
  pausado e `_onWait` retorna `IGNORE`.
- **UI**: botão `data-action="wait"` (rótulo **Esperar** com SVG de ampulheta
  pixelada) em `.hud-panel--controls` e `#hud-wait-tag`; `describeWaitButton`
  (puro) e `Hud.setTurnState({ phase, disabled, pending })` definem
  `data-state` (`hero`/`enemies`/`disabled`), `data-pending`
  (`true`/`false`), `disabled`/`aria-disabled`, `title`/`aria-label` e o rótulo
  curto (“1 turno”, “inimigos”, “agendada”, “—”). O estado `disabled` cobre
  inventário aberto e derrota; `pending` marca a espera agendada.
  `Hud.bind` mapeia `onWait`; `_refreshHud` inclui fase, pendência e bloqueio
  no snapshot e chama `setTurnState`; o feedback sai por `hud.setStatus`.
  Animações CSS do botão respeitam `prefers-reduced-motion`.
- **Testes**: `tests/turns.test.js` (turnos, espera, decisões e consumo),
  `tests/movement.test.js`/`tests/navigator.test.js` (`dropUnstarted`) e
  `tests/hud.test.js` (`describeWaitButton`, `setTurnState` e evento `wait`).
- **Não fazer**: encurtar animações de ataque, duplicar/perder turnos, deixar
  um inimigo atacar mais de uma vez no mesmo turno ou mover e atacar no mesmo
  turno, reintroduzir `retaliate()`/turno de retaliação separado, adicionar
  tecla de atalho nova para esperar ou permitir mais de uma espera agendada.

## 4.7 Interpolação e continuidade visual (Etapa 2 Revengate — não quebrar)

- **Modelo puro** (`HeroMovement` em `js/systems/movement.js`):
  - `isStepPending` é `isMoving && progress >= 1`: a interpolação chegou ao fim
    da célula, mas `completedSteps` ainda não foi incrementado e o próximo
    passo/turno não abriu.
  - `advanceVisual(deltaSeconds)` avança apenas a interpolação até o teto
    `progress = 1`, sem chamar `_completeStep`, sem incrementar
    `completedSteps`, sem iniciar a fila e sem alterar `direction`; devolve o
    tempo excedente em segundos (0 se ainda não chegou ao fim; o próprio delta
    se o herói está parado ou o passo já está pendente; 0 para deltas inválidos).
  - `completePendingStep()` conclui o passo pendente uma única vez (incrementa
    `completedSteps` e inicia o próximo da fila, se houver) e devolve boolean;
    não consome tempo. Sem passo pendente, não faz nada.
  - `advanceStep(deltaSeconds)` = avanço visual + conclusão se chegou ao fim,
    no máximo **uma** conclusão por chamada; devolve
    `{ completed, leftoverSeconds }`. `update`, `setPath`, `cancelPath` e
    `halt` mantêm o comportamento anterior (inclusive `dropUnstarted`: um passo
    pendente com `progress === 1` não é descartado).
- **Cena** (`DungeonScene`):
  - Fase `hero` (`_updateHeroPhase`): `advanceStep(dtSeconds)` no modelo;
    `hero.update(deltaMs)` (timers/sync); se concluiu, chama exatamente um
    `_startWorldTurn()` e aplica `leftoverSeconds` com `_advanceHeroVisual` ao
    próximo passo (já na fase `enemies`, sem concluir); se não concluiu,
    `_evaluateHeroCombat(dtSeconds)`.
  - Fase `enemies` (`_updateEnemyPhase`): `heroCombat.tick(dtSeconds)`,
    `_advanceHeroVisual(dtSeconds)` (guarda o excedente do quadro, nunca
    conclui), `hero.update(deltaMs)`, `_advanceEnemyMovements(dtSeconds)` e
    decremento de `_worldTurnHoldMs`. Só termina quando nenhum inimigo vivo está
    se movendo e o hold chegou a zero; então `turnPhase = HERO`,
    `movement.completePendingStep()` e, se concluiu, `_evaluateHeroCombat(0)`
    (replaneja o combate no limite sem tick duplo; um ataque pode abrir o turno
    dos inimigos via `_handleHeroAttack`), senão `_startWorldTurn()` abre o
    turno de movimento. Se a fase voltar a `enemies`, o excedente é aplicado
    visualmente ao próximo passo e `hero.refresh()` sincroniza o sprite — sem
    quadro morto.
  - Consequências obrigatórias: **nenhuma** conclusão de passo/`completedSteps`
    dentro da fase `enemies` (a transição de fase acontece antes de
    `completePendingStep`); no máximo uma conclusão por quadro; exatamente um
    turno inimigo por célula concluída (no limite, se o herói atacar assim que
    o passo pendente conclui, o ataque abre o turno dos inimigos no lugar do
    turno de movimento, sem turno extra); o excedente além de `progress = 1` é
    descartado; `_heroTurnCell()` usa `movement.position` arredondado.
- **Herói** (`Hero`): `_sync` escolhe a animação por `movement.isMoving`
  (`walk` enquanto houver passo, inclusive no avanço visual durante `enemies`;
  `idle` só ao parar), sem `_advanceMovement` e sem forçar `idle` entre passos;
  se a direção não mudar, o `walk` não reinicia. Ataque (`_attackTimer`) e
  derrota (`defeated`) continuam prioritários (o ataque não é interrompido).
  `Hero.update(deltaMs)` atualiza timers/sincroniza e, por padrão, **não**
  avança o modelo (`advanceMovement: false`); a cena é a única dona do avanço
  (`advanceMovement: true` mantém o atalho antigo para compatibilidade).
  `markDefeated()`/`movement.halt()` interrompem passo parcial ou pendente no
  centro da célula de destino, sem contar o passo e sem esperar turno.
- **Interações preservadas**: espera agendada só é consumida na fase `hero`
  com o herói parado (`shouldConsumeQueuedWait`; `_onWait` continua encerrando
  a rota com `dropUnstarted` e limpando-a em ordem/cancelamento/derrota);
  inventário aberto congela também o avanço visual e o progresso dos inimigos;
  derrota/reinício e `SHUTDOWN` descartam o estado pendente.
- **Testes**: `tests/movement.test.js` (avanço visual, teto 1, conclusão única,
  excedente preservado, troca/cancelamento/halt durante avanço visual,
  `update` compatível) e `tests/turnFlow.test.js` (simulação pura com `dt`
  fixo: um turno inimigo por célula, nenhuma conclusão em `enemies`, rota longa
  com turnos mais lentos/curtos, troca de destino, cancelamento, transições no
  mesmo quadro com hold e comando guardado, teto de uma conclusão por quadro).
- **Não fazer**: concluir passo ou incrementar `completedSteps` na fase
  `enemies`; concluir mais de uma célula por quadro; abrir turno duplicado ou
  descartar célula; forçar `idle`/reiniciar `walk` no meio da rota; encurtar
  animações de ataque; fazer `advanceVisual` iniciar a fila ou
  consumir mais de um passo.

## 4.8 Ritmo, transições e comandos durante animações (Etapa 3 — não quebrar)

- **Helper puro** (`js/systems/turnFlow.js`): `COMMAND_TYPES` (`move`/`attack`),
  `COMMAND_REQUEST_DECISIONS` (`apply`/`queue`/`ignore`), `createMoveCommand`,
  `createAttackCommand`, `isValidCommand`, `resolveCommandRequest` (fase do
  herói aplica; `enemies` guarda; derrota/inventário aberto ignora),
  `shouldApplyBufferedCommand` (só na fase `hero` com comando válido e sem
  derrota/inventário), `getEnemyTurnRemainingSeconds` (máximo entre o tempo
  restante dos passos animados dos inimigos vivos e `holdMs`, nunca a soma) e
  `resolveEnemyPhaseTiming` (`{finished, elapsedSeconds, leftoverSeconds}`;
  com `deltaSeconds >= remaining`, devolve o excedente do quadro para a fase do
  herói começar no mesmo quadro). Nada conhece Phaser, DOM, sprites ou cenas.
- **Fluxo de fases na cena** (`DungeonScene.update`): laço limitado
  (`MAX_PHASE_SEGMENTS = 6`) que carrega `remainingSeconds` de um segmento para
  o seguinte: fase `enemies` (`_updateEnemyPhase`) → aplica comando guardado →
  conclui passo pendente ou devolve o excedente → fase `hero`
  (`_consumeQueuedWaitIfReady`/`_updateHeroPhase`). O tempo excedente do quadro
  entre fases é aproveitado sem quadro morto; `hero.update(rawDeltaMs)` roda uma
  única vez ao fim do quadro. `_stepCompletedThisFrame` (zerado a cada quadro)
  garante **no máximo uma conclusão de célula por quadro**, mesmo quando o
  excedente enche o próximo passo (`progress = 1` pendente) e o turno inimigo
  seguinte é vazio. `_completePendingStepAtTransition` conclui o passo pendente
  já com `turnPhase = hero`, reavalia o combate no limite
  (`_evaluateHeroCombat(0)`) e abre exatamente um turno (movimento ou ataque
  do herói).
- **Pausas só em combate**: `_worldTurnHoldMs` continua sendo o **máximo** das
  animações de ataque dos inimigos no turno (não soma), corre em paralelo aos
  passos dos inimigos (via `resolveEnemyPhaseTiming`) e não é criado para passos
  comuns nem para a espera. Os tempos de `COMBAT_CONFIG`/`ENEMY_TYPES` não são
  encurtados.
- **Buffer de comando durante `ENEMIES`**: clique esquerdo de movimento/ataque
  na fase `enemies` não altera a rota/ordem no meio da fase; `_onPointerDown`
  consulta `resolveCommandRequest` e guarda uma única próxima intenção
  (`pendingCommand`, via `_queueMoveCommand`/`_queueAttackCommand`) com feedback
  no toast e no HUD. Ao terminar a fase dos inimigos, `_applyBufferedCommand`
  aplica o comando no início da fase `hero` (ou o consome com o bloqueio
  normal se o destino ficou inválido): movimento cancela ordem de ataque ativa
  e chama `_requestMoveOrder`; ataque chama `_requestAttackOrder`. Assim não há
  mudança de direção “fantasma” nem salto; se o passo atual estava pendente, o
  replanejamento parte da célula de referência (`movement.cell`).
- **Pendência única**: `pendingCommand` e `waitQueued` são mutuamente
  exclusivos — guardar movimento/ataque zera `waitQueued`; esperar zera
  `pendingCommand` (`_onWait`, `_startWaitTurn`); `_requestAttackOrder` zera
  `waitQueued`; `Esc`, botão direito e **Cancelar ordem** (`_cancelCurrentOrder`)
  limpam pendência, espera, ordem de ataque e rota imediatamente, inclusive
  durante `enemies`. Cliques em alvo bloqueado/fora do mapa preservam rota,
  espera e comando guardado. Abrir o inventário (`_setInventoryOpen`), a derrota
  (`_handleHeroDefeat`), o reinício (`_restart`/`create`) e o `SHUTDOWN` limpam
  `pendingCommand` e `waitQueued`.
- **HUD/ampulheta**: `_finishFrame(dtSeconds)` roda depois de todas as transições
  do quadro e chama `_refreshHud(false)`; o estado da ampulheta
  (`hero`/`enemies`/`disabled`), o rótulo de estado (`Andando`/`Atacando`/
  `Turno dos inimigos`/`Parado`/`Derrotado`) e `data-pending` refletem a fase
  vigente no instante exato da troca. O comando guardado não marca
  `data-pending` da ampulheta (o feedback é o toast).
- **Testes**: `tests/turnFlow.test.js` cobre os helpers puros e a simulação de
  fases com `dt` fixo (incluindo transição com hold, comando guardado aplicado
  no início da fase do herói, excedente que enche o próximo passo com turno
  vazio e teto de uma conclusão por quadro).
- **Não fazer**: mutar rota/ordem durante a fase `enemies`; permitir mais de uma
  pendência (espera + comando); criar hold para passos comuns; encurtar
  animações de ataque; duplicar/perder turnos ou concluir duas
  células no mesmo quadro; adicionar atalhos novos ou fila de comandos além da
  pendência única.

## 4.9 Precisão da seleção por clique (não quebrar)

- **Ordem de resolução** (`resolvePointerTarget` em `js/systems/sceneModel.js`,
  puro):
  1. inimigos visíveis vivos (`enemyPickables` dinâmicos, testados primeiro);
  2. pickables de paredes/props da maior para a menor profundidade, usando a
     silhueta poligonal real de cada sprite;
  3. fora do mapa → `outside`;
  4. a célula sob o ponteiro (`worldToGrid`) decide: piso transitável → `floor`;
     qualquer outra (parede, objeto sem silhueta no ponto, água, etc.) →
     `blocked` com o rótulo de `describeCell`.
- **Sem prioridade do centro do piso**: não existe mais
  `FLOOR_CLICK_CENTER_RADIUS` nem atalho que force `floor` no centro geométrico
  de uma célula andável. Se a silhueta visível de uma parede/objeto cobre o
  ponto clicado, vence o elemento visível à frente. Consequência aceita: as
  células andáveis totalmente cobertas por sprites à frente não são clicáveis
  diretamente no mapa, mas continuam alcançáveis por rota/A* e visíveis quando
  o herói se aproxima.
- **Silhuetas**: paredes usam `WALL_PICK_POLYGON` (hexágono
  `(0,-72),(32,-56),(32,1),(0,16),(-32,1),(-32,-56)` relativo ao centro da
  célula, derivado da máscara opaca real dos PNGs 64×88) e props usam
  `PROP_TYPES[].pick` (`polygonPick`, vértices congelados relativos à âncora,
  já escalados e alinhados à origem do sprite). Os polígonos não devem ser
  inflados para capturar pisos vizinhos nem encolhidos para deixar buracos na
  silhueta.
- **Paredes translúcidas**: `_translucentWallCells()` na cena reúne as células
  de paredes visíveis com `alpha <= 0.5` (oclusão do herói) e as repassa em
  `options.translucentWalls` para `findPickableAt`/`resolvePointerTarget`; essas
  paredes não capturam o clique, que atravessa até o piso visível atrás. A
  célula da própria parede continua bloqueada quando nenhuma outra silhueta
  vence (via `describeCell`).
- **Visão/neblina**: `_buildEnemyPickables` só inclui inimigos visíveis;
  `applyVisibilityToTarget` marca como `hidden`/`Escuridão` qualquer alvo em
  célula `unseen`, e a cena ignora cliques em piso ou inimigo ocultos
  (marcador de bloqueio + mensagem “Escuridão em …”).
- **Testes**: `tests/isoMath.test.js` (centros, bordas, cantos, células
  adjacentes, coordenadas negativas, limites e hexágono de parede),
  `tests/sceneModel.test.js` (piso visível ao lado de parede/barril/mesa,
  objeto/parede/inimigo/fora, parede translúcida, neblina),
  `tests/visionOverlay.test.js` (câmera deslocada e zoom),
  `tests/props.test.js` (polígonos congelados e dimensões) e
  `tests/roomVisibility.test.js` (visibilidade/neblina).

## 4.10 Progressão, XP, níveis e INT/MDEF (não quebrar)

- **Tabela oficial** (`js/config/progressionConfig.js`): `HERO_LEVEL_TABLE` com
  os **99 níveis** (1..99) transcritos exatamente da tabela do herói de Secret
  of Mana fornecida pelo usuário (`Level, Exp, HP, Str, Agl, Con, Int, Wis, Hit,
  Def, Eva, MDef`). Mapeamento: `Exp→xp`, `HP→maxHp`, `Str→atk`, `Agl→acc`,
  `Def→def`, `Eva→eva`, `Int→int`, `MDef→mdef`; `con`, `wis` e `hit` ficam
  preservados como referência, sem efeito nas regras atuais. Os valores são
  exatos: **não** aplicar fórmulas, arredondamento ou interpolação. Pontos de
  referência: nível 1 `(0 XP, 50 PV, 15 ATK, 15 ACC, 13 DEF, 3 EVA, 5 INT, 5
  MDEF)`, nível 10 `(2049 XP, 137/22/22/22/5/10/12)`, nível 20 `(25115 XP,
  234/31/31/31/7/14/19)`, nível 50 `(763494 XP, 524/56/56/56/14/28/40)` e nível
  99 `(9999682 XP, 999/99/99/99/24/50/75)`. `MAX_LEVEL = 99` e não existe
  registro para o nível 100.
- **CRIT independente**: não existe na tabela; permanece `HERO_BASE_CRIT = 5` em
  `combatConfig.js`, acrescido apenas por equipamentos, com chance limitada a
  0..50% e multiplicador 1,5×. `HERO_COMBAT_STATS` deriva do nível 1 da tabela e
  mantém `crit: 5`, `int` e `mdef`; não duplicar atributos-base em outro lugar.
- **Modelo puro** (`js/systems/progression.js`): estado congelado `{level, xp}`
  (`createProgression` = nível 1, 0 XP). `grantExperience` soma XP acumulada sem
  nunca diminuir, deriva o nível pelo maior limiar atingido, sobe **vários
  níveis de uma vez**, preserva o excedente e limita o nível a 99 (a XP continua
  acumulando no 99, sem nível 100). `getXpProgress` devolve `xpInLevel`,
  `xpSpan`, `xpForNext` (`null` no nível máximo), `xpRemaining`, `fraction` e
  `isMaxLevel`. `getLevelEntry`/`getXpThreshold`/`getXpToNextLevel`/
  `getLevelForXp` consultam a tabela; `getLevelStatDeltas` devolve os ganhos por
  campo (sem CRIT).
- **Equipamentos e atributos** (`stats.js`/`inventory.js`): `createStats` aceita
  `int`/`mdef` opcionais (padrão 0, não negativos); `withStatBonuses` soma
  `atk/def/eva/acc/crit/int/mdef` e bônus de PV máximo (`maxHp`, alias `hp`),
  preserva os PV atuais limitados ao novo máximo, mantém INT/MDEF ≥ 0, EVA/ACC
  0..100 e CRIT 0..50; `computeEquipmentBonuses` soma `maxHp`/`hp/atk/def/eva/
  acc/crit/int/mdef` (o catálogo atual só usa atk/def/eva; os demais ficam
  prontos para itens futuros, sem criar itens novos). `carryHpOnMaxHpIncrease`
  implementa a evolução do HP: `hpNovo = min(maxHpNovo, hpAtual + max(0,
  maxHpNovo − maxHpAtual))` — ex.: 30/50 → 39/59, **sem cura total** e sem
  duplicar bônus nem perder equipamentos.
- **Cena** (`DungeonScene`): `progression` é criado em `create` (e zerado no
  construtor); `_buildHeroBaseStats(level)` lê a tabela e fixa CRIT base;
  `_computeHeroStats(level, currentHp)` reaplica `computeEquipmentBonuses` do
  zero; `_recomputeHeroStats` recalcula ao equipar/desequipar preservando o HP
  atual; `_applyLevelUp` usa `carryHpOnMaxHpIncrease` e dispara **um** aviso
  discreto; `_awardEnemyXp(enemy)` usa `awardDefeatExperience` e marca
  `enemy.xpAwarded = true`, garantindo pagamento único. Em `_handleHeroAttack`,
  a XP só é concedida no ramo `result.defeated` (inimigo vivo não paga; derrota
  já paga não paga de novo). A XP é concedida mesmo se o herói derrotar o
  inimigo e o turno dos inimigos continuar em seguida.
- **Inimigos** (`enemyConfig.js`): cada tipo tem `xpReward` inteiro positivo
  obrigatório (skeleton 4 — fixo, sem escalar com o nível —, goblin_scout 12,
  skeleton_guard 24, wandering_zombie 26, corrupted_forest_wolf 16,
  stonehide_ogre 40). `xpReward` é apenas recompensa: não altera atributos nem
  IA dos monstros. `gpReward` (skeleton 2, demais 0) é reservado para o sistema
  monetário futuro; não há moeda/loja.
- **HUD** (`index.html`/`style.css`/`hud.js`): o painel do herói exibe nível,
  XP acumulada / próximo requisito (ou “NÍVEL MÁXIMO” no 99, sem requisito
  inexistente), barra de XP, PV e atributos ATK/DEF/ACC/EVA/CRIT/INT/MDEF;
  `_refreshHud` inclui nível, XP e INT/MDEF no snapshot e chama
  `setProgression(getXpProgress(progression))`. O aviso de evolução é um banner
  DOM não bloqueante (`#hud-levelup`, `aria-live`, `pointer-events: none`,
  auto-oculta), com `describeLevelUp` gerando “NÍVEL N ALCANÇADO!” (e
  “(+K níveis)” quando sobe vários), detalhe de atributos e “Nível máximo” no 99.
  `clearLevelUp` é chamado em `create`, derrota, `SHUTDOWN` e `destroy`.
- **Testes**: `tests/progression.test.js` cobre tabela (99 níveis, exatidão,
  checksums, ordenação, sem duplicatas/incompletos), mapeamento, CRIT
  independente, XP inicial/insuficiente/excedente/múltiplos níveis/máximo 99/sem
  nível 100, equipamentos sem duplicação, HP parcial, deltas e premiação de
  inimigos (`xpReward` só na derrota, uma vez, vivo não paga). Também ampliam a
  cobertura: `stats.test.js` (int/mdef, bônus de PV máximo, `carryHp...`),
  `inventory.test.js` (novos campos de bônus), `enemyConfig.test.js`
  (`xpReward`), `hud.test.js` (`setProgression`, `describeLevelUp`,
  `formatProgressionText`, INT/MDEF), `combat.test.js`/`turns.test.js`
  (atributos do nível 1).
- **Não fazer**: crescer CRIT com nível; usar fórmulas/arredondamento para
  gerar atributos; curar totalmente ao subir de nível; duplicar bônus de
  equipamentos; conceder XP para inimigo vivo ou mais de uma vez; criar nível
  100; implementar escolha de bônus, pontos livres, classes, magias, mana,
  dano/ataques mágicos, resistências, escalonamento além do configurado (novos
  tipos/fórmulas globais), novos itens ou save sem autorização explícita.

## 4.11 Escalonamento parcial de inimigos (Esqueleto Comum — não quebrar)

- **Regra pura** (`js/systems/enemyScaling.js`, sem Phaser/DOM):
  `effectiveLevel = max(baseLevel, min(heroLevel, maxScalingLevel))`;
  `additionalLevels = effectiveLevel - baseLevel` (nunca negativo); cada
  atributo em `growth` soma `floor(additionalLevels / everyLevels) * amount`;
  atributos sem entrada em `growth` não crescem. `resolveEnemyScaling` devolve
  `{baseLevel, maxScalingLevel, heroLevel, effectiveLevel, additionalLevels}`;
  `computeScaledEnemyStats` devolve `{maxHp, hp, atk, def, eva, acc, crit, int,
  mdef}` congelado com `hp = maxHp`. Limites: ACC/EVA 0..100, CRIT
  0..`COMBAT_CONFIG.maxCritChance` (50), ATK/DEF/INT/MDEF ≥ 0, `maxHp` inteiro
  positivo; entradas inválidas (`NaN`, nível < 1/fracionário, `maxScalingLevel <
  baseLevel`, `everyLevels < 1`, crescimento negativo/desconhecido, stats
  ausentes) lançam `TypeError`/`RangeError`.
- **Configuração por tipo** (`enemyConfig.js`): cada tipo declara `baseLevel`,
  `maxScalingLevel`, `stats`, `growth`, `xpReward` e `gpReward`
  (independentes, sem fórmula global). Esqueleto Comum: `baseLevel: 1`,
  `maxScalingLevel: 10`, `growth` `{maxHp: {amount: 5, everyLevels: 1}, atk:
  {amount: 1, everyLevels: 1}, def: {amount: 1, everyLevels: 2}, acc:
  {amount: 1, everyLevels: 3}, eva: {amount: 1, everyLevels: 5}}`; CRIT, INT e
  MDEF não têm crescimento. Resultados esperados (PV/ATK/DEF/ACC/EVA, CRIT 2,
  INT 0, MDEF 0): herói 1 → 35/23/8/15/5; 5 → 55/27/10/16/5; 8 →
  70/30/11/17/6; 10, 20 e 99 → 80/32/12/18/6 (teto 10). Os demais tipos têm
  `baseLevel: 1`, `maxScalingLevel: 1`, `growth: {}` e nunca escalam.
- **Uso na cena** (`DungeonScene._createEnemy`): `computeScaledEnemyStats(
  definition, this.progression?.level ?? 1)` é chamado **uma única vez na
  criação** do inimigo; o resultado vira `createStats(...)` do inimigo. Um
  inimigo vivo não muda quando o herói sobe de nível, e `definition.stats` /
  `definition.growth` nunca são alterados (config congelado). No fluxo atual
  todos os inimigos nascem em `create()` com o herói no nível 1; o
  escalonamento atua em qualquer criação futura (ex.: reinício com herói em
  nível maior ou novos spawns).
- **XP**: o Esqueleto Comum paga `xpReward: 4` fixo (não escala com o nível do
  inimigo) pela mesma via `awardDefeatExperience`/`xpAwarded`, só na derrota
  confirmada e uma única vez. Testes: `tests/enemyScaling.test.js` cobre níveis
  1/5/8/10/20/99, nível-base, teto, crescimento fracionado, CRIT/INT/MDEF sem
  crescimento, preservação dos dados configurados, limites e entradas
  inválidas.
- **Não fazer**: alterar atributos-base configurados ao escalar; escalar
  inimigo já vivo; crescer CRIT/INT/MDEF do esqueleto; escalar XP; aplicar
  escalonamento aos cinco tipos sem `growth`; criar fórmula global rígida para
  todos os tipos; ultrapassar o teto.

## 4.12 Vigia do Abismo (inimigo especial — não quebrar)

- **Configuração** (`enemyConfig.js`): tipo `abyssal_watcher` (nome “Vigia do
  Abismo”) com stats `maxHp: 500, atk: 60, def: 30, eva: 10, acc: 35, crit: 10,
  int: 0, mdef: 30`, `baseLevel: 10`, `maxScalingLevel: 10`, `growth: {}`,
  `xpReward: 0`, `gpReward: 0`, passo 0,45 s, visão 12/150°, animações próprias,
  quadros 256×256 com `6/6/8/6` em `idle/walk/attack/death`, `originY: 1.0`,
  pick/sombra/barra próprios. `defineEnemyType` aceita `xpReward` inteiro não
  negativo (0 é válido para o Vigia; os demais tipos continuam com XP > 0) e
  `awardDefeatExperience` não paga XP quando `xpReward` é 0.
- **Sprites** (`assets/characters/abyssal_watcher_{idle,walk,attack,death}.png`
  e `abyssal_watcher_meta.json`): derivados dos PNGs fornecidos pelo usuário
  (`idle_4x6`, `stealth_walk_4x6`, `death_4x6` e `attacks_4x8`, 416×416, 4
  direções `SE, SW, NE, NW`) por `tools/import_abyssal_watcher.py`, reduzidos a
  256×256 e centralizados; os originais não são alterados nem versionados como
  pacote. Créditos em `assets/characters/CREDITS.md` e no `README.md`. Não
  editar os PNGs derivados à mão nem inventar sprites.
- **Regras puras** (`js/systems/abyssalWatcher.js`, sem Phaser/DOM):
  - estado imutável `createAbyssalWatcherState(config)` com `turnCount: 0`,
    `warningsShown: {}`, `awakened`, `spawned`, `watcherId`, `pendingSpawn`,
    `currentFloor: 0`.
  - `advanceTurn` só é chamado em `_startWorldTurn` (passo concluído, ataque
    válido ou espera): incrementa `turnCount` em 1 e emite **uma única vez por
    andar** os eventos nos turnos 100 (`first`: “Você escuta correntes sendo
    arrastadas nas profundezas...”), 125 (`second`: “O ar fica pesado. Algo
    parece observar seus movimentos...”), 140 (`final`: “Uma presença terrível
    se aproxima. É melhor encontrar a saída!”), 150 (`awakening`: “O VIGIA DO
    ABISMO DESPERTOU!”) e 155 (`spawn`: “ELE SABE QUE VOCÊ ESTÁ AQUI!”,
    evento `watcher_spawn`); o contador nunca reinicia ao disparar aviso.
    Cliques, inventário, painéis, cursor, zoom, pausa e herói parado não
    incrementam.
  - `trySpawnWatcher` só age com `pendingSpawn && !spawned`; escolhe célula
    transitável, conectada ao herói (BFS ortogonal), fora do herói, de
    inimigos vivos e do selo de saída (`map.exit`); prioriza fora da visão
    (`isVisibleToHero`/`RoomVision.isVisible`, fallback por alcance+LOS) e depois
    a maior distância Manhattan, de forma determinística. Sem célula válida
    devolve o mesmo estado (`pendingSpawn` permanece) para nova tentativa nos
    turnos seguintes, sem repetir o aviso (que já está marcado em
    `warningsShown`).
  - `resetForNewFloor(state, floorNumber)` zera contador, avisos, `awakened`,
    `spawned`, `watcherId` e `pendingSpawn` para o novo andar; `removeWatcher`
    limpa `watcherId` mantendo `spawned: true` (não re-spawna no mesmo andar).
    `setTurnCountForDebug` ajusta o contador e marca os avisos já vencidos.
- **IA** (`js/systems/abyssalWatcherAI.js`, pura): sem patrulha; persegue o
  herói em todos os turnos (inclusive sem linha de visão; usa `lastKnownHero`
  quando o herói está ausente/morto), usa o A* existente (`findPath`/
  `findPathToAdjacent`) sem atravessar paredes e bloqueia a célula do herói e
  `isCellBlocked`; ataca uma única vez quando Manhattan ≤ `attackRangeCells`
  (1) e `hasLineOfSight`; nunca move e ataca no mesmo turno; `takeTurn` retorna
  `[]` se `!alive` ou `movement.isMoving` (sem passos/ataques duplicados);
  `onAttacked` registra a célula do agressor e vira para ele; `kill` interrompe
  o movimento. O runner genérico de `turns.js` (`runEnemyMoveTurn`/`runWaitTurn`/
  `runHeroAttackTurn`) já aceita a IA sem alterar o algoritmo global.
- **Cena** (`DungeonScene`): `abyssalWatcher` criado em `create`; em
  `_startWorldTurn` avança o contador, mostra avisos no HUD e, enquanto
  `pendingSpawn && !spawned`, chama `_trySpawnAbyssalWatcher` (retry a cada
  turno). O spawn cria `AbyssalWatcherAI` (com `definition.tileDurationSeconds`)
  + `Enemy` via `createStats(definition.stats)` (sem escalonamento), com id
  `abyssal_watcher-<andar>-<turno>`, `xpAwarded: true` e feedback de surgimento.
  A derrota do Vigia em `_handleHeroAttack` o remove do andar sem XP/GP;
  `_removeAbyssalWatcher({ death, direction })` toca morte/fade ou destrói a
  entidade (`Enemy.destroy`) e limpa `watcherId`. `transitionToFloor(número)`
  (e o atalho privado `_resetAbyssalWatcherForNewFloor`) remove o Vigia sem
  animação de morte, cancela pendências e reseta o estado — ponto de integração
  para andares futuros, sem criar sistema de andares. `SHUTDOWN`, `create` e
  `_restart` descartam o estado.
- **Depuração** (somente com `window.__GAME__`/`?debug`): `F1` avança 1 turno
  (retry de spawn incluído), `F2` cicla os turnos-chave 99/124/139/149/154
  recomeçando um andar limpo e removendo o Vigia ativo, `F3` força o turno 155
  e tenta o surgimento, `F4` remove o Vigia; listeners removidos no `SHUTDOWN`.
- **Testes**: `tests/abyssalWatcher.test.js` (atributos fixos sem
  escalonamento, sem XP, contador 1×/turno, avisos únicos 100/125/140/150/155,
  prioridade fora da visão > distância, conectividade, exclusão de
  herói/inimigos/saída, pendência com retry, reset de andar, debug de turnos) e
  `tests/abyssalWatcherAI.test.js` (perseguição persistente sem LOS, A* sem
  cruzar paredes, ataque com alcance/LOS, sem passo+ataque no mesmo turno,
  integração com turnos, `onAttacked`, herói ausente/morto, `kill`).
- **Não fazer**: conceder XP/GP/drops ao Vigia; escaloná-lo; criar imunidade;
  duplicar avisos ou turnos; reiniciar o contador ao emitir aviso; surgir sobre
  herói/inimigo/saída ou em célula desconectada; abandonar a perseguição ao
  sair da visão; atravessar paredes; alterar o A*/IA global dos inimigos
  comuns; adicionar andares, equipamentos, magias, fórmulas ou dependências.

## 4.13 Portas interativas e travessia entre salas (não quebrar)

- **Mapa atual** (`js/config/dungeon1.js`): 30×30, duas salas declaradas em
  `rooms` (`area_inicio` rect `{x:1,y:25,w:5,h:4}` e `area_norte` rect
  `{x:1,y:19,w:5,h:5}`), separadas pela linha de paredes `y = 24`. `heroStart`
  em `(2, 27)` com `facing: 'se'`. `doors` contém `porta-norte` em `(3, 24)`,
  `side: 'left'`, `sprite: 'wall_porta_0'`, `label: 'Porta da Câmara Norte'`,
  `enabled: true`, `allowReturn: true`. A célula da porta continua sendo parede
  `#` (`walkable: false`): o A* e o movimento comum **não** atravessam nem
  incluem a porta como piso. Objetos, trilhos, tochas, lanternas, água, saída e
  inimigos não são posicionados neste mapa de teste, mas catálogos/assets e
  regras continuam cobertos por testes.
- **Regras puras** (`js/systems/doors.js`, sem Phaser/DOM):
  `DOOR_SIDES` (`left`/`right`), `DOOR_SPRITES` (`left` → `wall_porta_0`,
  `right` → `wall_porta_1`), `getDoorSideSprite`, `doorSideCells` (`side:
  'left'` → células `(x, y+1)` e `(x, y-1)`; `side: 'right'` → `(x+1, y)` e
  `(x-1, y)`), `isHeroAdjacentToDoor`, `getDoorHeroSide`, `canTraverseDoor` e
  `describeDoor`. A travessia é **bidirecional**: da célula de um lado o
  destino é a célula oposta; `enabled: false` bloqueia a porta; no lado `to`
  (retorno) `allowReturn: false` bloqueia; destino fora do mapa, não
  transitável ou ocupado por inimigo vivo falha sem mover o herói.
- **Validação do mapa** (`js/systems/dungeonMap.js`): `_resolveRooms` exige
  que, quando `rooms` é declarado, cada piso pertença a exatamente uma sala,
  sem sobreposição, retângulos dentro do mapa e apenas sobre piso;
  `_resolveDoors` exige id único, célula de parede `#` sem portal/grade, `side`
  válido, sprite coerente com o lado (`wall_porta_0`/`wall_porta_1`) e ambas as
  células de interação como piso transitável pertencente a uma sala. Expõe
  `map.rooms`, `map.doors`, `getRoomId`/`getRoom`/`getRoomTiles` e
  `getDoorAt`/`getDoorById`.
- **Cena e modelo** (`sceneModel.js`, `DungeonScene.js`): `buildSceneModel`
  separa as portas de `walls` (lista `doors` própria), com a mesma origem
  vertical de parede (`72/88`), profundidade `(x + y) * 10 + DEPTH_LAYERS.WALL`
  e pick `WALL_PICK_POLYGON` (`kind: 'door'`, `doorId`); `resolvePointerTarget`
  devolve bloqueio com `doorId` e `describeCell` mostra o rótulo da porta. Com
  o herói parado em uma das células de interação e na fase `hero`, o clique
  esquerdo/toque abre o prompt `#door-overlay` (sem consumir turno), cancela
  espera/comando guardados, pausa o mundo (`doorPromptOpen` faz `update`
  retornar cedo e bloqueia cliques/teclas de jogo/ampulheta/inventário),
  mostrando “Deseja atravessar esta porta?”. Longe da porta, em movimento ou em
  porta desabilitada, apenas mostra marcador + mensagem (“Aproxime-se da porta
  para atravessá-la.” / “Esta porta está trancada.”), sem criar rota. Na fase
  `enemies`, apenas avisa para aguardar o turno dos inimigos.
- **Confirmação** (`_onDoorConfirm`): revalida com `canTraverseDoor`; se válido,
  chama `movement.teleport(destino, direção)`, onde a direção é
  `directionBetween(célulaDoHerói, célulaDaPorta)` (passo em direção à porta,
  não o salto de 2 células), atualiza `hero.refresh`, marcador/rota, câmera
  (`recenter`), visão/neblina da sala (`vision.update` + `_updateVisibility`),
  oclusão (`_updateWallOcclusion`) e vinheta (`_syncVisionOverlay`), mostra
  “Atravessou: <label>.” e chama `_startWorldTurn()` para consumir exatamente
  **1 turno** (o contador do Vigia continua de onde estava; o contador de
  passos `completedSteps` não muda). Se a revalidação falhar, mostra marcador e
  mensagem sem mover nem gastar turno. Cancelar (`Cancelar`, `Esc` ou clique
  fora do prompt) apenas fecha o prompt com “Travessia cancelada.” (0 turnos).
- **Interações**: `Esc` fecha o prompt de porta antes de painéis/ordens;
  `inventoryOpen`/`doorPromptOpen`/derrota bloqueiam novo prompt; abrir painel
  modal (`_openUiPanel`) e `SHUTDOWN`/reinício/`create` fecham o prompt e
  limpam `_activeDoorId`. O prompt usa `.ui-overlay`/`.ui-window`
  (`#door-overlay` dentro de `#hud`), botões `data-action="door-confirm"` e
  `"door-cancel"`, métodos `Hud.openDoorPrompt`/`closeDoorPrompt` (não alteram
  `uiState.activePanel`) e ícone CSS `.ui-icon[data-ui-icon='door']`.
- **Testes**: `tests/doors.test.js` (lados, células, adjacência, bidirecional,
  `enabled`/`allowReturn`, bloqueios), `tests/dungeonData.test.js` (mapa 30×30,
  salas, porta e conectividade interna de cada sala), `tests/dungeonMap.test.js`
  (validação de salas/portas), `tests/sceneModel.test.js` (pickable de porta,
  bloqueio com `doorId`, descrição), `tests/navigator.test.js` (A* não
  atravessa a porta), `tests/movement.test.js` (`teleport`) e
  `tests/hud.test.js` (prompt de porta).
- **Não fazer**: tornar a célula da porta transitável ou incluir a porta no A*;
  atravessar sem confirmação; gastar mais de 1 turno ou 0 turno ao confirmar
  (0 só ao cancelar/falhar); reiniciar o contador do Vigia; teleportar sem
  atualizar visão/oclusão/câmera; ignorar `allowReturn`/`enabled`; usar
  direção do salto completo em vez da direção até a porta; adicionar
  navegação automática pela porta.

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
- `this.input.keyboard.on('keydown-R', ...)` para reinício; `this.scene.restart()`
  recria a cena e dispara `SHUTDOWN` (listeners DOM do HUD e floaters precisam
  de limpeza explícita).
- `camera.worldView` é um `Phaser.Geom.Rectangle` somente leitura usado para
  converter mundo → tela nos floaters; `camera.shake(duration, intensity)` para
  o tremor de impacto.

## 6. Fluxo de trabalho para alterações

1. Leia os arquivos relevantes e identifique se a mudança é **dado**
   (`js/config`), **regra** (`js/systems`) ou **adaptação** (`scenes`/`entities`/`ui`).
2. Altere primeiro a regra/dado com teste em `tests/` (um arquivo por módulo:
   `*.test.js`, usando `node:test` e `node:assert/strict`).
3. Ajuste a camada visual mantendo o padrão de profundidade, origem e pick.
4. Rode `npm test` (ou o caminho do Node disponível com `node --test tests/*.test.js`).
5. Valide no navegador via servidor HTTP local: carregamento sem erros no
   console, clique em piso, clique em parede/objeto, troca de rota, `Esc`,
   zoom, recentralizar, redimensionamento, patrulha/visão/perseguição dos
   inimigos (incluindo os cinco novos tipos), clique no inimigo (aproximação +
   ataque único), cancelamento, dano/HP, morte do inimigo, derrota + reinício
   (`R`/botão), ampulheta (espera com o herói parado, durante um passo e na
   fase dos inimigos; rótulo “agendada”; cancelamento por nova ordem/`Esc`;
   inventário e derrota bloqueando; inimigos atacando por iniciativa quando
   hostis e ao alcance, uma única ação por turno, sem ataques duplicados) e
   inventário (abrir/fechar por `I`/botão/`Esc`/backdrop, 10 slots + 20
   espaços, pausa e retomada do mundo, limpeza da espera agendada) e
   continuidade visual (rota longa em corredor vazio e com patrulhas sem
   `idle`/quadro morto, um turno por célula, troca de destino e cancelamento no
   meio do avanço visual, perseguição/ataque, inventário e derrota/reinício
   durante passo parcial e pendente) e etapa 3 (comando de movimento/ataque
   guardado durante `enemies` e aplicado no início de `hero` sem salto/direção
   fantasma, `Esc`/botão direito cancelando pendência+rota na hora, pendência
   única entre espera e comando, inventário/derrota/reinício limpando o buffer,
   HUD/ampulheta refletindo a fase ao fim do quadro e hold de ataque dos
   inimigos preservado em paralelo aos passos deles) e portas (clique/toque com
   o herói adjacente abre o prompt e pausa o mundo; clique distante só orienta;
   confirmar atravessa, atualiza visão/oclusão/vinheta/câmera, aponta a direção
   até a porta e consome exatamente 1 turno mantendo o contador do Vigia;
   cancelar/`Esc`/backdrop fecha com 0 turnos; bidirecionalidade,
   `enabled`/`allowReturn` e A* sem atravessar a porta; console limpo).
6. Atualize `README.md`/`AGENTS.md` quando mudar comportamento, estrutura ou
   controles.

### Editar o mapa com segurança

- Altere `DUNGEON_ONE.layout`, `rooms`, `doors`, `objects`, `rails`, `torches`,
  `lanterns` ou `heroStart` em `js/config/dungeon1.js`. Cada linha deve ter
  exatamente `cols` caracteres e usar apenas símbolos de `MAP_LEGEND`.
- Objetos precisam ficar sobre piso, sem sobreposição, fora do selo de saída;
  cada footprint conta como célula bloqueada. Trilhos ficam sobre piso livre e
  não bloqueiam. Lanternas seguem a mesma regra de face das tochas.
- Salas (`rooms`, quando declaradas) precisam cobrir todos os pisos em
  retângulos sem sobreposição e sem paredes. Portas (`doors`) precisam de id
  único, célula de parede `#` sem portal/grade, `side` `'left'`/`'right'`,
  sprite coerente (`wall_porta_0`/`wall_porta_1`) e ambas as células de
  interação como piso transitável pertencente a uma sala; a porta não entra no
  A*.
- `tests/dungeonData.test.js` verifica conectividade de cada sala, contagem de
  células livres, salas/porta e pontos-chave do mapa atual. Se o mapa mudar de
  propósito, atualize as expectativas desse teste (ex.: `reachable.size`) com
  intenção.
- Tochas e lanternas novas precisam de uma parede `#` com piso na face
  correspondente (lanternas nunca em portal/grade).

### Editar/gerar arte

- Não edite PNGs manualmente: ajuste os geradores em `tools/art/` e rode
  `python tools/build_assets.py` (Python 3 + Pillow).
- Toda textura nova deve entrar em `js/config/assets.js` **e** ser usada por uma
  chave existente; `tests/animations.test.js` valida o manifesto.
- Movimento dos inimigos, IA, visão e combate em `js/systems/` com testes
  (herói: `combatConfig.js`/`stats.js`/`combat.js`/`vision.js`/`enemyAI.js`/
  `turns.js`/`heroCombat.js`; entidade visual genérica em `js/entities/Enemy.js`;
  dados por tipo em `enemyConfig.js`, cobertos por `tests/enemyConfig.test.js`,
  `tests/enemyAI.test.js` e `tests/turns.test.js`).
- **Herói** (`assets/characters/hero_*`): spritesheets do cavaleiro fornecidas
  pelo usuário e normalizadas por `python tools/import_hero.py --source
  <pasta>`: `hero_idle` 4 quadros, `hero_walk` 6, `hero_attack` 4,
  `hero_kneel` 6 (ajoelhar/erguer) e `hero_death` 6 (derivada invertendo
  `hero_kneel`); 4 linhas `SE, SW, NE, NW`, quadro 64×80, origem vertical
  `74/80`. O script reescala os estados que vêm menores, alinha os pés em
  `FOOT_BASELINE = 73` e limpa fragmentos soltos; não editar os PNGs à mão.
- **Esqueleto Comum** (`assets/characters/skeleton_{idle,walk,attack,death}.png`):
  derivados do pacote gratuito *Skeleton | FREE* (Pixiblop) por
  `python tools/import_skeleton.py --pack <pasta>` — 4 linhas `SE, SW, NE, NW`,
  quadro 80×80, 6 colunas (6/6/6/6), origem vertical `55.5/80` (pivô `[40,
  55.5]` do pacote). O pacote gratuito só traz `idle`; `walk` reutiliza os
  quadros de `idle`, `attack` desloca 0–3 px e `death` colapsa verticalmente
  (fallback mínimo documentado em `assets/characters/CREDITS.md`). O pacote
  bruto **não** entra no repositório e os PNGs não devem ser editados à mão.
  `tools/art/enemy.py` agora gera só `fx/hit_spark.png`, `fx/enemy_bar_bg.png` e
  `fx/enemy_bar_fill.png`. `tools/import_skeleton.py`, `enemyConfig.js`,
  `animations.js`, `assets.js` e `tests/animations.test.js` precisam concordar
  (o teste valida existência, dimensões, contagens de quadros e a inversão de
  `hero_kneel` em `hero_death`; créditos em `assets/characters/CREDITS.md`).
- Spritesheets derivadas dos cinco novos inimigos (`assets/characters/<tipo>_{idle,
  walk,attack,death}.png`, 4 linhas × 4–8 colunas de 128×128): geradas por
  `python tools/import_enemies.py --crypt <pasta> --forest <pasta>` a partir
  dos pacotes locais de *elie automata* (os pacotes brutos **não** entram no
  repositório; só as spritesheets derivadas). Créditos e licença ficam em
  `assets/characters/CREDITS.md` e no `README.md` — o crédito a *elie
  automata* é obrigatório e é proibida revenda/redistribuição avulsa dos
  assets dos pacotes. O script usa amostragem uniforme de 6/6/8/6 quadros em
  `idle/walk/attack/death`; qualquer mudança nas contagens exige regerar os
  PNGs e atualizar `ENEMY_TYPES`/testes.
- Depois de mudar arte `tools/art/`, rode `python tools/build_assets.py` e
  confira o número de PNGs gerados (33 arquivos: tiles, props originais e fx,
  sem o esqueleto); ele não sobrescreve as spritesheets do herói (de
  `import_hero.py`), nem as do Esqueleto Comum (`import_skeleton.py`), nem os
  derivados dos pacotes de monstros, do Gridwright ou da taverna.
- **Objetos Gridwright**: os 22 arquivos derivados da amostra Gridwright
  (trilhos, lanterna, baú, carrinho, estalagmite, cristais e cogumelos em
  `assets/objects/`; água em `assets/tiles/cavewater.png`, usada como decalque
  `decal_cave_water`) são gerados por `python tools/import_gridwright.py --pack
  <pasta>` e entram em `js/config/assets.js`/`animations.js`; créditos e licença
  em `assets/objects/CREDITS.md`. Não versionar o pacote bruto e não alterar as
  âncoras sem conferir o `isometric.json` 2x do pacote e `tests/props.test.js`.
- **Móveis da taverna**: os 4 arquivos `table.png`, `bench.png`, `keg_rack.png`
  e `barrel.png` em `assets/objects/` são derivados do pacote Village Tavern
  (PtDesigns, CC0) por `python tools/import_tavern.py --pack <pasta>`; entram em
  `js/config/assets.js` e `js/config/props.js`. Não versionar o pacote bruto;
  créditos em `assets/objects/CREDITS.md`. Mudas de tamanho/origem exigem
  atualizar `props.js`, `sceneConfig.js` (`PROP_SHADOWS`) e `tests/props.test.js`.
- **Assets de itens**: os 60 ícones de 32×32 (50 armaduras + 10 armas) ficam em
  `assets/items/` e são carregados pelo `<img>` da UI (DOM), não pelo manifesto
  Phaser; o teste `tests/items.test.js` valida que cada `ITEMS[].icon` existe e
  mede 32×32.
- Fontes e licenças ficam em `assets/fonts/`; Phaser em `vendor/phaser/` — não
  alterar os arquivos vendorizados. Ícones de `assets/items/` são dos pacotes
  *Idylwild's Armory* (armaduras) e *Weapons* (armas).

## 7. Preparação para etapas futuras (não implementar sem autorização)

Requisitos já conhecidos que devem orientar a extensão da arquitetura e que
**não** fazem parte das Etapas 1–3 (exigem nova autorização):

- **Itens do inventário/equipamentos**: catálogo, equipar/desequipar e bônus já
  existem (`items.js`/`inventory.js`/`withStatBonuses`), incluindo suporte a
  `acc`/`crit` e, no modelo de bônus, a `maxHp`/`int`/`mdef`; ainda não há
  loot/drops, uso de itens, durabilidade nem efeitos de INT/MDEF em combate.
  `assets/items/` contém os 60 ícones dos pacotes *Idylwild's Armory* e
  *Weapons*; novos itens devem entrar em `items.js` e ter ícone em
  `assets/items/` validado por `tests/items.test.js`.
- **Progressão**: XP acumulada, níveis 1–99, evolução automática, atributos
  INT/MDEF e o escalonamento parcial do Esqueleto Comum já existem
  (`progressionConfig.js`/`progression.js`/`enemyScaling.js`); escolha de
  bônus, distribuição de pontos, classes, magias, mana, dano/ataques mágicos,
  resistências, escalonamento de outros tipos/fórmulas globais e save continuam
  fora do escopo e exigem autorização explícita. Novos inimigos devem definir
  `xpReward` inteiro positivo (e, se escalarem, `baseLevel`, `maxScalingLevel`
  e `growth`, sempre com teto) em `enemyConfig.js`; `gpReward` fica reservado
  ao sistema monetário futuro.
- **Saída/objetivos/narrativa/vitória**: o símbolo `S` já marca a saída no mapa
  e é transitável hoje; a regra de liberação após derrotar os inimigos, a
  introdução narrativa e a tela de vitória entram nas etapas correspondentes.
  A derrota do herói já tem tratamento mínimo (estado “Derrotado”, bloqueio de
  ordens, overlay e reinício por `R`/botão), sem narrativa.
- **Novos inimigos/habilidades**: `ENEMY_TYPES`, `Enemy` e `EnemyAI` são
  pontos de extensão; adicionar um monstro dos pacotes exige incluir o tipo em
  `tools/import_enemies.py` (e rodar o script), `enemyConfig.js` (incluindo
  `xpReward` e, se for escalar, `baseLevel`/`maxScalingLevel`/`growth` com
  teto), `dungeon1.js` e nos testes. Os demais monstros dos pacotes (corpse-walker,
  skeleton-sentinel, cavern-spider, ursos/javalis/treants da floresta) não foram
  importados; treants não têm animação de andar. Mantenha regras puras e dados
  em `js/config/`.
- **Cenas extras**: `BootScene` e `DungeonScene` são registradas em
  `js/main.js`; novas cenas devem seguir o mesmo padrão de limpeza no
  `SHUTDOWN` e carregar dados de `js/config/`.
- **Etapas seguintes da análise Revengate**: as Etapas 1–3 (ampulheta/espera,
  interpolação contínua, ritmo/transições/buffer de comandos) já foram
  implementadas; qualquer etapa posterior (ex.: transições de cena ou fila de
  comandos além da pendência única) exige autorização explícita — não adicionar
  atalhos, transições de cena ou fila de comandos sem esse pedido.

## 8. Definição de pronto (checklist)

- [ ] `npm test` (ou `node --test`) 100% verde, com novos testes para novas regras.
- [ ] Nenhuma regra de negócio dentro de cenas/entidades; sem Phaser em
      `systems` puros.
- [ ] Nenhum erro/aviso no console do navegador; carregamento e resize OK.
- [ ] Colisão, A*, troca/cancelamento de rota e HUD continuam funcionando.
- [ ] Patrulha/visão/IA dos inimigos, ataque único por clique, dano/HP, morte
      do inimigo e derrota/reinício (`R`/botão, com animação de queda do herói)
      validados no navegador.
- [ ] Ampulheta validada no navegador: consome a espera com o herói parado,
      agenda (no máximo uma) durante passo/fase dos inimigos, mantém o herói
      parado, os inimigos executam uma ação normal de IA (atacam por iniciativa
      se hostis e ao alcance, ou movem/aguardam), limpa ao ordenar/cancelar/abrir
      inventário e fica desabilitada com inventário aberto ou derrota.
- [ ] Ataque por iniciativa validado no navegador: inimigo hostil em `CHASE`
      dentro de `attackRangeCells` com LOS ataca em turno de passo, de ataque do
      herói e de espera; no máximo uma ação por inimigo por turno; sem ataque
      duplicado em transições de fase; alvo de ataque do herói revida pelo turno
      normal sem retaliação separada; `dead` e herói derrotado não atacam.
- [ ] Inventário abre/fecha (`I`/botão/`Esc`/backdrop), exibe 10 slots de
      equipamento + 20 espaços de mochila, pausa/retoma o mundo, limpa espera
      agendada, equipa/troca/desequipa por clique e atualiza ATK/DEF/ACC/EVA/CRIT no HUD
      sem erros.
- [ ] Interpolação contínua validada no navegador: rota longa em corredor
      vazio e com patrulhas sem `idle` forçado nem quadro morto, `walk`
      contínuo na fase dos inimigos, exatamente um turno inimigo por célula,
      nenhuma conclusão durante `enemies`, troca de destino e cancelamento no
      meio do avanço visual, clique bloqueado preservando a rota, perseguição/
      ataque, inventário e derrota/reinício durante passo parcial e pendente.
- [ ] Campo de visão acompanha o herói e o zoom, deixa o HUD/cliques
      funcionando acima/através da vinheta e não gera erros no redimensionamento.
- [ ] Cenário Gridwright validado no navegador: trilhos visíveis sem bloquear
      cliques/movimento, lanternas animadas em paredes e participando da
      oclusão, água como decalque animado (`decal_cave_water_flow`) bloqueando
      movimento/clique com rótulo “Água da caverna”, demais props com
      rótulo/hover e bloqueio de rota corretos.
- [ ] Mobiliário da taverna validado no navegador: mesa e barril substituídos
      sem desalinhamento, suporte de barris com rótulo/hover e bloqueio de rota
      corretos; banco permanece no catálogo/manifesto, sem instância no mapa.
- [ ] Seleção por clique validada no navegador em zoom normal/ampliado/reduzido
      e com a câmera deslocada: piso visível ao lado de paredes/barril/mesa
      seleciona o piso correto; clicar na silhueta de parede/objeto aponta para
      ele; parede translúcida sobre o herói deixa clicar no piso visível atrás;
      inimigo visível vence piso/parede; alvo oculto pela neblina mostra
      “Escuridão” e não cria rota; marcador e mensagem do HUD coincidem com a
      célula identificada e o console fica limpo.
- [ ] Etapa 3 validada no navegador: comando de movimento/ataque durante
      `enemies` guardado como próxima intenção e aplicado no início de `hero`
      sem salto nem direção fantasma, `Esc`/botão direito cancelando pendência e
      rota na hora, pendência única entre espera e comando (uma substitui a
      outra), inventário/derrota/reinício limpando o buffer, cliques bloqueados
      preservando rota/pendência, HUD/ampulheta refletindo a fase vigente ao fim
      do quadro e hold de ataque dos inimigos mantido (máximo, em paralelo aos
      passos deles).
- [ ] Progressão validada no navegador: HUD mostra nível, XP/nível máximo,
      barra de XP, PV e ATK/DEF/ACC/EVA/CRIT/INT/MDEF; derrota confirmada de
      inimigo concede `xpReward` uma única vez (vivo/derrotado não repete);
      vários níveis de uma vez geram um único aviso e preservam XP excedente;
      subir de nível mantém equipamentos, reaplica bônus sem duplicar e soma ao
      HP atual apenas o aumento do PV máximo; nível 99 não cria nível 100;
      inventário continua abrindo/fechando e recalculando atributos.
- [ ] Escalonamento do Esqueleto Comum validado: `tests/enemyScaling.test.js`
      cobre níveis 1/5/8/10/20/99, nível-base, teto, crescimento fracionado,
      CRIT/INT/MDEF sem crescimento, preservação da configuração e limites
      ACE/EVA/CRIT; inimigo vivo não muda ao subir de nível; `xpReward` 4 fixo
      pago uma única vez; sprites `skeleton_*` 480×320 (6 quadros 80×80), origem
      `55.5/80`, pés alinhados à grade, direções corretas, profundidade, pick,
      sombra, barra de vida, idle/walk/attack/death visíveis no navegador.
- [ ] Vigia do Abismo validado: `tests/abyssalWatcher.test.js` e
      `tests/abyssalWatcherAI.test.js` verdes; no navegador (`?debug`), `F1`/
      `F2` simulam os limiares 99/124/139/149/154 sem duplicar avisos, `F3`
      surge o Vigia em célula válida fora da visão (retry se falhar), ele
      persegue sem atravessar paredes e ataca ao alcance, a derrota o remove
      sem XP/GP, `F4` e `transitionToFloor` removem e resetam contador/avisos,
      e o console fica limpo. Sprites `abyssal_watcher_*` 256×256 com 4 direções
      e pés alinhados.
- [ ] Portas interativas validadas no navegador: sprite da porta na parede
      (`wall_porta_0`/`wall_porta_1`), hover/rótulo com o nome da porta, clique
      distante só orienta (sem prompt/turno/rota), clique adjacente abre o
      prompt e pausa o mundo (contador do Vigia parado), cancelar/`Esc`/backdrop
      fecha com 0 turnos, confirmar teleporta para a célula oposta com direção
      até a porta, atualiza visão/neblina/oclusão/vinheta/câmera, consome
      exatamente 1 turno (contador do Vigia contínuo, `completedSteps`
      inalterado), travessia bidirecional funciona, `enabled`/`allowReturn`
      bloqueiam corretamente e o A*/movimento comum não atravessa a porta;
      console limpo.
- [ ] Assets referenciados existem em `assets/` e estão no manifesto (ícones
      DOM de `assets/items/` validados por `tests/items.test.js`).
- [ ] Comentários/JSDoc em português e documentação atualizada.
- [ ] Nada de etapas futuras implementado sem autorização explícita.
