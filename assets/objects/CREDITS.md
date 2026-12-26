# Créditos dos objetos de cenário

Os arquivos `crate.png`, `pillar.png`, `pillar_broken.png` e `torch_sconce.png`
são originais, desenhados por código em `tools/art/`.

Os arquivos `barrel.png`, `bench.png`, `keg_rack.png` e `table.png` foram
derivados dos PNGs de `sprites/` do pacote **Village Tavern**
(`medieval_village_village_tavern_sprites_v1.0`, de **PtDesigns**, liberado em
**CC0 1.0 Universal**):

| Arquivo no projeto | Origem no pacote Village Tavern |
| --- | --- |
| `barrel.png` | `sprites/21_storage_barrel.png` |
| `bench.png` | `sprites/02_wooden_bench.png` |
| `keg_rack.png` | `sprites/04_keg_rack.png` |
| `table.png` | `sprites/01_oak_tavern_table.png` |

Os arquivos foram gerados por `tools/import_tavern.py` (Python 3 + Pillow):
recorte pela área opaca, redução Lanczos e limpeza do alfa das bordas. O pacote
original **não** é distribuído neste repositório; apenas os arquivos usados pelo
jogo ficam em `assets/objects/`.

## Licença do pacote Village Tavern

> **CC0 1.0 Universal (Public Domain Dedication)**
>
> The person who associated a work with this deed has dedicated the work to the
> public domain by waiving all of his or her rights to the work worldwide under
> copyright law, including all related and neighboring rights, to the extent
> allowed by law.
>
> You can copy, modify, distribute and perform the work, even for commercial
> purposes, all without asking permission.

Resumo: uso pessoal ou comercial, modificação e redistribuição são permitidos,
sem atribuição obrigatória. O crédito ("Designed by PtDesigns, Packaged with AI
tools") é apreciado e está mantido aqui e no `README.md`. O texto integral da
licença está em `LICENSE.txt` do pacote original, que não é versionado.

Os arquivos abaixo foram derivados dos PNGs `2x` da amostra gratuita
**Gridwright Isometric Dungeon & Caves - Free Sample v1.0** (`"Art by
Gridwright"`):

| Arquivos no projeto | Origem no pacote Gridwright |
| --- | --- |
| `rail_01.png` … `rail_15.png` | `PNG/2x/rails/rail_01.png` … `rail_15.png` |
| `chest_wood.png` | `PNG/2x/dungeon/chest_wood_sw_f1.png` (primeiro quadro fechado) |
| `cavewater.png` | `PNG/2x/liquids/cavewater_block_f1.png` … `f4.png` (tira de 4 quadros 64×64) |
| `lantern.png` | `PNG/2x/decor/lantern_ne_lit_f1.png` … `f4.png` (tira de 4 quadros 64×128) |
| `minecart_gold.png` | `PNG/2x/mine/minecart_gold_nwse.png` |
| `crystals_violet.png` | `PNG/2x/nature/crystals_violet_large.png` |
| `mushrooms_glowing.png` | `PNG/2x/nature/mushrooms_glowing.png` |
| `stalagmite_large.png` | `PNG/2x/nature/stalagmite_large.png` |

Os arquivos foram gerados por `tools/import_gridwright.py` (Python 3 + Pillow).
O pacote original **não** é distribuído neste repositório; apenas os arquivos
usados pelo jogo ficam em `assets/objects/`.

## Licença da amostra Gridwright

> Gridwright Isometric Dungeon & Caves - Free Sample - Licence
>
> You may:
> - use these assets in any number of personal and commercial projects (games, apps, videos, prototypes);
> - modify them to fit your project;
> - ship them inside your finished game or app. That is normal use, not redistribution.
>
> You may not:
> - resell, redistribute or repackage the assets, modified or not, as assets
>   (asset packs, templates, UI kits, tilesets, stock art, engine marketplace content);
> - claim them as your own work;
> - use them to train AI / machine-learning models, or in NFTs and similar tokens.
>
> Credit is appreciated, not required: "Art by Gridwright".
>
> The assets are provided "as is", without warranty of any kind.

Resumo: o uso em projetos pessoais e comerciais, a modificação e a inclusão no
jogo final são permitidos; revender ou redistribuir o pacote (ou versões
modificadas) como assets é proibido. O crédito **"Art by Gridwright"** é
apreciado, não obrigatório, e está mantido aqui e no `README.md`.
