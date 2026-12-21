"""Geração dos objetos de cenário: barril, caixote, pilares, mesa, tochas e brilhos."""

from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

from .common import (
    GOLD_BASE,
    GOLD_DARK,
    GOLD_LIGHT,
    IRON_BASE,
    IRON_DARK,
    IRON_LIGHT,
    IRON_PALE,
    MAGIC_BASE,
    MAGIC_DARK,
    MAGIC_LIGHT,
    MAGIC_PALE,
    OUTLINE,
    OUTLINE_SOFT,
    mix,
    STONE_BASE,
    STONE_DARK,
    STONE_HIGHLIGHT,
    STONE_LIGHT,
    STONE_MID,
    STONE_MORTAR,
    WOOD_BASE,
    WOOD_DARK,
    WOOD_DARKEST,
    WOOD_HIGHLIGHT,
    WOOD_LIGHT,
    WOOD_MID,
    new_canvas,
    pixel_line,
    pixel_poly,
    radial_glow,
    rgba,
    save_png,
    seeded_random,
    shade,
)

PROP_WIDTH = 64
PROP_HEIGHT = 96
PROP_BASELINE = 86  # linha de contato com o piso (origem Y = 86/96)


def _shadow(draw: ImageDraw.ImageDraw, cx: int = 32, cy: int = PROP_BASELINE, rx: int = 16, ry: int = 5, alpha: int = 126) -> None:
    draw.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=(9, 11, 19, alpha))


def make_barrel() -> Image.Image:
    rng = seeded_random("barrel")
    image, draw = new_canvas(PROP_WIDTH, PROP_HEIGHT)
    _shadow(draw, rx=16, ry=5)

    # Silhueta do corpo (barril bojado).
    body = [(20, 48), (44, 48), (49, 60), (48, 76), (43, 86), (21, 86), (16, 76), (15, 60)]
    pixel_poly(draw, body, fill=rgba(WOOD_BASE), outline=OUTLINE)

    # Gomos verticais com curvas suaves.
    stave_edges = [20, 25, 30, 35, 39, 44]
    for index, x_top in enumerate(stave_edges):
        offset = (x_top - 32) * 0.28
        points = [(x_top, 49), (x_top + offset, 61), (x_top + offset, 76), (x_top + (x_top - 32) * 0.16, 85)]
        colors = ["#573527", "#744b36", "#6b4532", "#7c523b", "#5f3c2c", "#4c2f24"]
        pixel_line(draw, points, fill=rgba(colors[index % len(colors)]))
    # Realce à esquerda e sombra à direita.
    pixel_line(draw, [(20, 51), (17, 61), (18, 76)], fill=rgba(WOOD_HIGHLIGHT))
    pixel_line(draw, [(18, 62), (19, 75)], fill=rgba("#c4956d"), width=1)
    pixel_line(draw, [(46, 52), (48, 62), (47, 77), (43, 85)], fill=rgba("#3a231c"))
    pixel_line(draw, [(37, 50), (41, 62), (41, 76), (39, 85)], fill=rgba("#452a20"))

    # Aros de ferro (superior e inferior) acompanhando a curvatura.
    for y_top, y_mid in ((55, 56), (73, 74)):
        hoop = [(17, y_top), (20, y_top + 2), (31, y_top + 4), (44, y_top + 2), (48, y_top), (49, y_top + 4), (45, y_top + 7), (31, y_top + 9), (19, y_top + 7), (16, y_top + 4)]
        # Ajusta a largura do aro conforme a altura do barril.
        if y_top > 70:
            hoop = [(16, y_top), (20, y_top + 2), (31, y_top + 4), (44, y_top + 2), (48, y_top), (48, y_top + 4), (43, y_top + 7), (31, y_top + 9), (21, y_top + 7), (17, y_top + 4)]
        pixel_poly(draw, hoop, fill=rgba(IRON_BASE), outline=rgba("#181b26"))
        pixel_line(draw, [(17, y_top + 2), (24, y_top + 5), (32, y_top + 6)], fill=rgba(IRON_LIGHT), width=1)
        pixel_line(draw, [(20, y_top + 8), (31, y_top + 10), (44, y_top + 7)], fill=rgba(IRON_DARK), width=1)
        for rx, ry in ((22, y_top + 5), (42, y_top + 4)):
            draw.point((rx, ry), fill=rgba(IRON_PALE))
            draw.point((rx, ry + 1), fill=rgba(IRON_DARK))

    # Tampa superior (elipse) com aro e madeira ao centro.
    draw.ellipse((18, 43, 46, 55), fill=rgba(IRON_BASE), outline=OUTLINE)
    draw.ellipse((20, 45, 44, 53), fill=rgba(WOOD_MID), outline=rgba("#342119"))
    pixel_line(draw, [(24, 46), (37, 46)], fill=rgba(WOOD_HIGHLIGHT))
    pixel_line(draw, [(23, 50), (39, 50)], fill=rgba("#573527"))
    pixel_line(draw, [(31, 45), (31, 53)], fill=rgba("#563527"))
    draw.point((26, 47), fill=rgba("#d0a47c"))
    # Brilho sutil na borda esquerda da tampa.
    pixel_line(draw, [(20, 47), (22, 45)], fill=rgba(IRON_PALE))
    return image


