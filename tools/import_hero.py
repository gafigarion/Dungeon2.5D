"""Normaliza os spritesheets do herói (cavaleiro) para o padrão do jogo.

Os arquivos de origem são as folhas desenhadas à parte (``hero_idle``,
``hero_walk``, ``hero_attack`` e ``hero_kneel``), com 4 linhas na ordem
``SE, SW, NE, NW`` e quadros de 64×80. Este script:

- remove fragmentos soltos (sujeira) dos quadros;
- reescala os estados que vieram em tamanho menor (andar e ajoelhar/erguer)
  para o mesmo porte do repouso;
- alinha todos os quadros pela mesma linha de pés (``FOOT_BASELINE = 73``,
  igual a ``tools/art/hero.py``, usada pela origem vertical ``74/80``);
- deriva ``hero_death`` invertendo os quadros de ``hero_kneel`` (erguer-se
  invertido = cair), já que a ação de morrer é o caminho inverso.

Uso, a partir da raiz do repositório:

    python tools/import_hero.py --source "CAMINHO/PASTA_COM_AS_FOLHAS"

Os arquivos gerados ficam em ``assets/characters/`` e são versionados; o jogo
não depende deste script em tempo de execução.
"""

from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT_DIR = ROOT / "assets" / "characters"

FRAME_WIDTH = 64
FRAME_HEIGHT = 80
ROWS = 4  # SE, SW, NE, NW (ordem das linhas das spritesheets)

# Linha de contato dos pés dentro do quadro; a origem vertical do herói é 74/80.
FOOT_BASELINE = 73

# Alfa mínimo para considerar um pixel "aceso" (descarta halos quase invisíveis).
ALPHA_CUTOFF = 24
# Componentes menores que esta fração do maior componente do quadro são lixo.
MIN_COMPONENT_RATIO = 0.2

# (estado, colunas, escala aplicada ao conteúdo)
# - idle e attack já vieram no porte final;
# - walk e kneel vieram a ~80% do porte do repouso e são ampliados.
HERO_STATES = (
    ("idle", 4, 1.0),
    ("walk", 6, 1.25),
    ("attack", 4, 1.0),
    ("kneel", 6, 1.17),
)

# Estado derivado: queda = ajoelhar/erguer reproduzido de trás para frente.
REVERSED_STATES = (("death", "kneel"),)


def _alpha_mask(frame: Image.Image) -> list[list[bool]]:
    """Matriz booleana dos pixels com alfa acima do corte."""
    width, height = frame.size
    alpha = frame.getchannel("A").load()
    return [[alpha[x, y] >= ALPHA_CUTOFF for x in range(width)] for y in range(height)]


def remove_small_components(frame: Image.Image) -> Image.Image:
    """Zera componentes conexos pequenos (lixo) preservando o corpo do sprite.

    Um componente é descartado quando sua área é menor que
    ``MIN_COMPONENT_RATIO`` do maior componente do quadro. Só o canal alfa é
    alterado; os pixels do corpo permanecem intactos.
    """
    width, height = frame.size
    solid = _alpha_mask(frame)
    visited = [[False] * width for _ in range(height)]
    components: list[list[tuple[int, int]]] = []

    for y in range(height):
        for x in range(width):
            if not solid[y][x] or visited[y][x]:
                continue
            queue = deque([(x, y)])
            visited[y][x] = True
            cells: list[tuple[int, int]] = []
            while queue:
                cx, cy = queue.popleft()
                cells.append((cx, cy))
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        if dx == 0 and dy == 0:
                            continue
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < width and 0 <= ny < height and not visited[ny][nx] and solid[ny][nx]:
                            visited[ny][nx] = True
                            queue.append((nx, ny))
            components.append(cells)

    if len(components) <= 1:
        return frame.copy()

    largest = max(len(cells) for cells in components)
    output = frame.copy()
    pixels = output.load()
    for cells in components:
        if len(cells) >= largest * MIN_COMPONENT_RATIO:
            continue
        for x, y in cells:
            red, green, blue, _alpha = pixels[x, y]
            pixels[x, y] = (red, green, blue, 0)
    return output


def content_bounds(frame: Image.Image) -> tuple[int, int, int, int] | None:
    """Retângulo (esquerda, topo, direita, base) do conteúdo visível do quadro."""
    mask = frame.getchannel("A").point(lambda value: 255 if value >= ALPHA_CUTOFF else 0)
    return mask.getbbox()


def resize_premultiplied(image: Image.Image, scale: float) -> Image.Image:
    """Redimensiona com Lanczos em alfa pré-multiplicado (evita halos escuros)."""
    if abs(scale - 1.0) < 1e-6:
        return image.copy()

    width = max(1, round(image.width * scale))
    height = max(1, round(image.height * scale))

    source = image.load()
    premultiplied = Image.new("RGBA", image.size)
    pre = premultiplied.load()
    for y in range(image.height):
        for x in range(image.width):
            red, green, blue, alpha = source[x, y]
            pre[x, y] = (
                red * alpha // 255,
                green * alpha // 255,
                blue * alpha // 255,
                alpha,
            )

    resized = premultiplied.resize((width, height), Image.Resampling.LANCZOS)
    output = Image.new("RGBA", (width, height))
    out = output.load()
    resized_pixels = resized.load()
    for y in range(height):
        for x in range(width):
            red, green, blue, alpha = resized_pixels[x, y]
            if alpha <= 0:
                out[x, y] = (0, 0, 0, 0)
                continue
            out[x, y] = (
                min(255, round(red * 255 / alpha)),
                min(255, round(green * 255 / alpha)),
                min(255, round(blue * 255 / alpha)),
                alpha,
            )
    return output


