"""Importa os props selecionados do pacote *Village Tavern* (PtDesigns, CC0).

O pacote original **não** é versionado no repositório: este script lê os PNGs
de ``sprites/`` do pacote *medieval_village_village_tavern_sprites_v1.0* e grava
em ``assets/objects/`` as versões reduzidas dos quatro props usados pelo jogo:

- ``01_oak_tavern_table.png``  -> ``table.png`` (mesa do Salão Principal);
- ``02_wooden_bench.png``      -> ``bench.png`` (banco);
- ``04_keg_rack.png``          -> ``keg_rack.png`` (suporte de barris);
- ``21_storage_barrel.png``    -> ``barrel.png`` (barril de armazenamento).

Cada sprite é recortado pelo retângulo opaco (remove a margem transparente de
8 px do pacote), reduzido com Lanczos e tem os pixels de alfa quase nulo
limpos para manter as bordas nítidas na renderização pixel art.

Uso, a partir da raiz do repositório:

    python tools/import_tavern.py \\
        --pack "CAMINHO/medieval_village_village_tavern_sprites_v1.0"

Os arquivos gerados são versionados no repositório; o jogo não depende deste
script em tempo de execução. Licença CC0 1.0 (domínio público); créditos em
``assets/objects/CREDITS.md``.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT_DIR = ROOT / "assets" / "objects"

# (arquivo de origem em sprites/, nome de saída em assets/objects/, tamanho)
TAVERN_ASSETS = (
    ("01_oak_tavern_table.png", "table.png", (112, 95)),
    ("02_wooden_bench.png", "bench.png", (96, 78)),
    ("04_keg_rack.png", "keg_rack.png", (52, 59)),
    ("21_storage_barrel.png", "barrel.png", (42, 56)),
)

# Limiares do alfa para a limpeza de borda na redução.
ALPHA_CUTOFF = 24
ALPHA_SOLID_FROM = 112


def resample_sprite(source: Image.Image, size: tuple[int, int]) -> Image.Image:
    """Recorta o sprite pelo conteúdo opaco, reduz para ``size`` e limpa o alfa.

    A limpeza zera o alfa abaixo de ``ALPHA_CUTOFF`` e torna opaco o que estiver
    acima de ``ALPHA_SOLID_FROM``, suavizando os pixels semitransparentes
    restantes. Isso evita halos esbranquiçados na renderização com
    ``pixelArt``/nearest-neighbor.
    """
    cropped = source.crop(source.getbbox())
    resized = cropped.resize(size, Image.Resampling.LANCZOS).convert("RGBA")
    pixels = resized.load()
    width, height = resized.size
    for y in range(height):
        for x in range(width):
            red, green, blue, alpha = pixels[x, y]
            if alpha < ALPHA_CUTOFF:
                pixels[x, y] = (0, 0, 0, 0)
            elif alpha < ALPHA_SOLID_FROM:
                pixels[x, y] = (red, green, blue, min(255, alpha * 2))
    return resized


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--pack",
        required=True,
        type=Path,
        help="pasta raiz do pacote Village Tavern (aquela que contém sprites/ e LICENSE.txt)",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="pasta de saída dos assets derivados",
    )
    args = parser.parse_args()

    sprites_dir = args.pack / "sprites"
    if not sprites_dir.is_dir():
        parser.error(f"pasta sprites/ não encontrada em: {args.pack}")

    args.out.mkdir(parents=True, exist_ok=True)
    generated: list[str] = []

    for source_name, output_name, size in TAVERN_ASSETS:
        source_path = sprites_dir / source_name
        if not source_path.is_file():
            raise FileNotFoundError(f"recurso ausente no pacote Village Tavern: {source_path}")
        with Image.open(source_path) as source:
            image = resample_sprite(source.convert("RGBA"), size)
        image.save(args.out / output_name, optimize=True)
        generated.append(output_name)

    print(f"{len(generated)} arquivos gerados em {args.out}")
    for name in generated:
        print(f"  {name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