def make_crate() -> Image.Image:
    rng = seeded_random("crate")
    image, draw = new_canvas(PROP_WIDTH, PROP_HEIGHT)
    _shadow(draw, rx=20, ry=6, cy=87)

    # Vértices do cubo em perspectiva.
    top = (32, 45)
    right = (55, 57)
    bottom = (32, 69)
    left = (9, 57)
    height = 19
    left_bottom = (9, 57 + height)
    bottom_bottom = (32, 69 + height)
    right_bottom = (55, 57 + height)

    # Faces laterais.
    pixel_poly(draw, [left, bottom, bottom_bottom, left_bottom], fill=rgba("#654230"), outline=OUTLINE)
    pixel_poly(draw, [bottom, right, right_bottom, bottom_bottom], fill=rgba("#523528"), outline=OUTLINE)

    # Tábuas horizontais nas faces.
    for k in (0.34, 0.67):
        yl = left[1] + height * k
        yb = bottom[1] + height * k
        yr = right[1] + height * k
        pixel_line(draw, [(left[0] + 1, yl), (bottom[0], yb)], fill=rgba("#3c261e"))
        pixel_line(draw, [(bottom[0] + 1, yb), (right[0] - 1, yr)], fill=rgba("#34201a"))
    pixel_line(draw, [(10, 62), (10, 72)], fill=rgba(WOOD_HIGHLIGHT))
    pixel_line(draw, [(14, 65), (29, 73)], fill=rgba("#3c261e"))
    pixel_line(draw, [(35, 74), (52, 65)], fill=rgba("#2e1c17"))

    # Travessas diagonais (reforço de madeira) em cada face.
    pixel_line(draw, [(12, 72), (29, 62)], fill=rgba("#1f1617"), width=4)
    pixel_line(draw, [(12, 72), (29, 62)], fill=rgba(WOOD_LIGHT), width=2)
    pixel_line(draw, [(35, 62), (52, 72)], fill=rgba("#1f1617"), width=4)
    pixel_line(draw, [(35, 62), (52, 72)], fill=rgba(WOOD_MID), width=2)

    # Cantoneiras de ferro.
    for ox, oy in ((left[0], left[1]), (bottom[0], bottom[1]), (right[0], right[1])):
        if ox == bottom[0]:
            pixel_line(draw, [(bottom[0], bottom[1]), (bottom[0], bottom_bottom[1])], fill=rgba("#151823"), width=5)
            pixel_line(draw, [(bottom[0], bottom[1]), (bottom[0], bottom_bottom[1])], fill=rgba(IRON_BASE), width=3)
            for yy in range(bottom[1] + 3, bottom_bottom[1], 5):
                draw.point((bottom[0] - 1, yy), fill=rgba(IRON_PALE))
            continue
        face_dir = 1 if ox < 32 else -1
        edge_x = ox + (1 if ox < 32 else -1)
        pixel_line(draw, [(edge_x, oy + 1), (edge_x, oy + height)], fill=rgba("#151823"), width=4)
        pixel_line(draw, [(edge_x, oy + 1), (edge_x, oy + height)], fill=rgba(IRON_BASE), width=2)
    pixel_line(draw, [(left[0] + 1, left_bottom[1]), (bottom[0], bottom_bottom[1] - 1), (right[0] - 1, right_bottom[1])], fill=rgba("#131620"), width=3)
    pixel_line(draw, [(9, 59), (12, 60)], fill=rgba(IRON_LIGHT))

    # Tampa superior com tábuas.
    pixel_poly(draw, [top, right, bottom, left], fill=rgba("#80563d"), outline=OUTLINE)
    pixel_line(draw, [(10, 57), (32, 46), (54, 57)], fill=rgba(WOOD_HIGHLIGHT), width=1)
    for k in (0.25, 0.5, 0.75):
        # Linhas paralelas à aresta esquerda->topo.
        p1 = (left[0] + (top[0] - left[0]) * k, left[1] + (top[1] - left[1]) * k)
        p2 = (bottom[0] + (right[0] - bottom[0]) * k, bottom[1] + (right[1] - bottom[1]) * k)
        pixel_line(draw, [p1, p2], fill=rgba("#58392a"))
    pixel_line(draw, [(32, 48), (32, 67)], fill=rgba("#5d3c2b"))
    for _ in range(8):
        x = rng.randint(14, 50)
        y = rng.randint(52, 64)
        if image.getpixel((x, y))[3] > 0 and image.getpixel((x, y))[0] > 75:
            draw.point((x, y), fill=rgba(rng.choice(["#91664a", "#6c4833", "#a67958"])))
    return image


