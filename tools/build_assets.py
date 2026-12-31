"""Gera os recursos em pixel art do projeto (uso de desenvolvimento).

Uso, a partir da raiz do repositório:
    python tools/build_assets.py

Os arquivos são gravados em ``assets/``. O jogo não depende deste script em
tempo de execução: os PNGs gerados já ficam versionados no repositório.

As spritesheets do herói e do esqueleto **não** são geradas aqui: elas são
normalizadas/adaptadas a partir das folhas fornecidas à parte por
``tools/import_hero.py`` e ``tools/import_skeleton.py``.
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools.art.enemy import generate_enemy_assets  # noqa: E402
from tools.art.props import generate_prop_assets  # noqa: E402
from tools.art.tiles import generate_tile_assets  # noqa: E402


def main() -> int:
    assets_dir = ROOT / "assets"
    generated: list[str] = []
    generated += generate_tile_assets(assets_dir)
    generated += generate_prop_assets(assets_dir)
    generated += generate_enemy_assets(assets_dir)
    for path in generated:
        print(f"gerado: {path}")
    print(f"total: {len(generated)} arquivos")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
