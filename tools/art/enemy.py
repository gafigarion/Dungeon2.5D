"""Geração procedural dos efeitos de combate (pixel art original).

O esqueleto comum **não** é mais desenhado aqui: suas spritesheets vêm do
pacote ``FREE_Skeleton-Isometric`` (Pixiblop) e são adaptadas por
``tools/import_skeleton.py``. Este módulo gera apenas:

- ``fx_hit_spark.png``     (32x32): faísca de impacto;
- ``fx_enemy_bar_bg.png``  (36x7) : fundo da barra de vida do inimigo;
- ``fx_enemy_bar_fill.png`` (32x3): preenchimento quase branco (recebe tint na cena).
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

from .common import new_canvas, pixel_line, pixel_poly, rgba, save_png


def _p(x: float, y: float) -> tuple[int, int]:
    return (round(x), round(y))


def make_hit_spark() -> Image.Image:
    """Faísca de impacto 32x32 com núcleo claro e raios alaranjados."""
    image, draw = new_canvas(32, 32)
    cx, cy = 16, 16
    rays = [
        (0, -1, 13), (0, 1, 11), (1, 0, 12), (-1, 0, 12),
        (0.72, -0.72, 9), (-0.72, -0.72, 9), (0.72, 0.72, 9), (-0.72, 0.72, 9),
    ]
    for count, (dx, dy, reach) in enumerate(rays):
        color = rgba("#ff8a3a") if count % 2 == 0 else rgba("#ffd06a")
        start = (cx + dx * 2, cy + dy * 2)
        mid = (cx + dx * reach * 0.62, cy + dy * reach * 0.62)
        end = (cx + dx * reach, cy + dy * reach)
        pixel_line(draw, [start, mid, end], fill=rgba("#7a2f22"), width=3)
        pixel_line(draw, [start, mid, end], fill=color, width=1)
        draw.point(_p(*end), fill=rgba("#fff4c9"))
    # Núcleo em losango.
    pixel_poly(draw, [(cx, cy - 4), (cx + 4, cy), (cx, cy + 4), (cx - 4, cy)], fill=rgba("#ffd06a"), outline=rgba("#a54a26"))
    pixel_poly(draw, [(cx, cy - 2), (cx + 2, cy), (cx, cy + 2), (cx - 2, cy)], fill=rgba("#fff7dc"))
    for px, py in ((cx + 6, cy - 5), (cx - 7, cy + 4), (cx + 4, cy + 8), (cx - 5, cy - 7)):
        draw.point((px, py), fill=rgba("#ffe7a8"))
    return image


def make_enemy_bar_bg() -> Image.Image:
    image, draw = new_canvas(36, 7)
    # Contorno com cantos chanfrados.
    pixel_poly(draw, [(1, 0), (34, 0), (35, 1), (35, 5), (34, 6), (1, 6), (0, 5), (0, 1)], fill=(15, 12, 22, 255))
    draw.rectangle((2, 1, 33, 5), fill=(34, 28, 48, 255))
    draw.line((2, 1, 33, 1), fill=(58, 48, 78, 255))
    draw.line((2, 5, 33, 5), fill=(22, 18, 32, 255))
    draw.point((1, 1), fill=(58, 48, 78, 255))
    draw.point((34, 1), fill=(58, 48, 78, 255))
    return image


def make_enemy_bar_fill() -> Image.Image:
    image, draw = new_canvas(32, 3)
    draw.line((0, 0, 31, 0), fill=(255, 255, 255, 255))
    draw.line((0, 1, 31, 1), fill=(236, 236, 236, 255))
    draw.line((0, 2, 31, 2), fill=(204, 204, 204, 255))
    return image


def generate_enemy_assets(assets_dir: Path) -> list[str]:
    generated: list[str] = []
    fx_dir = assets_dir / "fx"
    for name, image in (
        ("hit_spark.png", make_hit_spark()),
        ("enemy_bar_bg.png", make_enemy_bar_bg()),
        ("enemy_bar_fill.png", make_enemy_bar_fill()),
    ):
        path = fx_dir / name
        save_png(image, path)
        generated.append(str(path.relative_to(assets_dir.parent)))
    return generated