def _draw_iso_block(draw: ImageDraw.ImageDraw, cx: int, top_y: int, half_w: int, half_h: int, height: int, top_color: str, left_color: str, right_color: str, outline=OUTLINE) -> None:
    """Bloco isométrico simples (usado em bases e capitéis)."""
    top = (cx, top_y - half_h)
    right = (cx + half_w, top_y)
    bottom = (cx, top_y + half_h)
    left = (cx - half_w, top_y)
    lb = (left[0], left[1] + height)
    bb = (bottom[0], bottom[1] + height)
    rb = (right[0], right[1] + height)
    pixel_poly(draw, [left, bottom, bb, lb], fill=rgba(left_color), outline=outline)
    pixel_poly(draw, [bottom, right, rb, bb], fill=rgba(right_color), outline=outline)
    pixel_poly(draw, [top, right, bottom, left], fill=rgba(top_color), outline=outline)
    pixel_line(draw, [left, top, right], fill=rgba(STONE_HIGHLIGHT, 210))


def make_pillar(broken: bool = False) -> Image.Image:
    rng = seeded_random("pillar-broken" if broken else "pillar")
    image, draw = new_canvas(PROP_WIDTH, PROP_HEIGHT)
    _shadow(draw, rx=19, ry=6, cy=86)

    # Base / plinto.
    _draw_iso_block(draw, 32, 76, 20, 8, 8, "#58607a", "#4a5268", "#353b4e")
    pixel_line(draw, [(13, 82), (31, 90)], fill=rgba("#252a39"))
    pixel_line(draw, [(33, 90), (51, 81)], fill=rgba("#1d2130"))

    shaft_top = 50 if broken else 30
    # Fuste com flutuações e sulcos.
    shaft = [(23, shaft_top), (41, shaft_top), (42, 53), (41, 73), (38, 80), (26, 80), (23, 73), (22, 53)]
    if broken:
        shaft = [(23, 46), (27, 52), (31, 45), (35, 51), (39, 44), (41, 50), (42, 58), (41, 73), (38, 80), (26, 80), (23, 73), (22, 58)]
    pixel_poly(draw, shaft, fill=rgba("#454c62"), outline=OUTLINE)
    # Realces e sombras verticais.
    pixel_line(draw, [(25, shaft_top + 3), (24, 58), (25, 73)], fill=rgba("#77819c"))
    pixel_line(draw, [(27, shaft_top + 2), (26, 60), (27, 75)], fill=rgba(STONE_LIGHT))
    pixel_line(draw, [(32, max(shaft_top, 47) + 2), (32, 79)], fill=rgba("#343a4d"))
    pixel_line(draw, [(36, max(shaft_top, 47) + 2), (36, 79)], fill=rgba("#303648"))
    pixel_line(draw, [(39, shaft_top + 3), (40, 58), (38, 73)], fill=rgba("#2a2f40"))
    pixel_line(draw, [(28, 57), (38, 59)], fill=rgba("#2d3243"))
    pixel_line(draw, [(28, 70), (38, 72)], fill=rgba("#2d3243"))
    # Lasquinhas.
    for _ in range(6):
        x = rng.randint(25, 39)
        y = rng.randint(max(shaft_top + 5, 48), 74)
        draw.point((x, y), fill=rgba(rng.choice(["#6b748e", "#33394b", "#56607a"])))

    if broken:
        # Topo quebrado com entulho na base.
        for bx, by, bw, bh in ((18, 82, 6, 4), (40, 84, 5, 4), (25, 86, 5, 3), (36, 87, 4, 3)):
            draw.rectangle((bx, by, bx + bw, by + bh), fill=rgba("#4d556b"), outline=OUTLINE)
            draw.point((bx + 1, by + 1), fill=rgba(STONE_HIGHLIGHT))
    else:
        # Capitel.
        _draw_iso_block(draw, 32, 22, 20, 8, 7, "#5b637c", "#4e566d", "#373d50")
        pixel_line(draw, [(13, 26), (31, 34)], fill=rgba("#747e99"))
        pixel_line(draw, [(17, 30), (31, 37)], fill=rgba("#2a2f40"))
        # Pequeno losango esculpido na face frontal.
        cx, cy = 32, 24
        pixel_poly(draw, [(cx, cy - 3), (cx + 3, cy), (cx, cy + 3), (cx - 3, cy)], fill=rgba("#7e88a3"), outline=rgba("#33384a"))
    return image


