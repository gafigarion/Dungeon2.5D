"""Importa o Vigia do Abismo (Eldritch Giant) para o jogo.

O pacote original não é versionado no repositório: este script lê as spritesheets
fornecidas (idle, walk, attack, death) com layout 4 direções x N quadros e grava
as spritesheets usadas pelo jogo em ``assets/characters/``.

Layout dos arquivos originais (confirmado):
- idle_4x6: 2496x1664 → 6 quadros x 4 direções (416x416 por quadro)
- walk_4x6: 2496x1664 → 6 quadros x 4 direções (416x416 por quadro)
- death_4x6: 2496x1664 → 6 quadros x 4 direções (416x416 por quadro)
- attacks_4x8: 2720x1530 → 8 quadros x 4 direções (340x382.5 → ajustado)

O jogo usa ordem de direções: SE, SW, NE, NW (DIRECTION_ORDER).
Os sprites originais parecem seguir a mesma ordem de linhas.

Uso, a partir da raiz do repositório:

    python tools/import_abyssal_watcher.py --pack "CAMINHO/vigia do abismo"

Os PNGs gerados são versionados; o jogo não depende deste script em tempo de
execução.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT_DIR = ROOT / "assets" / "characters"

# Tamanho de saída desejado (reduzido para caber na grade isométrica)
# O herói usa 64x80, inimigos comuns 128x128. O Vigia é maior visualmente.
OUTPUT_FRAME_SIZE = 256

# Ordem das linhas nas spritesheets do jogo (DIRECTION_ORDER em directions.js).
GAME_DIRECTIONS = ("se", "sw", "ne", "nw")

# Estados e quadros por direção (conforme nomenclatura dos arquivos 4x6 / 4x8)
STATES = (
    ("idle", 6, True),
    ("walk", 6, True),
    ("attack", 8, False),
    ("death", 6, False),
)

# Mapeamento: arquivo original -> estado do jogo
SOURCE_FILES = {
    "idle": "eldritch_giant_idle_4x6_transparent.png",
    "walk": "eldritch_giant_stealth_walk_4x6_transparent.png",
    "attack": "eldritch_giant_attacks_4x8_transparent.png",
    "death": "eldritch_giant_death_4x6_transparent.png",
}


def load_source_sheet(pack_dir: Path, state: str) -> Image.Image:
    """Carrega a spritesheet original de um estado."""
    filename = SOURCE_FILES[state]
    path = pack_dir / filename
    if not path.is_file():
        raise FileNotFoundError(f"Arquivo não encontrado: {path}")
    with Image.open(path) as source:
        sheet = source.convert("RGBA")
    return sheet


def calculate_frame_size(sheet: Image.Image, frames_per_direction: int) -> tuple[int, int]:
    """Calcula o tamanho do quadro na folha original (4 linhas = direções)."""
    width, height = sheet.size
    frame_w = width // frames_per_direction
    frame_h = height // 4  # 4 direções
    return frame_w, frame_h


def extract_frames(sheet: Image.Image, frames_per_direction: int) -> dict[str, list[Image.Image]]:
    """Extrai quadros por direção da folha original (4 linhas x N colunas)."""
    frame_w, frame_h = calculate_frame_size(sheet, frames_per_direction)
    grid: dict[str, list[Image.Image]] = {}
    for row, direction in enumerate(GAME_DIRECTIONS):
        frames: list[Image.Image] = []
        for column in range(frames_per_direction):
            box = (
                column * frame_w,
                row * frame_h,
                (column + 1) * frame_w,
                (row + 1) * frame_h,
            )
            frame = sheet.crop(box)
            # Remove bordas transparentes desnecessárias
            bbox = frame.getbbox()
            if bbox:
                frame = frame.crop(bbox)
            frames.append(frame)
        grid[direction] = frames
    return grid


def resize_frames(frames: list[Image.Image], target_size: int) -> list[Image.Image]:
    """Redimensiona quadros mantendo proporção, centralizados no canvas alvo."""
    resized = []
    for frame in frames:
        # Calcula escala para caber no target_size mantendo proporção
        scale = min(target_size / frame.width, target_size / frame.height)
        new_w = max(1, round(frame.width * scale))
        new_h = max(1, round(frame.height * scale))
        frame_resized = frame.resize((new_w, new_h), Image.Resampling.LANCZOS)
        # Centraliza no canvas quadrado
        canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
        left = (target_size - new_w) // 2
        top = (target_size - new_h) // 2
        canvas.paste(frame_resized, (left, top))
        resized.append(canvas)
    return resized


def build_sheet(grid: dict[str, list[Image.Image]], frame_size: int) -> Image.Image:
    """Monta uma spritesheet 4 linhas (SE, SW, NE, NW) x N colunas."""
    frames_per_direction = len(grid[GAME_DIRECTIONS[0]])
    sheet = Image.new(
        "RGBA",
        (frames_per_direction * frame_size, len(GAME_DIRECTIONS) * frame_size),
        (0, 0, 0, 0),
    )
    for row, direction in enumerate(GAME_DIRECTIONS):
        for column, frame in enumerate(grid[direction]):
            sheet.paste(frame, (column * frame_size, row * frame_size))
    return sheet


def calculate_origin_y(grid: dict[str, list[Image.Image]], frame_size: int) -> float:
    """Calcula a origem vertical (âncora nos pés) baseada no quadro idle SE."""
    # Pega o primeiro quadro idle da direção SE
    idle_se = grid["se"][0]
    # Encontra o pixel mais baixo não transparente
    bbox = idle_se.getbbox()
    if bbox:
        bottom = bbox[3]  # y do pixel mais baixo + 1
        # Origem vertical = bottom / frame_size (0.0 a 1.0)
        return round(bottom / frame_size, 4)
    return 0.5


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--pack",
        required=True,
        type=Path,
        help="pasta do pacote 'vigia do abismo' (contém os 4 PNGs originais)",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="pasta de saída das spritesheets (padrão: assets/characters)",
    )
    parser.add_argument(
        "--frame-size",
        type=int,
        default=OUTPUT_FRAME_SIZE,
        help=f"tamanho do quadro de saída em pixels (padrão: {OUTPUT_FRAME_SIZE})",
    )
    args = parser.parse_args()

    if not args.pack.is_dir():
        parser.error(f"Pasta do pacote não encontrada: {args.pack}")

    args.out.mkdir(parents=True, exist_ok=True)

    print(f"Processando Vigia do Abismo de {args.pack}...")
    print(f"Tamanho de quadro alvo: {args.frame_size}x{args.frame_size}")

    all_frames: dict[str, dict[str, list[Image.Image]]] = {}

    for state, frames_per_dir, looping in STATES:
        print(f"\n--- {state} ({frames_per_dir} quadros/direção) ---")
        sheet = load_source_sheet(args.pack, state)
        print(f"  Folha original: {sheet.size}")

        # Extrai quadros da folha original
        raw_grid = extract_frames(sheet, frames_per_direction=frames_per_dir)

        # Redimensiona para o tamanho alvo
        resized_grid = {
            direction: resize_frames(frames, args.frame_size)
            for direction, frames in raw_grid.items()
        }

        all_frames[state] = resized_grid

        # Monta e salva a spritesheet final
        output_sheet = build_sheet(resized_grid, args.frame_size)
        output_path = args.out / f"abyssal_watcher_{state}.png"
        output_sheet.save(output_path, optimize=True)
        print(f"  Gerado: {output_path.name} ({output_sheet.size})")

    # Calcula originY baseado no idle SE
    origin_y = calculate_origin_y(all_frames["idle"], args.frame_size)
    print(f"\n✓ OriginY calculada: {origin_y}")

    # Salva metadados para referência
    meta = {
        "type": "abyssal_watcher",
        "frameSize": args.frame_size,
        "originY": origin_y,
        "frames": {state: frames_per_dir for state, frames_per_dir, _ in STATES},
        "directions": list(GAME_DIRECTIONS),
    }
    meta_path = args.out / "abyssal_watcher_meta.json"
    import json
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"✓ Metadados salvos em {meta_path}")

    print(f"\n✓ {len(STATES)} spritesheets geradas em {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
