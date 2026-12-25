"""Importa assets derivados da amostra gratuita Gridwright para o jogo.

O pacote original **não** é versionado no repositório: este script lê apenas os
PNGs de ``PNG/2x`` da amostra *Gridwright Isometric Dungeon & Caves - Free
Sample v1.0* e grava em ``assets/objects/`` os recursos usados pelo cenário
(trilhos, lanterna animada, baú, água animada, carrinho de mina e elementos de
natureza). As animações de 4 quadros são combinadas em tiras horizontais
(spritesheets); os demais recursos são copiados como imagens estáticas.

Uso, a partir da raiz do repositório:

    python tools/import_gridwright.py \\
        --pack "CAMINHO/Gridwright Isometric Dungeon & Caves - Free Sample"

Os arquivos gerados são versionados no repositório; o jogo não depende deste
script em tempo de execução. Consulte a licença em
``assets/objects/CREDITS.md``.

Licença do pacote: uso em projetos pessoais e comerciais permitido (inclusive
distribuir dentro do jogo final); revenda/redistribuição avulsa como assets é
proibida. Crédito apreciado: "Art by Gridwright".
"""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT_DIR = ROOT / "assets" / "objects"

# Recursos estáticos copiados diretamente do pacote 2x -> saída no projeto.
# (caminho relativo em PNG/2x, nome do arquivo de saída, dimensões esperadas)
STATIC_ASSETS = (
    ("mine/minecart_gold_nwse.png", "minecart_gold.png", (64, 64)),
    ("nature/crystals_violet_large.png", "crystals_violet.png", (64, 64)),
    ("nature/mushrooms_glowing.png", "mushrooms_glowing.png", (64, 64)),
    ("nature/stalagmite_large.png", "stalagmite_large.png", (64, 96)),
    ("dungeon/chest_wood_sw_f1.png", "chest_wood.png", (64, 64)),
)

# Animações de 4 quadros combinadas em tira horizontal (frames lado a lado).
# (prefixo dos arquivos de origem, quantidade de quadros, saída, dimensões)
ANIMATED_SHEETS = (
    ("liquids/cavewater_block_f", 4, "cavewater.png", (64, 64)),
    ("decor/lantern_ne_lit_f", 4, "lantern.png", (64, 128)),
)

RAIL_COUNT = 15


def load_rgba(path: Path, expected_size: tuple[int, int]) -> Image.Image:
    """Carrega um PNG RGBA e valida as dimensões esperadas do pacote 2x."""
    if not path.is_file():
        raise FileNotFoundError(f"recurso ausente no pacote Gridwright: {path}")
    with Image.open(path) as source:
        image = source.convert("RGBA")
    if image.size != expected_size:
        raise ValueError(
            f"dimensão inesperada em {path}: {image.size} (esperado {expected_size})"
        )
    return image


def build_sheet(pack_png_dir: Path, prefix: str, frame_count: int, frame_size: tuple[int, int]) -> Image.Image:
    """Combina os quadros ``<prefixo>1..N`` em uma tira horizontal RGBA."""
    frame_width, frame_height = frame_size
    sheet = Image.new("RGBA", (frame_width * frame_count, frame_height), (0, 0, 0, 0))
    for index in range(1, frame_count + 1):
        frame_path = pack_png_dir / f"{prefix}{index}.png"
        frame = load_rgba(frame_path, frame_size)
        sheet.paste(frame, ((index - 1) * frame_width, 0))
    return sheet


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--pack",
        required=True,
        type=Path,
        help="pasta raiz da amostra Gridwright (aquela que contém PNG/ e isometric.json)",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="pasta de saída dos assets derivados",
    )
    args = parser.parse_args()

    pack_png_dir = args.pack / "PNG" / "2x"
    if not pack_png_dir.is_dir():
        parser.error(f"pasta PNG/2x não encontrada em: {args.pack}")

    args.out.mkdir(parents=True, exist_ok=True)
    generated: list[str] = []

    # Trilhos: 15 peças (1x..15x) com bitmask de conexões NE/SE/SW/NW.
    for number in range(1, RAIL_COUNT + 1):
        name = f"rail_{number:02d}.png"
        size = (64, 32) if number in (2, 4, 6) else (64, 64)
        image = load_rgba(pack_png_dir / "rails" / name, size)
        image.save(args.out / name, optimize=True)
        generated.append(name)

    for source, output_name, size in STATIC_ASSETS:
        image = load_rgba(pack_png_dir / source, size)
        image.save(args.out / output_name, optimize=True)
        generated.append(output_name)

    for prefix, frame_count, output_name, frame_size in ANIMATED_SHEETS:
        sheet = build_sheet(pack_png_dir, prefix, frame_count, frame_size)
        sheet.save(args.out / output_name, optimize=True)
        generated.append(output_name)

    print(f"{len(generated)} arquivos gerados em {args.out}")
    for name in generated:
        print(f"  {name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
