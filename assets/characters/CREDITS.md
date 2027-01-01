# Créditos dos sprites de personagens e inimigos

Os spritesheets `hero_*` (cavaleiro) foram fornecidos pelo usuário e
normalizados por `tools/import_hero.py` (que também deriva `hero_death` a partir
de `hero_kneel`).

Os spritesheets `skeleton_*` do **Esqueleto Comum** foram derivados do pacote
gratuito *Skeleton | FREE* (**Pixiblop**) por `tools/import_skeleton.py`:

- quadros 80×80, 6 colunas e 4 direções (linhas reordenadas de `SW, SE, NE,
  NW` no pacote para `SE, SW, NE, NW` no jogo), pivô original `[40, 55.5]`
  (origem vertical `55.5/80`);
- o pacote gratuito contém apenas a animação `idle`; `walk` reutiliza os
  quadros de `idle` (sem arte de caminhada no pacote), `attack` aplica um
  pequeno deslocamento na direção do golpe e `death` colapsa os quadros de
  `idle` verticalmente até o chão. Quando houver a versão completa, basta
  regenerar as folhas e atualizar as contagens se necessário;
- o pacote original **não** é distribuído neste repositório.

Licença do pacote *Skeleton | FREE* (Pixiblop): uso e modificação em projetos
pessoais ou comerciais permitidos, inclusive venda de projetos finalizados;
proibido revender ou reempacotar os assets (incluindo versões modificadas).

Os spritesheets abaixo foram derivados pela metade (128×128) e recortados em
quatro direções e quatro estados (`idle`, `walk`, `attack`, `death`) a partir
dos pacotes gratuitos de **elie automata**:

| Tipo no jogo | Spritesheets | Pacote de origem |
| --- | --- | --- |
| `goblin_scout` (Goblin Batedor) | `goblin_scout_{idle,walk,attack,death}.png` | *Free Crypt & Cavern Monster Pack* — `goblin-scout` |
| `skeleton_guard` (Guarda Esqueleto) | `skeleton_guard_{idle,walk,attack,death}.png` | *Free Crypt & Cavern Monster Pack* — `skeleton-guard` |
| `wandering_zombie` (Zumbi Errante) | `wandering_zombie_{idle,walk,attack,death}.png` | *Free Crypt & Cavern Monster Pack* — `wandering-zombie` |
| `corrupted_forest_wolf` (Lobo Corrompido) | `corrupted_forest_wolf_{idle,walk,attack,death}.png` | *Free Forest Monster Pack* — `corrupted-forest-wolf` |
| `stonehide_ogre` (Ogro Pele-de-Pedra) | `stonehide_ogre_{idle,walk,attack,death}.png` | *Free Crypt & Cavern Monster Pack* — `stonehide-ogre` |

Os arquivos foram gerados por `tools/import_enemies.py` (Python 3 + Pillow).
Os pacotes originais **não** são distribuídos neste repositório.

Os spritesheets `abyssal_watcher_{idle,walk,attack,death}.png` do **Vigia do
Abismo** foram derivados dos PNGs fornecidos pelo usuário (`idle_4x6`,
`stealth_walk_4x6`, `death_4x6` e `attacks_4x8`, com 4 direções na ordem
`SE, SW, NE, NW`) por `tools/import_abyssal_watcher.py` (Python 3 + Pillow):

- quadros originais 416×416 (seis direções/estados de 6 quadros) e ataques de 8
  quadros; recortados, centralizados e reduzidos para 256×256;
- 4 linhas (`SE, SW, NE, NW`) e 6/6/8/6 quadros em `idle/walk/attack/death`;
- origem vertical `1.0` (pés alinhados à base do quadro), metadados em
  `assets/characters/abyssal_watcher_meta.json`;
- os arquivos originais fornecidos pelo usuário não são alterados nem
  redistribuídos como pacote; apenas as spritesheets derivadas ficam em
  `assets/characters/`.

## Licença dos pacotes

> Free Crypt & Cavern Monster Pack / Free Forest Monster Pack — elie automata
>
> Commercial and personal use in free and paid video games is permitted.
> Modifications for use in games are allowed. Credit elie automata.
> Distribution within finished projects allowed.
> No standalone resale or redistribution of original or modified assets.
>
> AI disclosure: the artwork was created with generative AI and then manually edited.

Resumo: o uso comercial e pessoal em jogos é permitido, assim como
modificações para uso em jogos; o crédito a **elie automata** é obrigatório
(mantido aqui e no `README.md`). A revenda ou redistribuição avulsa dos assets
originais ou modificados não é permitida — por isso apenas as spritesheets
derivadas usadas pelo jogo ficam em `assets/characters/`.