def make_table() -> Image.Image:
    """Mesa de madeira com 2 células de comprimento (imagem 160x112, âncora em 64,64)."""
    rng = seeded_random("table")
    width, height = 160, 112
    image, draw = new_canvas(width, height)

    # Sombra no piso.
    draw.ellipse((31, 86, 130, 109), fill=(9, 11, 19, 118))

    # Vértices da tampa (já em coordenadas da imagem).
    a = (57.6, 46.4)   # fundo/esquerda
    b = (131.2, 83.2)  # direita
    c = (102.4, 97.6)  # frente
    d = (28.8, 60.8)   # esquerda
    thickness = 8

    # Pernas (desenhadas antes da tampa).
    legs = [
        (65.6, 56.4, 65.6, 98),
        (123.2, 82.6, 123.2, 103),
        (37.8, 69.0, 37.8, 104),
        (96.4, 92.0, 96.4, 110),
    ]
    for index, (x, y_top, _, y_bottom) in enumerate(legs):
        top_w = 3 if index >= 2 else 2
        color = "#3f281f" if index < 2 else "#5a3a2a"
        edge = "#2a1a16" if index < 2 else "#3a241c"
        pixel_line(draw, [(x, y_top), (x, y_bottom)], fill=rgba(edge), width=top_w * 2 + 2)
        pixel_line(draw, [(x, y_top), (x, y_bottom)], fill=rgba(color), width=top_w * 2)
        pixel_line(draw, [(x - top_w + 1, y_top + 2), (x - top_w + 1, y_bottom - 3)], fill=rgba("#7a533c" if index >= 2 else "#57392c"))
        # Sapata.
        draw.rectangle((round(x) - top_w - 1, round(y_bottom) - 2, round(x) + top_w + 1, round(y_bottom) + 1), fill=rgba("#2f1e19"), outline=OUTLINE)
    # Travessa central entre as pernas.
    pixel_line(draw, [(66, 89), (96, 104)], fill=rgba("#2e1d18"), width=5)
    pixel_line(draw, [(66, 89), (96, 104)], fill=rgba("#4d3126"), width=2)
    pixel_line(draw, [(38, 92), (65, 92)], fill=rgba("#2e1d18"), width=4)
    pixel_line(draw, [(38, 92), (65, 92)], fill=rgba("#3e2820"), width=2)

    # Espessura da tampa (faces frontal-esquerda e frontal-direita).
    d_low = (d[0], d[1] + thickness)
    c_low = (c[0], c[1] + thickness)
    b_low = (b[0], b[1] + thickness)
    pixel_poly(draw, [d, c, c_low, d_low], fill=rgba("#5d3d2d"), outline=OUTLINE)
    pixel_poly(draw, [c, b, b_low, c_low], fill=rgba("#452d23"), outline=OUTLINE)
    pixel_line(draw, [(d[0] + 2, d[1] + 2), (c[0] - 2, c[1] + 1)], fill=rgba("#8a5e43"))
    pixel_line(draw, [(d[0] + 2, d[1] + 5), (c[0] - 2, c[1] + 5)], fill=rgba("#6f4a35"))
    pixel_line(draw, [(c[0] + 3, c[1] + 3), (b[0] - 2, b[1] + 1)], fill=rgba("#5a3a2b"))
    pixel_line(draw, [(d[0] + 1, d[1] + 8), (c[0], c[1] + 8), (b[0] - 1, b[1] + 8)], fill=rgba("#221614"), width=1)

    # Tampo.
    pixel_poly(draw, [a, b, c, d], fill=rgba(WOOD_BASE), outline=OUTLINE)
    pixel_poly(draw, [(a[0] + 3, a[1] + 3), (b[0] - 4, b[1] - 1), (c[0] - 1, c[1] - 3), (d[0] + 3, d[1] - 1)], fill=rgba(WOOD_MID))
    # Tábuas ao longo do comprimento (A->B / D->C).
    plank_count = 5
    for i in range(1, plank_count):
        k = i / plank_count
        p1 = (a[0] + (d[0] - a[0]) * k, a[1] + (d[1] - a[1]) * k)
        p2 = (b[0] + (c[0] - b[0]) * k, b[1] + (c[1] - b[1]) * k)
        pixel_line(draw, [p1, p2], fill=rgba("#4a2f24"))
        pixel_line(draw, [(p1[0], p1[1] + 1), (p2[0], p2[1] + 1)], fill=rgba("#8f6448", 170))
    # Realces das bordas.
    pixel_line(draw, [d, a, b], fill=rgba(WOOD_HIGHLIGHT))
    pixel_line(draw, [(d[0] + 3, d[1] + 1), (a[0] + 4, a[1] + 3), (b[0] - 5, b[1] - 1)], fill=rgba("#b98a64", 180))
    pixel_line(draw, [d, c, b], fill=rgba("#2f1e19"))

    # Veios da madeira, nós e lascas.
    for _ in range(46):
        px = rng.uniform(34, 126)
        py = rng.uniform(52, 93)
        # Confere se o pixel está dentro do trapézio aproximado do tampo.
        if py < 50 + (px - 30) * 0.25 or py > 78 + (px - 30) * 0.27:
            continue
        if image.getpixel((round(px), round(py)))[:3] in ((125, 84, 59), (111, 74, 52)):
            draw.point((round(px), round(py)), fill=rgba(rng.choice(["#5a3a2a", "#966b4e", "#a47756", "#4b3025"])))
    # Nó de madeira.
    draw.ellipse((88, 70, 96, 75), outline=rgba("#452b21"), fill=rgba("#6c4936"))
    draw.point((92, 72), fill=rgba("#3a241c"))
    # Um pequeno canto de luz na borda frontal.
    pixel_line(draw, [(c[0] - 24, c[1] - 4), (c[0] - 8, c[1] - 5)], fill=rgba("#c69a72"))
    return image


