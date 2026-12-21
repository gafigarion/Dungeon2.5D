"""Geração dos tiles isométricos: piso, paredes, decalques e marcadores de interface."""

from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

from .common import (
    DANGER_BASE,
    DANGER_DARK,
    DANGER_LIGHT,
    GOLD_BASE,
    GOLD_DARK,
    GOLD_LIGHT,
    GOLD_PALE,
    HALF_TILE_HEIGHT,
    HALF_TILE_WIDTH,
    MAGIC_BASE,
    MAGIC_DARK,
    MAGIC_LIGHT,
    MAGIC_PALE,
    OUTLINE,
    OUTLINE_SOFT,
    STONE_BASE,
    STONE_DARK,
    STONE_DARKEST,
    STONE_HIGHLIGHT,
    STONE_LIGHT,
    STONE_MID,
    STONE_MORTAR,
    TILE_HEIGHT,
    TILE_WIDTH,
    WALL_HEIGHT,
    WALL_IMAGE_HEIGHT,
    iso_tile_point,
    iso_tile_polygon,
    mix,
    new_canvas,
    pixel_line,
    pixel_poly,
    rgba,
    save_png,
    seeded_random,
    shade,
)

FLOOR_WIDTH = TILE_WIDTH
FLOOR_HEIGHT = TILE_HEIGHT

# Paletas das lajes (variações sutis para evitar repetição visual).
STONE_PALETTES = [
    ("#3d4356", "#454c60", "#3a4052", "#4a5167"),
    ("#3a4053", "#434a5f", "#363c4f", "#484f65"),
    ("#41485c", "#495065", "#3c4356", "#4d546a"),
    ("#3c4255", "#444b5f", "#383e51", "#495066"),
]


# ---------------------------------------------------------------------------
# PISO
# ---------------------------------------------------------------------------

def _stone_highlight(poly_draw: ImageDraw.ImageDraw, u0: float, v0: float, u1: float, v1: float, color) -> None:
    """Realce nas duas bordas superiores de uma laje (u=u0 e v=v0)."""
    # Borda voltada para noroeste (u = u0) recebe a luz principal.
    pixel_line(poly_draw, [iso_tile_point(u0, v0), iso_tile_point(u0, v1)], color)
    # Borda voltada para nordeste (v = v0) recebe luz secundária.
    pixel_line(poly_draw, [iso_tile_point(u0, v0), iso_tile_point(u1, v0)], shade(color, 0.9))


def _stone_shadow(poly_draw: ImageDraw.ImageDraw, u0: float, v0: float, u1: float, v1: float, color) -> None:
    """Sombra nas bordas inferiores de uma laje (u=u1 e v=v1)."""
    pixel_line(poly_draw, [iso_tile_point(u1, v0), iso_tile_point(u1, v1)], color)
    pixel_line(poly_draw, [iso_tile_point(u0, v1), iso_tile_point(u1, v1)], color)


def _draw_floor_speckles(draw: ImageDraw.ImageDraw, rng: random.Random, colors: list[str], count: int) -> None:
    for _ in range(count):
        # Pixels pequenos dentro da área útil do losango.
        u = rng.uniform(0.10, 0.90)
        v = rng.uniform(0.10, 0.90)
        x, y = iso_tile_point(u, v)
        if 1 <= x < FLOOR_WIDTH - 1 and 2 <= y < FLOOR_HEIGHT - 2:
            draw.point((round(x), round(y)), fill=rgba(rng.choice(colors)))


def _draw_floor_crack(draw: ImageDraw.ImageDraw, rng: random.Random, start_uv: tuple[float, float], steps: int) -> None:
    u, v = start_uv
    points = [iso_tile_point(u, v)]
    for _ in range(steps):
        u = min(0.92, max(0.08, u + rng.uniform(0.04, 0.12)))
        v = min(0.92, max(0.08, v + rng.uniform(-0.07, 0.09)))
        points.append(iso_tile_point(u, v))
    pixel_line(draw, points, fill=rgba("#1d202c"))
    shifted = [(x + 1, y) for x, y in points[1:]]
    if len(shifted) > 1:
        pixel_line(draw, shifted, fill=rgba("#4d556c", 120))


