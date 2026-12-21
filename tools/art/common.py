"""Utilitários compartilhados para a geração procedural dos recursos em pixel art."""

from __future__ import annotations

import math
import random
from pathlib import Path
from typing import Iterable, Sequence

from PIL import Image, ImageDraw

# ---------------------------------------------------------------------------
# Dimensões-base do projeto (as mesmas de js/config/mapConfig.js)
# ---------------------------------------------------------------------------
TILE_WIDTH = 64
TILE_HEIGHT = 32
HALF_TILE_WIDTH = TILE_WIDTH // 2
HALF_TILE_HEIGHT = TILE_HEIGHT // 2
WALL_HEIGHT = 56
WALL_IMAGE_HEIGHT = TILE_HEIGHT + WALL_HEIGHT  # 88 px

# ---------------------------------------------------------------------------
# Paleta principal (pedra fria + madeira + dourado + magia em ciano)
# ---------------------------------------------------------------------------
OUTLINE = (23, 18, 29, 255)
OUTLINE_SOFT = (30, 27, 42, 255)

STONE_MORTAR = "#1d2030"
STONE_DARKEST = "#242838"
STONE_DARK = "#2e3345"
STONE_BASE = "#3d4356"
STONE_MID = "#474e63"
STONE_LIGHT = "#5d6680"
STONE_HIGHLIGHT = "#7983a0"

WOOD_DARKEST = "#37221b"
WOOD_DARK = "#4b2f24"
WOOD_BASE = "#674431"
WOOD_MID = "#7d543b"
WOOD_LIGHT = "#9b6c4c"
WOOD_HIGHLIGHT = "#bd8b63"

GOLD_DARK = "#7f5b22"
GOLD_BASE = "#d7a642"
GOLD_LIGHT = "#f2d071"
GOLD_PALE = "#fff0b0"

IRON_DARK = "#282d3b"
IRON_BASE = "#4e586d"
IRON_LIGHT = "#8792aa"
IRON_PALE = "#c0c9da"

MAGIC_DARK = "#12303a"
MAGIC_BASE = "#2d7a82"
MAGIC_LIGHT = "#56c5c8"
MAGIC_PALE = "#b6f5ee"

DANGER_DARK = "#5e1b25"
DANGER_BASE = "#d85757"
DANGER_LIGHT = "#ff9b8a"


def rgba(color: str | tuple, alpha: int = 255) -> tuple[int, int, int, int]:
    """Converte ``#rrggbb`` (ou uma tupla RGB/RGBA) em uma tupla RGBA."""
    if isinstance(color, tuple):
        if len(color) == 3:
            return (color[0], color[1], color[2], alpha)
        return (color[0], color[1], color[2], color[3] if len(color) < 4 else color[3])
    value = color.lstrip("#")
    return (int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16), alpha)


def mix(color_a: str | tuple, color_b: str | tuple, amount: float) -> tuple[int, int, int, int]:
    """Interpola duas cores RGBA (amount=0 devolve A; amount=1 devolve B)."""
    a = rgba(color_a) if isinstance(color_a, str) else color_a
    b = rgba(color_b) if isinstance(color_b, str) else color_b
    return (
        round(a[0] + (b[0] - a[0]) * amount),
        round(a[1] + (b[1] - a[1]) * amount),
        round(a[2] + (b[2] - a[2]) * amount),
        round(a[3] + (b[3] - a[3]) * amount),
    )


def shade(color: str | tuple, factor: float) -> tuple[int, int, int, int]:
    """Clareia (factor > 1) ou escurece (factor < 1) uma cor, preservando o alfa."""
    base = rgba(color) if isinstance(color, str) else color
    return (
        max(0, min(255, round(base[0] * factor))),
        max(0, min(255, round(base[1] * factor))),
        max(0, min(255, round(base[2] * factor))),
        base[3],
    )


def new_canvas(width: int, height: int) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    image = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    return image, ImageDraw.Draw(image)


def save_png(image: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "PNG", optimize=True)


