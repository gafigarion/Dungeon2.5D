"""Importa sprites derivados dos pacotes gratuitos de monstros para o jogo.

Os pacotes originais (de "elie automata") **não** são versionados no
repositório: este script lê os quadros PNG 256x256 de cada pacote, seleciona as
animações usadas pelo jogo (idle, walk, attack, death), converte para as quatro
direções isométricas (SE, SW, NE, NW), reduz pela metade e grava spritesheets
em ``assets/characters/``.

Uso, a partir da raiz do repositório:

    python tools/import_enemies.py \\
        --crypt "CAMINHO/free-crypt-cavern-monster-pack" \\
        --forest "CAMINHO/free-forest-monster-pack"

Os arquivos gerados são versionados no repositório; o jogo não depende deste
script em tempo de execução. Consulte a licença dos pacotes em
``assets/characters/CREDITS.md``.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT_DIR = ROOT / "assets" / "characters"

# O quadro de saída é exatamente metade do quadro original (256 -> 128), então
# a arte não é recortada e efeitos grandes de ataque continuam dentro do quadro.
FRAME_SIZE = 128
SOURCE_FRAME_SIZE = 256
SCALE = 0.5

# Ordem das linhas nas spritesheets do jogo (DIRECTION_ORDER em directions.js).
GAME_DIRECTIONS = (
    ("se", "south-east"),
    ("sw", "south-west"),
    ("ne", "north-east"),
    ("nw", "north-west"),
)

# Estados usados pela entidade Enemy e quantidade fixa de quadros por direção.
# O script escolhe quadros distribuídos uniformemente ao longo da animação
# original (que tem contagens diferentes por direção).
STATES = (
    ("idle", 6, True),
    ("walk", 6, True),
    ("attack", 8, False),
    ("death", 6, False),
)

# id do tipo no jogo -> (pacote, pasta do monstro no pacote)
TARGETS = (
    ("goblin_scout", "crypt", "goblin-scout"),
    ("skeleton_guard", "crypt", "skeleton-guard"),
    ("wandering_zombie", "crypt", "wandering-zombie"),
    ("corrupted_forest_wolf", "forest", "corrupted-forest-wolf"),
    ("stonehide_ogre", "crypt", "stonehide-ogre"),
)


def sample_indices(frame_count: int, wanted: int, looping: bool) -> list[int]:
    """Escolhe ``wanted`` índices distribuídos uniformemente na animação.

    Animações em laço (idle/walk) não repetem o quadro final, que equivale ao
    primeiro; animações únicas (attack/death) incluem o primeiro e o último
    quadro para preservar o golpe/colapso completo.
    """
    if frame_count <= 0:
        raise ValueError("animação sem quadros")
    if wanted <= 1:
        return [0]
    if frame_count < wanted:
        # Repete quadros de forma uniforme para manter o número fixo de colunas.
        return [round(i * (frame_count - 1) / (wanted - 1)) for i in range(wanted)]
    if looping:
        return [round(i * frame_count / wanted) % frame_count for i in range(wanted)]
    return [round(i * (frame_count - 1) / (wanted - 1)) for i in range(wanted)]


def load_frame(path: Path) -> Image.Image:
    """Carrega um quadro RGBA e reduz para o tamanho de saída."""
    if not path.is_file():
        raise FileNotFoundError(f"quadro ausente no pacote: {path}")
    with Image.open(path) as source:
        frame = source.convert("RGBA")
    if frame.size != (SOURCE_FRAME_SIZE, SOURCE_FRAME_SIZE):
        raise ValueError(f"quadro fora do padrão 256x256: {path} ({frame.size})")
    return frame.resize((FRAME_SIZE, FRAME_SIZE), Image.Resampling.LANCZOS)


def build_sheet(pack_dir: Path, monster_dir: str, data: dict, state: str, wanted: int, looping: bool) -> Image.Image:
    """Monta uma spritesheet de 4 linhas (SE, SW, NE, NW) x ``wanted`` colunas."""
    monster = data["monsters"][monster_dir]
    animation = monster["animations"][state]
    sheet = Image.new(
        "RGBA",
        (FRAME_SIZE * wanted, FRAME_SIZE * len(GAME_DIRECTIONS)),
        (0, 0, 0, 0),
    )
    for row, (_game_dir, pack_dir_name) in enumerate(GAME_DIRECTIONS):
        frame_count = animation["frames_per_direction"][pack_dir_name]
        frames_dir = pack_dir / monster_dir / "animations" / state / pack_dir_name
        indices = sample_indices(frame_count, wanted, looping)
        for column, index in enumerate(indices):
            frame = load_frame(frames_dir / f"frame_{index:03d}.png")
            sheet.paste(frame, (column * FRAME_SIZE, row * FRAME_SIZE))
    return sheet


def build_metadata(pack_dir: Path, monster_dir: str, data: dict) -> dict:
    """Calcula a origem vertical (âncora nos pés) e dimensões do corpo do tipo."""
    monster = data["monsters"][monster_dir]
    lowest = monster["lowest_pixel_y_by_direction"]["south-east"]
    return {
        "originY": round((lowest * SCALE) / FRAME_SIZE, 4),
        "bodyHeightPx": round(monster["body_height_px"] * SCALE),
        "bodyWidthPx": round(monster["body_width_px"] * SCALE),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--crypt", required=True, type=Path, help="pasta free-crypt-cavern-monster-pack")
    parser.add_argument("--forest", required=True, type=Path, help="pasta free-forest-monster-pack")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUTPUT_DIR, help="pasta de saída")
    args = parser.parse_args()

    packs = {"crypt": args.crypt, "forest": args.forest}
    data_by_pack = {}
    for key, pack_dir in packs.items():
        data_file = pack_dir / "pack-data.json"
        if not data_file.is_file():
            parser.error(f"pack-data.json não encontrado em {pack_dir}")
        data_by_pack[key] = json.loads(data_file.read_text(encoding="utf-8"))

    args.out.mkdir(parents=True, exist_ok=True)
    generated: list[str] = []
    for type_id, pack_key, monster_dir in TARGETS:
        pack_dir = packs[pack_key]
        data = data_by_pack[pack_key]
        for state, wanted, looping in STATES:
            sheet = build_sheet(pack_dir, monster_dir, data, state, wanted, looping)
            output = args.out / f"{type_id}_{state}.png"
            sheet.save(output, optimize=True)
            generated.append(str(output.relative_to(ROOT) if output.is_relative_to(ROOT) else output))
        meta = build_metadata(pack_dir, monster_dir, data)
        print(
            f"{type_id}: originY={meta['originY']} "
            f"body={meta['bodyWidthPx']}x{meta['bodyHeightPx']}px "
            f"quadros={{{', '.join(f'{state}:{wanted}' for state, wanted, _ in STATES)}}}"
        )

    print(f"{len(generated)} spritesheets geradas em {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