def make_floor_tile(variant: int) -> Image.Image:
    """Cria uma laje de piso 64x32 com quatro pedras irregulares e bisel pixel art."""
    rng = seeded_random(f"floor-{variant}")
    image, draw = new_canvas(FLOOR_WIDTH, FLOOR_HEIGHT)
    palette = list(STONE_PALETTES[variant % len(STONE_PALETTES)])

    # Base de argamassa, ligeiramente maior que o losango para não abrir frestas
    # entre tiles vizinhos (o recorte final é feito pelos limites da imagem).
    mortar = "#222637" if variant != 5 else "#202433"
    pixel_poly(
        draw,
        [
            iso_tile_point(-0.04, -0.04),
            iso_tile_point(1.04, -0.04),
            iso_tile_point(1.04, 1.04),
            iso_tile_point(-0.04, 1.04),
        ],
        fill=rgba(mortar),
    )

    # Divisão interna 2x2 com jitter; cada célula vira uma pedra chanfrada.
    split_u = 0.47 + rng.uniform(-0.035, 0.035) + (0.02 if variant == 4 else 0.0)
    split_v = 0.50 + rng.uniform(-0.035, 0.035) + (-0.02 if variant == 4 else 0.0)
    u_edges = [0.0, split_u, 1.0]
    v_edges = [0.0, split_v, 1.0]

    gap_outer = 0.035
    gap_inner = 0.060
    rng.shuffle(palette)
    stone_colors: list[list[tuple[int, int, int, int]]] = []
    stones: list[tuple[float, float, float, float]] = []

    for i in range(2):
        for j in range(2):
            u0 = u_edges[i] + (gap_outer if i == 0 else gap_inner)
            u1 = u_edges[i + 1] - (gap_outer if i == 1 else gap_inner)
            v0 = v_edges[j] + (gap_outer if j == 0 else gap_inner)
            v1 = v_edges[j + 1] - (gap_outer if j == 1 else gap_inner)
            # Pequeno deslocamento adicional para deixar as pedras menos "quadradas".
            jitter_u0 = rng.uniform(-0.018, 0.018)
            jitter_v0 = rng.uniform(-0.018, 0.018)
            jitter_u1 = rng.uniform(-0.018, 0.018)
            jitter_v1 = rng.uniform(-0.018, 0.018)
            u0, u1 = u0 + jitter_u0 * (i == 0), u1 + jitter_u1 * (i == 1)
            v0, v1 = v0 + jitter_v0 * (j == 0), v1 + jitter_v1 * (j == 1)

            base_hex = palette[(i * 2 + j) % len(palette)]
            if variant == 5:
                base_hex = mix(base_hex, "#2f3444", 0.35)[:3]
            base = rgba(base_hex) if isinstance(base_hex, str) else (base_hex[0], base_hex[1], base_hex[2], 255)
            stone_colors.append([base, shade(base, 1.24), shade(base, 0.72)])
            stones.append((u0, v0, u1, v1))

    # Preenchimento das pedras.
    for u0, v0, u1, v1 in stones:
        index = stones.index((u0, v0, u1, v1))
        base = stone_colors[index][0]
        pixel_poly(draw, iso_tile_polygon(u0, v0, u1, v1), fill=base)

    # Bisel: realces nas bordas superiores e sombras nas inferiores.
    for index, (u0, v0, u1, v1) in enumerate(stones):
        _, light, dark = stone_colors[index]
        _stone_shadow(draw, u0, v0, u1, v1, dark)
        _stone_highlight(draw, u0, v0, u1, v1, light)

    # Textura: ruído leve, lascas e rachaduras.
    _draw_floor_speckles(draw, rng, ["#586079", "#2b3041", "#4f566e"], 12 + variant * 2)
    if variant in (1, 3, 4, 5):
        _draw_floor_crack(draw, rng, (rng.uniform(0.25, 0.5), rng.uniform(0.2, 0.4)), 4 + variant % 2)
    if variant == 5:
        # Musgo discreto nas juntas.
        for _ in range(7):
            u, v = rng.choice([(0.06, rng.uniform(0.2, 0.8)), (rng.uniform(0.2, 0.8), 0.08), (0.5, 0.5)])
            x, y = iso_tile_point(u, v)
            draw.point((round(x), round(y)), fill=rgba(rng.choice(["#3e5a53", "#4d6e60", "#34504a"])))

    # Borda externa escura (junta entre tiles).
    border = [iso_tile_point(0, 0), iso_tile_point(1, 0), iso_tile_point(1, 1), iso_tile_point(0, 1)]
    pixel_line(draw, border + [border[0]], fill=rgba("#191c28"))
    # Um fio de luz na aresta superior esquerda reforça o volume do piso.
    pixel_line(draw, [iso_tile_point(0, 1), iso_tile_point(0, 0), iso_tile_point(1, 0)], fill=rgba("#59617a", 160))
    return image


# ---------------------------------------------------------------------------
# PAREDES
# ---------------------------------------------------------------------------