def _make_flame_frame(frame: int) -> Image.Image:
    """Um quadro 12x18 de chama pixel art (4 variações)."""
    image, draw = new_canvas(12, 18)
    # Perfis por quadro: (deslocamento horizontal do topo, altura da chama, balanço).
    lean = [0, 1, 0, -1][frame]
    height_boost = [0, 1, -1, 0][frame]
    rows = 15 + height_boost
    outer, middle, inner, core = [], [], [], []
    for i in range(rows):
        # i=0 é o topo; i=rows-1 é a base.
        t = i / max(1, rows - 1)
        half = max(0.5, (t ** 0.72) * 4.4)
        if t < 0.2:
            half = 0.5 + t * 4
        wobble = math.sin(t * math.pi * 1.4 + frame * 1.3) * (1 - t) * 1.6
        cx = 6 + lean * (1 - t) + wobble
        y = 17 - i
        outer.append((cx, y, half))
    for cx, y, half in outer:
        left = round(cx - half)
        right = round(cx + half)
        draw.line((left, y, right, y), fill=rgba("#b93f25"))
        if right - left >= 2:
            draw.line((left + 1, y, right - 1, y), fill=rgba("#e2622b"))
        if right - left >= 3:
            draw.line((left + 1, y, right - 2, y), fill=rgba("#f18d2e"))
    # Núcleo amarelo deslocado para baixo.
    for cx, y, half in outer:
        if y <= 12:
            continue
        inner_half = max(0.0, half - 1.7)
        if inner_half < 0.5:
            continue
        left = round(cx - inner_half)
        right = round(cx + inner_half)
        draw.line((left, y, right, y), fill=rgba("#ffd35a"))
        if y >= 14:
            draw.point((round(cx), y), fill=rgba("#fff4c2"))
            if right - left >= 2:
                draw.line((left + 1, y, right - 1, y), fill=rgba("#fff4c2"))
    # Pequenas fagulhas ocasionais.
    if frame == 1:
        draw.point((3, 1), fill=rgba("#ffd35a"))
    elif frame == 3:
        draw.point((9, 2), fill=rgba("#f18d2e"))
    return image