def pixel_line(draw: ImageDraw.ImageDraw, points: Sequence[tuple[float, float]], fill, width: int = 1) -> None:
    """Desenha uma linha poligonal sem suavização, arredondando os pontos."""
    rounded = [(round(x), round(y)) for x, y in points]
    draw.line(rounded, fill=fill, width=width)


def pixel_poly(draw: ImageDraw.ImageDraw, points: Iterable[tuple[float, float]], fill=None, outline=None, width: int = 1) -> None:
    rounded = [(round(x), round(y)) for x, y in points]
    draw.polygon(rounded, fill=fill, outline=outline, width=width)


def iso_tile_point(u: float, v: float) -> tuple[float, float]:
    """Mapeia coordenadas (u, v) do quadrado lógico para o losango 64x32.

    (0,0) = topo, (1,0) = direita, (1,1) = base, (0,1) = esquerda.
    """
    return (
        HALF_TILE_WIDTH + (u - v) * HALF_TILE_WIDTH,
        (u + v) * HALF_TILE_HEIGHT,
    )


def iso_tile_polygon(u0: float, v0: float, u1: float, v1: float) -> list[tuple[float, float]]:
    return [
        iso_tile_point(u0, v0),
        iso_tile_point(u1, v0),
        iso_tile_point(u1, v1),
        iso_tile_point(u0, v1),
    ]


def upscale_nearest(image: Image.Image, factor: int) -> Image.Image:
    return image.resize((image.width * factor, image.height * factor), Image.Resampling.NEAREST)


def seeded_random(name: str) -> random.Random:
    """RNG determinístico por nome, para que os assets sejam reproduzíveis."""
    return random.Random(f"dungeon-rpg::{name}")


def blend_pixel(image: Image.Image, x: int, y: int, color: tuple[int, int, int, int]) -> None:
    """Pinta um pixel com alpha 'over' simples, sem antialias."""
    if not (0 <= x < image.width and 0 <= y < image.height):
        return
    src = image.getpixel((x, y))
    dst_alpha = color[3] / 255.0
    src_alpha = src[3] / 255.0
    out_alpha = dst_alpha + src_alpha * (1 - dst_alpha)
    if out_alpha <= 0:
        image.putpixel((x, y), (0, 0, 0, 0))
        return
    red = (color[0] * dst_alpha + src[0] * src_alpha * (1 - dst_alpha)) / out_alpha
    green = (color[1] * dst_alpha + src[1] * src_alpha * (1 - dst_alpha)) / out_alpha
    blue = (color[2] * dst_alpha + src[2] * src_alpha * (1 - dst_alpha)) / out_alpha
    image.putpixel((x, y), (round(red), round(green), round(blue), round(out_alpha * 255)))


def radial_glow(width: int, height: int, color_hex: str, pixel_size: int = 2, max_alpha: int = 120) -> Image.Image:
    """Cria um brilho radial em faixas discretas, com pixels grandes (estilo retrô)."""
    small_w = max(1, width // pixel_size)
    small_h = max(1, height // pixel_size)
    small = Image.new("RGBA", (small_w, small_h), (0, 0, 0, 0))
    color = rgba(color_hex)
    for y in range(small_h):
        for x in range(small_w):
            nx = (x + 0.5) / small_w * 2 - 1
            ny = (y + 0.5) / small_h * 2 - 1
            distance = math.sqrt(nx * nx + ny * ny)
            if distance >= 1:
                continue
            intensity = (1 - distance) ** 1.6
            # Faixas de alfa para evitar um degradê "liso" demais.
            banded = math.floor(intensity * 7) / 7
            # Dithering ordenado simples nas transições.
            threshold = ((x & 1) * 2 + (y & 1)) / 4
            if intensity * 7 - math.floor(intensity * 7) > 0.45 + threshold * 0.35:
                banded = min(1.0, banded + 1 / 7)
            alpha = round(max_alpha * banded)
            if alpha <= 0:
                continue
            small.putpixel((x, y), (color[0], color[1], color[2], alpha))
    return upscale_nearest(small, pixel_size)