def _face_point(side: str, s: float, t: float) -> tuple[float, float]:
    """Coordenadas de uma face vertical da parede.

    s: 0..1 ao longo da face (da esquerda para a direita na tela);
    t: 0..1 de cima para baixo.
    """
    if side == "right":
        return (HALF_TILE_WIDTH + HALF_TILE_WIDTH * s, TILE_HEIGHT - HALF_TILE_HEIGHT * s + WALL_HEIGHT * t)
    return (HALF_TILE_WIDTH * s, HALF_TILE_HEIGHT + HALF_TILE_HEIGHT * s + WALL_HEIGHT * t)


def _face_polygon(side: str, s0: float, t0: float, s1: float, t1: float) -> list[tuple[float, float]]:
    return [
        _face_point(side, s0, t0),
        _face_point(side, s1, t0),
        _face_point(side, s1, t1),
        _face_point(side, s0, t1),
    ]


def _draw_wall_face(image: Image.Image, draw: ImageDraw.ImageDraw, side: str, rng: random.Random) -> None:
    """Desenha uma face de alvenaria rústica (pedras irregulares) em perspectiva isométrica."""
    if side == "left":
        tones = ["#3f4659", "#454d62", "#3a4154", "#4a5268", "#424a5f"]
        light_hex, dark_hex, mortar_hex = "#69738c", "#252a39", "#1b1e2b"
    else:
        tones = ["#353b4e", "#3b4255", "#31374a", "#40475b", "#373e51"]
        light_hex, dark_hex, mortar_hex = "#59617a", "#1f2331", "#181b27"

    # Base da face.
    pixel_poly(
        draw,
        [_face_point(side, 0, 0), _face_point(side, 1, 0), _face_point(side, 1, 1), _face_point(side, 0, 1)],
        fill=rgba(mortar_hex),
    )

    # Courses (fiadas) irregulares.
    boundaries = [0.055, 0.29, 0.53, 0.77, 0.955]
    for row in range(len(boundaries) - 1):
        t0 = boundaries[row] + rng.uniform(-0.012, 0.012) + 0.012
        t1 = boundaries[row + 1] - rng.uniform(0.012, 0.026)
        columns = 2 if row % 2 == 0 else 3
        splits = [0.0]
        if columns == 2:
            splits.append(rng.uniform(0.42, 0.58))
        else:
            splits.extend([rng.uniform(0.27, 0.38), rng.uniform(0.64, 0.75)])
        splits.append(1.0)

        for col in range(columns):
            s0 = splits[col] + (0.035 if col == 0 else 0.055)
            s1 = splits[col + 1] - (0.035 if col == columns - 1 else 0.055)
            if s1 - s0 < 0.08:
                continue
            tone_hex = rng.choice(tones)
            tone = rgba(tone_hex)
            pixel_poly(draw, _face_polygon(side, s0, t0, s1, t1), fill=tone)

            # Realce superior e laterais; sombra na base.
            pixel_line(draw, [_face_point(side, s0, t0), _face_point(side, s1, t0)], fill=rgba(light_hex), width=1)
            pixel_line(draw, [_face_point(side, s0, t0), _face_point(side, s0, t1)], fill=mix(light_hex, tone_hex, 0.35))
            pixel_line(draw, [_face_point(side, s0, t1), _face_point(side, s1, t1)], fill=rgba(dark_hex), width=1)
            pixel_line(draw, [_face_point(side, s1, t0), _face_point(side, s1, t1)], fill=mix(dark_hex, tone_hex, 0.25))

            # Pequenas lascas / textura interna.
            for _ in range(rng.randint(2, 5)):
                ss = rng.uniform(s0 + 0.04, max(s0 + 0.05, s1 - 0.04))
                tt = rng.uniform(t0 + 0.03, max(t0 + 0.04, t1 - 0.03))
                x, y = _face_point(side, ss, tt)
                speck = rng.choice([shade(tone_hex, 1.22), shade(tone_hex, 0.78), rgba(light_hex)])
                draw.point((round(x), round(y)), fill=speck)
            if rng.random() < 0.22 and (s1 - s0) > 0.22:
                # Rachadura curta.
                points = [_face_point(side, (s0 + s1) / 2, t0 + 0.02)]
                for k in range(3):
                    ss = (s0 + s1) / 2 + rng.uniform(-0.05, 0.05) + k * 0.015
                    tt = t0 + 0.02 + (t1 - t0) * (k + 1) / 4
                    points.append(_face_point(side, ss, tt))
                pixel_line(draw, points, fill=rgba(dark_hex))

    # Brilho da aresta superior (espessura da capa) e sombra da base.
    pixel_line(draw, [_face_point(side, 0, 0.015), _face_point(side, 1, 0.015)], fill=rgba(light_hex), width=1)
    pixel_line(draw, [_face_point(side, 0, 0.98), _face_point(side, 1, 0.98)], fill=rgba("#141722"), width=1)
    # Bordas laterais escuras para separar blocos vizinhos.
    pixel_line(draw, [_face_point(side, 0, 0), _face_point(side, 0, 1)], fill=rgba("#161925"))
    pixel_line(draw, [_face_point(side, 1, 0), _face_point(side, 1, 1)], fill=rgba("#161925"))