def make_torch_flame_sheet() -> Image.Image:
    frame_w, frame_h, frames = 12, 18, 4
    sheet = Image.new("RGBA", (frame_w * frames, frame_h), (0, 0, 0, 0))
    for i in range(frames):
        sheet.paste(_make_flame_frame(i), (i * frame_w, 0))
    return sheet


def make_torch_sconce() -> Image.Image:
    rng = seeded_random("sconce")
    image, draw = new_canvas(16, 24)
    # Suporte de ferro em forma de taça.
    cup = [(3, 8), (12, 8), (11, 14), (8, 16), (7, 16), (4, 14)]
    pixel_poly(draw, cup, fill=rgba(IRON_DARK), outline=OUTLINE)
    pixel_line(draw, [(4, 9), (8, 11), (11, 9)], fill=rgba(IRON_LIGHT))
    pixel_line(draw, [(5, 13), (8, 14), (10, 13)], fill=rgba("#171a24"))
    draw.point((5, 10), fill=rgba(IRON_PALE))
    # Haste de madeira.
    pixel_line(draw, [(7, 14), (7, 23)], fill=rgba(OUTLINE), width=5)
    pixel_line(draw, [(7, 14), (7, 23)], fill=rgba(WOOD_DARK), width=3)
    pixel_line(draw, [(6, 16), (6, 22)], fill=rgba(WOOD_LIGHT))
    pixel_line(draw, [(4, 19), (10, 19)], fill=rgba(IRON_BASE), width=2)
    pixel_line(draw, [(5, 18), (9, 18)], fill=rgba(IRON_PALE))
    draw.point((11, 21), fill=rgba(IRON_DARK))
    draw.point((11, 20), fill=rgba(IRON_LIGHT))
    return image


