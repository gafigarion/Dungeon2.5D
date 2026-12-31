"""Importa o Esqueleto Comum (pacote FREE_Skeleton-Isometric) para o jogo.

O pacote gratuito de Pixiblop \u00e9 versionado apenas como recurso de origem:
este script l\u00ea ``Sheets/idle.png`` (6 quadros de 80\u00d780 por dire\u00e7\u00e3o) e grava as
spritesheets usadas pelo jogo em ``assets/characters/``, sem modificar os
arquivos originais do pacote.

Diferen\u00e7as tratadas aqui:

- o pacote ordena as linhas como ``SW, SE, NE, NW``; o jogo usa
  ``SE, SW, NE, NW`` (``DIRECTION_ORDER``), ent\u00e3o as linhas s\u00e3o reordenadas;
- o pacote gratuito traz apenas ``idle``. As demais folhas exigidas por
  ``Enemy``/``animations.js`` s\u00e3o derivadas do pr\u00f3prio ``idle`` com a menor
  adapta\u00e7\u00e3o poss\u00edvel (documentada em ``assets/characters/CREDITS.md``):
  ``walk`` repete o ``idle``, ``attack`` desloca os quadros alguns pixels na
  dire\u00e7\u00e3o do golpe e ``death`` colapsa o corpo verticalmente at\u00e9 o ch\u00e3o;
- o piv\u00f4 do pacote (``pivot_px = [40, 55.5]``) \u00e9 preservado; a origem vertical
  usada por ``ENEMY_TYPES.skeleton`` \u00e9 ``55.5 / 80``.

Uso, a partir da raiz do reposit\u00f3rio:

    python tools/import_skeleton.py --pack "CAMINHO/FREE_Skeleton-Isometric"

Os PNGs gerados s\u00e3o versionados; o jogo n\u00e3o depende deste script em tempo de
execu\u00e7\u00e3o. Consulte a licen\u00e7a em ``assets/characters/CREDITS.md``.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT_DIR = ROOT / "assets" / "characters"

FRAME_SIZE = 80
FRAME_COUNT = 6

# Ordem das linhas nas spritesheets do jogo (DIRECTION_ORDER em directions.js).
GAME_DIRECTIONS = ("se", "sw", "ne", "nw")

# Dire\u00e7\u00e3o da investida do ataque derivado, em pixels de tela por unidade de
# deslocamento (a mesma propor\u00e7\u00e3o 2:1 da proje\u00e7\u00e3o isom\u00e9trica).
ATTACK_SHIFT = (0, 1, 2, 3, 2, 1)
ATTACK_VECTOR = {
    "se": (1, 1),
    "sw": (-1, 1),
    "ne": (1, -1),
    "nw": (-1, -1),
}

# Colapso vertical da morte derivado do idle (altura relativa por quadro).
DEATH_SCALE_Y = (1.0, 0.82, 0.64, 0.46, 0.30, 0.18)
DEATH_BOTTOM_Y = 60


def load_pack_metadata(pack_dir: Path) -> dict:
    """L\u00ea e valida ``skeleton.json`` do pacote (c\u00e9lula, piv\u00f4 e ordem das linhas)."""
    metadata_path = pack_dir / "skeleton.json"
    if not metadata_path.is_file():
        raise FileNotFoundError(f"skeleton.json ausente em {pack_dir}")
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    if metadata.get("cell") != [FRAME_SIZE, FRAME_SIZE]:
        raise ValueError(f"c\u00e9lula inesperada no pacote: {metadata.get('cell')}")
    row_order = metadata.get("row_order") or []
    if sorted(row.upper() for row in row_order) != sorted(
        direction.upper() for direction in GAME_DIRECTIONS
    ):
        raise ValueError(f"row_order inesperada no pacote: {row_order}")
    return metadata


def load_idle_grid(pack_dir: Path, row_order: list[str]) -> dict[str, list[Image.Image]]:
    """L\u00ea ``Sheets/idle.png`` e devolve os quadros por dire\u00e7\u00e3o do jogo."""
    sheet_path = pack_dir / "Sheets" / "idle.png"
    if not sheet_path.is_file():
        raise FileNotFoundError(f"Sheets/idle.png ausente em {pack_dir}")
    with Image.open(sheet_path) as source:
        sheet = source.convert("RGBA")
    expected = (FRAME_COUNT * FRAME_SIZE, len(row_order) * FRAME_SIZE)
    if sheet.size != expected:
        raise ValueError(f"{sheet_path.name}: esperado {expected}, encontrado {sheet.size}")

    grid: dict[str, list[Image.Image]] = {}
    for row, pack_direction in enumerate(row_order):
        direction = pack_direction.lower()
        frames: list[Image.Image] = []
        for column in range(FRAME_COUNT):
            box = (
                column * FRAME_SIZE,
                row * FRAME_SIZE,
                (column + 1) * FRAME_SIZE,
                (row + 1) * FRAME_SIZE,
            )
            frames.append(sheet.crop(box))
        grid[direction] = frames
    return grid


def build_sheet(grid: dict[str, list[Image.Image]]) -> Image.Image:
    """Monta uma spritesheet 4\u00d76 (SE, SW, NE, NW) a partir dos quadros por dire\u00e7\u00e3o."""
    sheet = Image.new(
        "RGBA",
        (FRAME_COUNT * FRAME_SIZE, len(GAME_DIRECTIONS) * FRAME_SIZE),
        (0, 0, 0, 0),
    )
    for row, direction in enumerate(GAME_DIRECTIONS):
        for column, frame in enumerate(grid[direction]):
            sheet.paste(frame, (column * FRAME_SIZE, row * FRAME_SIZE))
    return sheet


def translate_frame(frame: Image.Image, dx: int, dy: int) -> Image.Image:
    """Desloca o quadro inteiro sem redimensionar (pixel art preservada)."""
    if dx == 0 and dy == 0:
        return frame.copy()
    shifted = Image.new("RGBA", frame.size, (0, 0, 0, 0))
    shifted.paste(frame, (dx, dy))
    return shifted


def collapse_frame(frame: Image.Image, scale_y: float) -> Image.Image:
    """Colapsa o conte\u00fado verticalmente at\u00e9 o ch\u00e3o, mantendo o topo em origem."""
    content = frame.crop(frame.getbbox())
    width = max(1, round(content.width * (1.0 + (1.0 - scale_y) * 0.5)))
    height = max(1, round(content.height * scale_y))
    resized = content.resize((width, height), Image.Resampling.NEAREST)

    output = Image.new("RGBA", frame.size, (0, 0, 0, 0))
    left = round(40 - width / 2)
    top = DEATH_BOTTOM_Y - height
    output.alpha_composite(resized, (left, top))
    return output


def build_states(idle_grid: dict[str, list[Image.Image]]) -> dict[str, dict[str, list[Image.Image]]]:
    """Deriva os quatro estados do jogo a partir dos quadros originais de idle."""
    walk_grid = {
        direction: [frame.copy() for frame in frames]
        for direction, frames in idle_grid.items()
    }

    attack_grid: dict[str, list[Image.Image]] = {}
    for direction, frames in idle_grid.items():
        vx, vy = ATTACK_VECTOR[direction]
        attack_grid[direction] = [
            translate_frame(
                frame,
                vx * shift,
                vy * (shift // 2),
            )
            for frame, shift in zip(frames, ATTACK_SHIFT)
        ]

    death_grid = {
        direction: [
            collapse_frame(frame, scale)
            for frame, scale in zip(frames, DEATH_SCALE_Y)
        ]
        for direction, frames in idle_grid.items()
    }

    return {
        "idle": {direction: [frame.copy() for frame in frames] for direction, frames in idle_grid.items()},
        "walk": walk_grid,
        "attack": attack_grid,
        "death": death_grid,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--pack",
        required=True,
        type=Path,
        help="pasta do pacote FREE_Skeleton-Isometric (cont\u00e9m skeleton.json e Sheets/)",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="pasta de sa\u00edda das spritesheets (padr\u00e3o: assets/characters)",
    )
    args = parser.parse_args()

    if not args.pack.is_dir():
        parser.error(f"pasta do pacote n\u00e3o encontrada: {args.pack}")

    metadata = load_pack_metadata(args.pack)
    row_order = [row.upper() for row in metadata["row_order"]]
    pivot_y = float(metadata["pivot_px"][1])
    idle_grid = load_idle_grid(args.pack, row_order)
    states = build_states(idle_grid)

    args.out.mkdir(parents=True, exist_ok=True)
    for state, grid in states.items():
        sheet = build_sheet(grid)
        output = args.out / f"skeleton_{state}.png"
        sheet.save(output, optimize=True)
        print(
            f"{output.name}: {FRAME_COUNT} quadros x {len(GAME_DIRECTIONS)} dire\u00e7\u00f5es "
            f"({sheet.width}x{sheet.height})"
        )

    print(
        f"4 spritesheets geradas em {args.out} "
        f"(origem vertical {pivot_y}/{FRAME_SIZE} = {pivot_y / FRAME_SIZE:.5f})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