def _draw_wall_cap(draw: ImageDraw.ImageDraw, rng: random.Random) -> None:
    """Capa superior da muralha: laje de pedra clara com bisel e junta central."""
    outer = [
        iso_tile_point(0.0, 0.0),
        iso_tile_point(1.0, 0.0),
        iso_tile_point(1.0, 1.0),
        iso_tile_point(0.0, 1.0),
    ]
    inner = [
        iso_tile_point(0.13, 0.13),
        iso_tile_point(0.87, 0.13),
        iso_tile_point(0.87, 0.87),
        iso_tile_point(0.13, 0.87),
    ]
    pixel_poly(draw, outer, fill=rgba("#4b5369"))
    pixel_line(draw, outer + [outer[0]], fill=rgba("#1b1e2a"))
    # Faces chanfradas da capa: luz à esquerda/topo, sombra à direita/base.
    pixel_line(draw, [iso_tile_point(0, 1), iso_tile_point(0, 0), iso_tile_point(1, 0)], fill=rgba("#8089a3"), width=2)
    pixel_line(draw, [iso_tile_point(1, 0), iso_tile_point(1, 1), iso_tile_point(0, 1)], fill=rgba("#2a2f40"), width=2)
    pixel_poly(draw, inner, fill=rgba("#3d4458"))
    pixel_line(draw, inner + [inner[0]], fill=rgba("#2a2f40"))
    pixel_line(draw, [iso_tile_point(0.16, 0.16), iso_tile_point(0.84, 0.16)], fill=rgba("#606981", 180))
    pixel_line(draw, [iso_tile_point(0.16, 0.16), iso_tile_point(0.16, 0.84)], fill=rgba("#6d7690", 180))

    # Junta/rachadura decorativa na laje.
    if rng.random() < 0.8:
        start = iso_tile_point(rng.uniform(0.3, 0.55), 0.18)
        mid = iso_tile_point(rng.uniform(0.45, 0.6), 0.42)
        end = iso_tile_point(rng.uniform(0.38, 0.7), rng.uniform(0.6, 0.82))
        pixel_line(draw, [start, mid, end], fill=rgba("#272c3c"))
    for _ in range(6):
        x, y = iso_tile_point(rng.uniform(0.2, 0.8), rng.uniform(0.2, 0.8))
        draw.point((round(x), round(y)), fill=rgba(rng.choice(["#535b72", "#343a4c", "#626b84"])))


def _arch_outline_points(side: str, center_s: float, half_width: float, top_t: float, bottom_t: float) -> list[tuple[float, float]]:
    """Contorno de um arco ogival simples em coordenadas da face."""
    points: list[tuple[float, float]] = []
    # Lado esquerdo (de baixo para cima), arco e lado direito (de cima para baixo).
    points.append(_face_point(side, center_s - half_width, bottom_t))
    points.append(_face_point(side, center_s - half_width, top_t + 0.16))
    steps = 7
    for i in range(steps + 1):
        angle = math.pi * (i / steps)
        # Arco levemente ogival: seno eleva o centro e suaviza a curva.
        s = center_s - math.cos(angle) * half_width
        t = top_t + 0.17 - math.sin(angle) ** 0.82 * 0.17
        points.append(_face_point(side, s, t))
    points.append(_face_point(side, center_s + half_width, bottom_t))
    return points


def _draw_arch_trim(draw: ImageDraw.ImageDraw, side: str, center_s: float, half_width: float, top_t: float, bottom_t: float, trim_hex: str, light_hex: str) -> None:
    outline = _arch_outline_points(side, center_s, half_width, top_t, bottom_t)
    pixel_poly(draw, outline, fill=rgba(trim_hex))
    pixel_line(draw, outline[:-1], fill=rgba(light_hex))
    # Aduelas (blocos do arco) marcadas por pequenos cortes.
    for fraction in (0.16, 0.34, 0.5, 0.66, 0.84):
        angle = math.pi * fraction
        s_in = center_s - math.cos(angle) * (half_width - 0.035)
        s_out = center_s - math.cos(angle) * (half_width + 0.015)
        t_center = top_t + 0.17 - math.sin(angle) ** 0.82 * 0.17
        t_in = t_center + 0.035
        t_out = t_center - 0.028
        pixel_line(draw, [_face_point(side, s_in, t_in), _face_point(side, s_out, t_out)], fill=rgba("#2a2e3e"))