def make_torch_glow() -> Image.Image:
    return radial_glow(112, 64, "#ffb04a", pixel_size=2, max_alpha=170)


def make_portal_glow() -> Image.Image:
    return radial_glow(80, 48, "#49c7cc", pixel_size=2, max_alpha=160)


def make_dust_speck() -> Image.Image:
    image, draw = new_canvas(3, 3)
    draw.point((1, 1), fill=(255, 238, 200, 255))
    draw.point((0, 1), fill=(255, 238, 200, 120))
    draw.point((2, 1), fill=(255, 238, 200, 120))
    draw.point((1, 0), fill=(255, 238, 200, 120))
    draw.point((1, 2), fill=(255, 238, 200, 120))
    return image


def make_abyss_background() -> Image.Image:
    """Textura de fundo 128x128, periódica (pode ser repetida sem emendas)."""
    size = 128
    image = Image.new("RGBA", (size, size), (7, 9, 17, 255))
    pixels = image.load()
    tau = 2 * math.pi
    for y in range(size):
        for x in range(size):
            nx = x / size
            ny = y / size
            wave = (
                0.42
                + 0.20 * math.sin(tau * (2 * nx + ny))
                + 0.16 * math.sin(tau * (3 * ny - nx))
                + 0.10 * math.sin(tau * (4 * nx + 4 * ny) + 1.3)
                + 0.06 * math.sin(tau * (7 * nx - 5 * ny) + 0.4)
            )
            # Dithering ordenado para dar textura de pixel art sem degradê liso.
            bayer = ((x & 1) * 2 + (y & 1)) / 4
            level = round((wave + (bayer - 0.375) * 0.08) * 9) / 9
            level = max(0.0, min(1.0, level))
            color = mix("#06080f", "#121629", level)
            pixels[x, y] = (color[0], color[1], color[2], 255)

    rng = seeded_random("abyss-bg")
    draw = ImageDraw.Draw(image)
    # Grãos claros e escuros esparsos (também periódicos por construção).
    for _ in range(46):
        x = rng.randrange(size)
        y = rng.randrange(size)
        draw.point((x, y), fill=rgba(rng.choice(["#1a2036", "#151a2d", "#0b0e19", "#1f2740"]), 170))
    for _ in range(7):
        x = rng.randrange(size)
        y = rng.randrange(size)
        draw.point((x, y), fill=rgba("#3a4663", 90))
        draw.point(((x + 1) % size, y), fill=rgba("#242c42", 80))
    return image


def generate_prop_assets(assets_dir: Path) -> list[str]:
    generated: list[str] = []
    objects_dir = assets_dir / "objects"
    fx_dir = assets_dir / "fx"

    for name, maker in (
        ("barrel", make_barrel),
        ("crate", make_crate),
        ("pillar", lambda: make_pillar(False)),
        ("pillar_broken", lambda: make_pillar(True)),
        ("table", make_table),
        ("torch_sconce", make_torch_sconce),
    ):
        path = objects_dir / f"{name}.png"
        save_png(maker(), path)
        generated.append(str(path.relative_to(assets_dir.parent)))

    for name, maker in (
        ("torch_flame", make_torch_flame_sheet),
        ("torch_glow", make_torch_glow),
        ("portal_glow", make_portal_glow),
        ("dust_speck", make_dust_speck),
        ("bg_abyss", make_abyss_background),
    ):
        path = fx_dir / f"{name}.png"
        save_png(maker(), path)
        generated.append(str(path.relative_to(assets_dir.parent)))

    return generated