def normalize_frame(frame: Image.Image, scale: float, center_x: float) -> Image.Image:
    """Recorta o conteúdo do quadro, reescala e alinha pés/centro.

    O resultado é um quadro 64×80 com a base do desenho em ``FOOT_BASELINE`` e o
    centro horizontal em ``center_x`` (definido pelo repouso da mesma linha).
    """
    cleaned = remove_small_components(frame)
    bounds = content_bounds(cleaned)
    if bounds is None:
        raise ValueError("quadro vazio na spritesheet de origem")

    cropped = cleaned.crop(bounds)
    content = resize_premultiplied(cropped, scale)

    if content.width > FRAME_WIDTH or content.height > FOOT_BASELINE + 1:
        raise ValueError(
            f"conteúdo {content.width}x{content.height} não cabe no quadro {FRAME_WIDTH}x{FRAME_HEIGHT}"
        )

    canvas = Image.new("RGBA", (FRAME_WIDTH, FRAME_HEIGHT), (0, 0, 0, 0))
    left = round(center_x - content.width / 2)
    top = FOOT_BASELINE + 1 - content.height
    if left < 0 or top < 0:
        raise ValueError(f"conteúdo deslocado para fora do quadro (left={left}, top={top})")
    canvas.alpha_composite(content, (left, top))
    return canvas


def load_sheet(path: Path, columns: int) -> list[list[Image.Image]]:
    """Lê uma spritesheet 4×N em matriz [linha][coluna] de quadros 64×80."""
    with Image.open(path) as image:
        sheet = image.convert("RGBA")
    expected = (columns * FRAME_WIDTH, ROWS * FRAME_HEIGHT)
    if sheet.size != expected:
        raise ValueError(f"{path.name}: esperado {expected}, encontrado {sheet.size}")

    grid: list[list[Image.Image]] = []
    for row in range(ROWS):
        frames: list[Image.Image] = []
        for column in range(columns):
            box = (
                column * FRAME_WIDTH,
                row * FRAME_HEIGHT,
                (column + 1) * FRAME_WIDTH,
                (row + 1) * FRAME_HEIGHT,
            )
            frames.append(sheet.crop(box))
        grid.append(frames)
    return grid


def build_sheet(grid: list[list[Image.Image]]) -> Image.Image:
    """Monta a imagem 4×N a partir da matriz [linha][coluna] de quadros."""
    columns = len(grid[0])
    sheet = Image.new("RGBA", (columns * FRAME_WIDTH, ROWS * FRAME_HEIGHT), (0, 0, 0, 0))
    for row, frames in enumerate(grid):
        for column, frame in enumerate(frames):
            sheet.alpha_composite(frame, (column * FRAME_WIDTH, row * FRAME_HEIGHT))
    return sheet


def resting_centers(source_dir: Path) -> list[float]:
    """Centro horizontal do repouso de cada linha (referência de alinhamento)."""
    idle = load_sheet(source_dir / "hero_idle.png", 4)
    centers: list[float] = []
    for row in range(ROWS):
        bounds = content_bounds(remove_small_components(idle[row][0]))
        if bounds is None:
            raise ValueError("quadro de repouso vazio")
        centers.append((bounds[0] + bounds[2] - 1) / 2)
    return centers


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--source",
        required=True,
        type=Path,
        help="pasta com as folhas de origem hero_idle/walk/attack/kneel.png",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="pasta de saída das spritesheets normalizadas",
    )
    args = parser.parse_args()

    if not args.source.is_dir():
        parser.error(f"pasta de origem não encontrada: {args.source}")

    args.out.mkdir(parents=True, exist_ok=True)
    centers = resting_centers(args.source)
    normalized: dict[str, list[list[Image.Image]]] = {}

    for state, columns, scale in HERO_STATES:
        source_path = args.source / f"hero_{state}.png"
        if not source_path.is_file():
            raise FileNotFoundError(f"folha ausente: {source_path}")
        grid = load_sheet(source_path, columns)
        normalized[state] = [
            [normalize_frame(frame, scale, centers[row]) for frame in frames]
            for row, frames in enumerate(grid)
        ]

    for state, origin_state in REVERSED_STATES:
        normalized[state] = [list(reversed(frames)) for frames in normalized[origin_state]]

    generated = []
    for state in normalized:
        sheet = build_sheet(normalized[state])
        sheet.save(args.out / f"hero_{state}.png", optimize=True)
        generated.append(f"hero_{state}.png")

    print(f"{len(generated)} arquivos gerados em {args.out}")
    for name in generated:
        print(f"  {name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