def _draw_iron_gate(draw: ImageDraw.ImageDraw) -> None:
    side = "right"
    # Moldura de pedra e vão escuro.
    _draw_arch_trim(draw, side, 0.5, 0.36, 0.08, 1.0, "#5e6880", "#939db7")
    opening = _arch_outline_points(side, 0.5, 0.255, 0.20, 1.0)
    pixel_poly(draw, opening, fill=rgba("#10131d"))
    # Fundo do corredor atrás das grades.
    pixel_poly(draw, _face_polygon(side, 0.27, 0.34, 0.73, 1.0), fill=rgba("#171b28"))
    pixel_poly(draw, _face_polygon(side, 0.34, 0.52, 0.66, 1.0), fill=rgba("#0e1119"))
    # Grades verticais.
    for bar_s in (0.335, 0.445, 0.555, 0.665):
        top = 0.17 + abs(bar_s - 0.5) * 0.55
        pixel_line(draw, [_face_point(side, bar_s, top), _face_point(side, bar_s, 1.0)], fill=rgba("#1b1f2c"), width=2)
        pixel_line(draw, [_face_point(side, bar_s - 0.02, top + 0.02), _face_point(side, bar_s - 0.02, 0.99)], fill=rgba("#555f76"), width=1)
    # Travessas horizontais.
    for bar_t in (0.56, 0.83):
        pixel_line(draw, [_face_point(side, 0.25, bar_t), _face_point(side, 0.75, bar_t)], fill=rgba("#161a26"), width=2)
        pixel_line(draw, [_face_point(side, 0.26, bar_t - 0.025), _face_point(side, 0.74, bar_t - 0.025)], fill=rgba("#4b556b"))
    # Fechadura / argola central.
    x, y = _face_point(side, 0.5, 0.68)
    draw.rectangle((round(x) - 2, round(y) - 3, round(x) + 2, round(y) + 2), fill=rgba("#6b5a3e"), outline=rgba("#171923"))
    draw.point((round(x), round(y)), fill=rgba("#f0d07a"))
    # Pedra fundamental com entalhe.
    x, y = _face_point(side, 0.5, 0.065)
    pixel_poly(
        draw,
        [
            (x - 6, y - 2),
            (x + 6, y - 2),
            (x + 5, y + 6),
            (x - 5, y + 6),
        ],
        fill=rgba("#737d97"),
        outline=rgba("#282d3d"),
    )
    pixel_line(draw, [(x, y), (x, y + 4)], fill=rgba("#32384a"))


def _draw_portal(draw: ImageDraw.ImageDraw) -> None:
    side = "left"
    _draw_arch_trim(draw, side, 0.5, 0.37, 0.06, 1.0, "#5a637b", "#8f9ab5")
    opening = _arch_outline_points(side, 0.5, 0.26, 0.165, 1.0)
    pixel_poly(draw, opening, fill=rgba("#091019"))

    # Portal em faixas de energia (do azul profundo ao ciano).
    bands = [
        (0.26, 0.70, "#112a35"),
        (0.30, 0.34, "#154250"),
        (0.36, 0.38, "#1c5865"),
        (0.40, 0.62, "#1a4a58"),
        (0.48, 0.54, "#21707d"),
        (0.56, 0.60, "#2d8e97"),
    ]
    for start, end, hex_color in bands:
        pixel_poly(draw, _face_polygon(side, start, 0.30 + (start - 0.26) * 0.4, end, 0.985), fill=rgba(hex_color, 190))
    # Espiral / arco de energia.
    swirl = []
    cx, ct = 0.5, 0.61
    for i in range(18):
        angle = i * 0.55
        radius_s = 0.015 + i * 0.0105
        radius_t = 0.012 + i * 0.009
        s = cx + math.cos(angle) * radius_s
        t = ct + math.sin(angle) * radius_t
        swirl.append(_face_point(side, s, t))
    pixel_line(draw, swirl, fill=rgba("#6fd0d1"))
    pixel_line(draw, [pts for pts in swirl[:10]], fill=rgba("#c1f7f0"))

    # Runas ao redor do arco.
    rune_positions = [
        (0.33, 0.32), (0.39, 0.24), (0.46, 0.20), (0.54, 0.20), (0.61, 0.24), (0.67, 0.32),
        (0.30, 0.57), (0.70, 0.57), (0.30, 0.80), (0.70, 0.80), (0.38, 0.93), (0.62, 0.93),
    ]
    for index, (s, t) in enumerate(rune_positions):
        x, y = _face_point(side, s, t)
        x, y = round(x), round(y)
        color = rgba(MAGIC_PALE if index % 3 == 0 else MAGIC_LIGHT)
        draw.point((x, y), fill=color)
        draw.point((x + 1, y), fill=color)
        draw.point((x, y + 1), fill=color)
        if index % 2 == 0:
            draw.point((x, y - 1), fill=rgba(MAGIC_BASE))
            draw.point((x + 2, y + 1), fill=rgba(MAGIC_BASE))
    # Selo central: losango claro.
    x, y = _face_point(side, 0.5, 0.61)
    x, y = round(x), round(y)
    for dx, dy in [(0, -3), (1, -2), (2, -1), (3, 0), (2, 1), (1, 2), (0, 3), (-1, 2), (-2, 1), (-3, 0), (-2, -1), (-1, -2)]:
        draw.point((x + dx, y + dy), fill=rgba("#d6fbf5"))
    draw.point((x, y), fill=rgba("#ffffff"))


def make_wall_block(variant: int = 0, feature: str | None = None) -> Image.Image:
    """Cria um bloco de parede 64x88 (capa + faces esquerda e direita).

    ``feature`` pode ser ``"gate"`` (grade de ferro na face direita) ou
    ``"portal"`` (arco mágico na face esquerda).
    """
    rng = seeded_random(f"wall-{feature or variant}")
    image, draw = new_canvas(TILE_WIDTH, WALL_IMAGE_HEIGHT)

    # As faces são desenhadas primeiro; a capa cobre a emenda superior.
    _draw_wall_face(image, draw, "left", rng)
    _draw_wall_face(image, draw, "right", rng)
    if feature == "gate":
        _draw_iron_gate(draw)
    elif feature == "portal":
        _draw_portal(draw)
    _draw_wall_cap(draw, rng)

    # Silhueta externa para destacar o bloco contra o fundo.
    silhouette = [
        iso_tile_point(0.0, 0.0),
        iso_tile_point(1.0, 0.0),
        (TILE_WIDTH - 0.5, WALL_IMAGE_HEIGHT - 0.5),
        (HALF_TILE_WIDTH, WALL_IMAGE_HEIGHT - 0.5),
        (0.5, HALF_TILE_HEIGHT + WALL_HEIGHT),
    ]
    pixel_line(draw, [silhouette[0], silhouette[1]], fill=rgba("#141722"))
    pixel_line(draw, [silhouette[1], silhouette[2]], fill=rgba("#141722"))
    pixel_line(draw, [silhouette[2], silhouette[3]], fill=rgba("#121520"), width=2)
    pixel_line(draw, [silhouette[3], silhouette[4]], fill=rgba("#121520"), width=2)
    pixel_line(draw, [silhouette[4], silhouette[0]], fill=rgba("#141722"))
    return image


# ---------------------------------------------------------------------------
# DECALQUES DE PISO (64x32, não bloqueiam movimento)
# ---------------------------------------------------------------------------

def make_decal(kind: str) -> Image.Image:
    rng = seeded_random(f"decal-{kind}")
    image, draw = new_canvas(TILE_WIDTH, TILE_HEIGHT)

    if kind == "moss":
        clusters = [(0.18, 0.55), (0.42, 0.25), (0.62, 0.72), (0.8, 0.45), (0.5, 0.56)]
        for cu, cv in clusters:
            for _ in range(rng.randint(4, 8)):
                u = min(0.94, max(0.06, cu + rng.uniform(-0.09, 0.09)))
                v = min(0.94, max(0.06, cv + rng.uniform(-0.09, 0.09)))
                x, y = iso_tile_point(u, v)
                x, y = round(x), round(y)
                draw.point((x, y), fill=rgba(rng.choice(["#3f5f55", "#4f7767", "#5f8a74", "#33504a"])))
                if rng.random() < 0.35:
                    draw.point((x + 1, y), fill=rgba("#6f9a7f"))
                if rng.random() < 0.25:
                    draw.point((x, y + 1), fill=rgba("#2b453f"))
    elif kind == "crack":
        starts = [rng.uniform(0.15, 0.35), rng.uniform(0.2, 0.45)]
        points = []
        u, v = starts[0], starts[1]
        for _ in range(9):
            points.append(iso_tile_point(u, v))
            u = min(0.88, u + rng.uniform(0.05, 0.11))
            v = min(0.88, v + rng.uniform(-0.03, 0.08))
        pixel_line(draw, points, fill=rgba("#1a1d29"), width=1)
        pixel_line(draw, [(x + 1, y) for x, y in points[1:-1]], fill=rgba("#59617a", 150))
        branch_start = points[3]
        pixel_line(draw, [branch_start, (branch_start[0] + 5, branch_start[1] + 5), (branch_start[0] + 7, branch_start[1] + 9)], fill=rgba("#1a1d29"))
        for x, y in points[::2]:
            draw.point((round(x) - 2, round(y) - 1), fill=rgba("#59617a", 120))
    elif kind == "puddle":
        blob = [
            iso_tile_point(0.22, 0.45), iso_tile_point(0.34, 0.26), iso_tile_point(0.56, 0.23),
            iso_tile_point(0.74, 0.40), iso_tile_point(0.66, 0.64), iso_tile_point(0.44, 0.75),
            iso_tile_point(0.27, 0.63),
        ]
        pixel_poly(draw, blob, fill=rgba("#1c3140", 190))
        pixel_line(draw, [iso_tile_point(0.34, 0.40), iso_tile_point(0.48, 0.33), iso_tile_point(0.58, 0.34)], fill=rgba("#4c8196", 180))
        pixel_line(draw, [iso_tile_point(0.46, 0.62), iso_tile_point(0.56, 0.58)], fill=rgba("#2f566b", 170))
        for _ in range(5):
            x, y = iso_tile_point(rng.uniform(0.32, 0.68), rng.uniform(0.38, 0.64))
            draw.point((round(x), round(y)), fill=rgba("#7fb4c2", 120))
    elif kind == "rubble":
        for _ in range(8):
            u = rng.uniform(0.2, 0.8)
            v = rng.uniform(0.25, 0.78)
            x, y = iso_tile_point(u, v)
            x, y = round(x), round(y)
            w = rng.choice([2, 3, 3, 4])
            h = rng.choice([2, 2, 3])
            base = rng.choice(["#4a5167", "#3d4357", "#565e76"])
            draw.rectangle((x, y, x + w - 1, y + h - 1), fill=rgba(base), outline=rgba("#202433"))
            draw.point((x, y), fill=rgba("#7b849f"))
    elif kind == "bones":
        # Ossos e uma caveirinha estilizados.
        x, y = iso_tile_point(0.45, 0.5)
        x, y = round(x), round(y)
        pixel_line(draw, [(x - 8, y + 2), (x + 3, y - 2)], fill=rgba("#1b1d28"), width=3)
        pixel_line(draw, [(x - 8, y + 2), (x + 3, y - 2)], fill=rgba("#c8c2b3"), width=1)
        for bx, by in [(x - 9, y + 1), (x - 8, y + 3), (x + 3, y - 3), (x + 4, y - 1)]:
            draw.point((bx, by), fill=rgba("#e3ddce"))
        sx, sy = x + 7, y + 1
        draw.ellipse((sx - 4, sy - 3, sx + 4, sy + 3), fill=rgba("#d7d0c0"), outline=rgba("#1b1d28"))
        draw.point((sx - 2, sy - 1), fill=rgba("#23242e"))
        draw.point((sx + 1, sy - 1), fill=rgba("#23242e"))
        draw.point((sx, sy + 1), fill=rgba("#6c675d"))
        draw.point((sx - 1, sy + 3), fill=rgba("#d7d0c0"))
        draw.point((sx + 1, sy + 3), fill=rgba("#d7d0c0"))
    elif kind == "exit_sigil":
        # Círculo mágico isométrico no piso (marcador da saída).
        for radius, color, dash in [(0.34, "#56c5c8", False), (0.27, "#b6f5ee", True), (0.18, "#2d7a82", False)]:
            pts = []
            steps = 28
            for i in range(steps + 1):
                if dash and (i // 2) % 2 == 0:
                    continue
                angle = 2 * math.pi * i / steps
                pts.append(iso_tile_point(0.5 + math.cos(angle) * radius, 0.5 + math.sin(angle) * radius))
            for i in range(len(pts) - 1):
                pixel_line(draw, [pts[i], pts[i + 1]], fill=rgba(color, 220))
        # Estrela de quatro pontas.
        for a, b in [((0.5, 0.2), (0.5, 0.8)), ((0.24, 0.5), (0.76, 0.5))]:
            pixel_line(draw, [iso_tile_point(*a), iso_tile_point(*b)], fill=rgba("#b6f5ee", 190))
        cx, cy = iso_tile_point(0.5, 0.5)
        draw.rectangle((round(cx) - 1, round(cy) - 1, round(cx) + 1, round(cy) + 1), fill=rgba("#d6fbf5"))
    else:
        raise ValueError(f"Decalque desconhecido: {kind}")

    return image


# ---------------------------------------------------------------------------
# MARCADORES E CURSORES
# ---------------------------------------------------------------------------

def make_tile_cursor() -> Image.Image:
    image, draw = new_canvas(TILE_WIDTH, TILE_HEIGHT)
    outer = [(32, 2), (60, 16), (32, 29), (4, 16)]
    pixel_poly(draw, outer, fill=rgba("#f2d27a", 16))
    pixel_line(draw, outer + [outer[0]], fill=rgba("#2a2114", 200), width=4)
    pixel_line(draw, outer + [outer[0]], fill=rgba(GOLD_LIGHT, 235), width=2)
    # Cantos reforçados.
    for x, y in outer:
        draw.rectangle((x - 2, y - 1, x + 2, y + 1), fill=rgba(GOLD_PALE))
    return image


def make_target_marker() -> Image.Image:
    image, draw = new_canvas(TILE_WIDTH, TILE_HEIGHT)
    outer = [(32, 2), (60, 16), (32, 29), (4, 16)]
    inner = [(32, 8), (48, 16), (32, 23), (16, 16)]
    pixel_poly(draw, outer, fill=rgba(GOLD_LIGHT, 24))
    pixel_poly(draw, inner, fill=rgba(GOLD_PALE, 42))
    pixel_line(draw, outer + [outer[0]], fill=rgba("#2a2114", 220), width=4)
    pixel_line(draw, outer + [outer[0]], fill=rgba(GOLD_PALE, 255), width=2)
    pixel_line(draw, inner + [inner[0]], fill=rgba(GOLD_BASE, 255), width=2)
    for x, y in outer:
        draw.ellipse((x - 2, y - 2, x + 2, y + 2), fill=rgba(GOLD_PALE), outline=rgba("#2a2114"))
    return image


def make_path_dot() -> Image.Image:
    image, draw = new_canvas(10, 10)
    pixel = [(5, 0), (7, 2), (9, 5), (7, 7), (5, 9), (3, 7), (1, 5), (3, 2)]
    pixel_poly(draw, [(5, 1), (8, 5), (5, 8), (2, 5)], fill=rgba(GOLD_BASE), outline=rgba("#2a2114"))
    draw.point((4, 3), fill=rgba(GOLD_PALE))
    draw.point((5, 2), fill=rgba(GOLD_LIGHT))
    return image


def make_blocked_marker() -> Image.Image:
    image, draw = new_canvas(26, 26)
    # Losango vermelho com X.
    pixel_poly(draw, [(13, 1), (24, 13), (13, 24), (2, 13)], fill=rgba(DANGER_BASE, 44), outline=rgba(DANGER_LIGHT))
    pixel_line(draw, [(8, 8), (17, 17)], fill=rgba("#2a0d12"), width=5)
    pixel_line(draw, [(17, 8), (8, 17)], fill=rgba("#2a0d12"), width=5)
    pixel_line(draw, [(8, 8), (17, 17)], fill=rgba(DANGER_LIGHT), width=3)
    pixel_line(draw, [(17, 8), (8, 17)], fill=rgba(DANGER_LIGHT), width=3)
    draw.point((8, 8), fill=rgba("#fff0ea"))
    return image


def generate_tile_assets(assets_dir: Path) -> list[str]:
    generated: list[str] = []
    tiles_dir = assets_dir / "tiles"
    fx_dir = assets_dir / "fx"

    for variant in range(6):
        path = tiles_dir / f"floor_{variant}.png"
        save_png(make_floor_tile(variant), path)
        generated.append(str(path.relative_to(assets_dir.parent)))

    for variant in range(3):
        path = tiles_dir / f"wall_block_{variant}.png"
        save_png(make_wall_block(variant), path)
        generated.append(str(path.relative_to(assets_dir.parent)))

    for feature in ("gate", "portal"):
        path = tiles_dir / f"wall_{feature}.png"
        save_png(make_wall_block(0, feature), path)
        generated.append(str(path.relative_to(assets_dir.parent)))

    for kind in ("moss", "crack", "puddle", "rubble", "bones", "exit_sigil"):
        path = tiles_dir / f"decal_{kind}.png"
        save_png(make_decal(kind), path)
        generated.append(str(path.relative_to(assets_dir.parent)))

    for name, maker in (
        ("tile_cursor", make_tile_cursor),
        ("target_marker", make_target_marker),
        ("path_dot", make_path_dot),
        ("blocked_marker", make_blocked_marker),
    ):
        path = fx_dir / f"{name}.png"
        save_png(maker(), path)
        generated.append(str(path.relative_to(assets_dir.parent)))

    return generated
