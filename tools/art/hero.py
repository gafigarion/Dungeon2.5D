"""Geração procedural do spritesheet do herói (pixel art original).

Layout dos arquivos (um por estado):
- hero_idle.png   : 4 colunas (quadros) x 4 linhas (direções), 64x80 por quadro.
- hero_walk.png   : 6 colunas (quadros) x 4 linhas (direções), 64x80 por quadro.
- hero_attack.png : 4 colunas (quadros) x 4 linhas (direções), 64x80 por quadro.

Ordem das linhas: sudeste (frente/direita), sudoeste (frente/esquerda),
nordeste (costas/direita), noroeste (costas/esquerda).
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

from .common import (
    GOLD_BASE,
    GOLD_DARK,
    GOLD_LIGHT,
    GOLD_PALE,
    HALF_TILE_HEIGHT,
    HALF_TILE_WIDTH,
    OUTLINE,
    new_canvas,
    pixel_line,
    pixel_poly,
    save_png,
)

FRAME_WIDTH = 64
FRAME_HEIGHT = 80
FOOT_BASELINE = 73
ORIGIN_Y = 74 / FRAME_HEIGHT

# Paleta do protagonista (inspirada na referência: túnica magenta, dourado, cabelo loiro).
SKIN = "#e7b38b"
SKIN_LIGHT = "#f6d0a8"
SKIN_SHADOW = "#c48964"
SKIN_DEEP = "#996049"

HAIR = "#d39a35"
HAIR_LIGHT = "#f2c75c"
HAIR_MID = "#b67d2d"
HAIR_DARK = "#7e5220"

TUNIC = "#8e2f7c"
TUNIC_LIGHT = "#b5489f"
TUNIC_MID = "#7a276c"
TUNIC_SHADOW = "#60205a"
TUNIC_DARK = "#42143f"

LEATHER = "#5b3928"
LEATHER_LIGHT = "#80533a"
LEATHER_DARK = "#3a241c"

PANTS = "#353e59"
PANTS_LIGHT = "#4a5677"
PANTS_SHADOW = "#252c45"

BOOT = "#6a422e"
BOOT_LIGHT = "#8e5a3d"
BOOT_DARK = "#41261d"

STEEL = "#a9b5c9"
STEEL_LIGHT = "#e4ebf5"
STEEL_MID = "#7b889f"
STEEL_DARK = "#4b556c"
STEEL_DEEP = "#2e3547"

SHADOW = (8, 10, 18, 118)

# Direções na ordem das linhas do spritesheet.
HERO_DIRECTIONS = ("se", "sw", "ne", "nw")


def _upper_offset(mode: str, index: int) -> tuple[int, int]:
    """Deslocamento (dx, dy) da parte superior do corpo para o quadro atual."""
    if mode == "idle":
        breathe = [0, -1, -1, 0][index % 4]
        return 0, breathe
    theta = 2 * math.pi * index / 6
    bob = -1 if index in (1, 2, 4, 5) else 0
    sway = round(math.sin(theta) * 1.4)
    return sway, bob


def _sword_arm_pose(mode: str, index: int) -> tuple[int, int]:
    if mode == "idle":
        return 0, 0
    theta = 2 * math.pi * index / 6
    return round(math.cos(theta) * 1.2), -1 if index in (1, 2, 4, 5) else 0


def _free_arm_pose(mode: str, index: int) -> tuple[int, int]:
    if mode == "idle":
        return 0, 0
    theta = 2 * math.pi * index / 6
    return round(-math.cos(theta) * 2.0), -1 if index in (1, 2, 4, 5) else 0


def _leg_pose(mode: str, index: int) -> tuple[tuple[int, int], tuple[int, int]]:
    """Retorna ((dx, lift) da perna A (direita), (dx, lift) da perna B (esquerda))."""
    theta = 2 * math.pi * index / 6
    if mode == "idle":
        return (0, 0), (0, 0)
    a_dx = round(math.cos(theta) * 3.0)
    a_lift = max(0, round(-math.sin(theta) * 2.2))
    b_dx = round(-math.cos(theta) * 3.0)
    b_lift = max(0, round(math.sin(theta) * 2.2))
    return (a_dx, a_lift), (b_dx, b_lift)


# ---------------------------------------------------------------------------
# Partes do personagem
# ---------------------------------------------------------------------------

def _draw_leg(draw: ImageDraw.ImageDraw, hip_x: int, dx: int, lift: int, front_leg: bool, back_view: bool) -> None:
    lx = hip_x + dx
    bottom = FOOT_BASELINE - lift
    pants = PANTS if front_leg else PANTS_SHADOW
    pants_hi = PANTS_LIGHT if front_leg else "#3a4663"
    boot = BOOT if front_leg else BOOT_DARK
    boot_hi = BOOT_LIGHT if front_leg else "#6b452f"

    # Perna (calça).
    leg_poly = [(hip_x - 4, 50), (hip_x + 4, 50), (lx + 3, 67 - lift), (lx - 3, 67 - lift)]
    pixel_poly(draw, leg_poly, fill=pants, outline=OUTLINE)
    pixel_line(draw, [(hip_x - 2, 54), (lx - 2, 64 - lift)], fill=pants_hi)

    # Bota: cano + pé apontando para a direção encarada.
    cuff_y = 63 - lift
    shaft = [(lx - 4, cuff_y), (lx + 4, cuff_y), (lx + 4, 69 - lift), (lx - 4, 69 - lift)]
    pixel_poly(draw, shaft, fill=boot, outline=OUTLINE)
    if back_view:
        foot = [(lx - 4, 69 - lift), (lx + 4, 69 - lift), (lx + 5, bottom - 1), (lx - 4, bottom)]
    else:
        foot = [
            (lx - 4, 69 - lift),
            (lx + 4, 69 - lift),
            (lx + 7, 70 - lift),
            (lx + 7, bottom),
            (lx - 4, bottom),
        ]
    pixel_poly(draw, foot, fill=boot, outline=OUTLINE)
    # Brilho e sola.
    pixel_line(draw, [(lx - 2, cuff_y + 2), (lx - 2, 68 - lift)], fill=boot_hi)
    pixel_line(draw, [(lx - 3, bottom), (lx + 5, bottom)], fill=rgba_local("#2a1814"))
    # Cuff da bota com detalhe dourado.
    pixel_line(draw, [(lx - 4, cuff_y + 1), (lx + 4, cuff_y + 1)], fill=rgba_local(GOLD_BASE))
    pixel_line(draw, [(lx - 4, cuff_y + 2), (lx + 4, cuff_y + 2)], fill=rgba_local(GOLD_DARK))


def rgba_local(color: str | tuple, alpha: int = 255) -> tuple[int, int, int, int]:
    if isinstance(color, tuple):
        if len(color) == 3:
            return (color[0], color[1], color[2], alpha)
        return color
    value = color.lstrip("#")
    return (int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16), alpha)


def _draw_arm(draw: ImageDraw.ImageDraw, points: list[tuple[float, float]], cuffs: tuple[tuple[float, float], tuple[float, float]], hand_center: tuple[float, float], darker: bool = False) -> None:
    """Braço estilizado: manga, cuff dourado e mão."""
    sleeve = TUNIC_SHADOW if darker else TUNIC
    sleeve_hi = "#7a2b70" if darker else TUNIC_LIGHT
    sx, sy = points[0]
    ex, ey = points[1]
    wx, wy = points[2]

    # Manga (contorno + preenchimento).
    pixel_line(draw, [(sx, sy), (ex, ey), (wx, wy)], fill=OUTLINE, width=8)
    pixel_line(draw, [(sx, sy), (ex, ey), (wx, wy)], fill=rgba_local(sleeve), width=6)
    pixel_line(draw, [(sx - 1, sy + 1), (ex - 1, ey), (ex + 0.5, ey + 1)], fill=rgba_local(sleeve_hi))
    # Ombreira / dobra da manga.
    draw.point((round(ex), round(ey)), fill=rgba_local(TUNIC_DARK))
    draw.point((round(ex) + 1, round(ey) + 1), fill=rgba_local(TUNIC_DARK))

    # Cuff (punho) na direção do antebraço.
    (cx1, cy1), (cx2, cy2) = cuffs
    pixel_line(draw, [(cx1, cy1), (cx2, cy2)], fill=OUTLINE, width=4)
    pixel_line(draw, [(cx1, cy1), (cx2, cy2)], fill=rgba_local(GOLD_BASE), width=2)
    draw.point((round((cx1 + cx2) / 2), round((cy1 + cy2) / 2) - 1), fill=rgba_local(GOLD_PALE))

    # Mão.
    hx, hy = hand_center
    draw.ellipse((hx - 3, hy - 3, hx + 3, hy + 3), fill=rgba_local(SKIN), outline=OUTLINE)
    draw.point((round(hx) - 1, round(hy) - 1), fill=rgba_local(SKIN_LIGHT))
    draw.point((round(hx) + 1, round(hy) + 1), fill=rgba_local(SKIN_SHADOW))


def _draw_sword(draw: ImageDraw.ImageDraw, hx: int, hy: int) -> None:
    """Desenha a espada apoiada na mão direita, com a lâmina voltada para baixo/direita."""
    # Lâmina.
    blade = [
        (hx - 3, hy + 5),
        (hx + 1, hy + 4),
        (hx + 8, hy + 20),
        (hx + 6, hy + 25),
        (hx + 2, hy + 22),
        (hx - 4, hy + 8),
    ]
    pixel_poly(draw, blade, fill=rgba_local(STEEL), outline=OUTLINE)
    pixel_line(draw, [(hx - 2, hy + 8), (hx + 4, hy + 21)], fill=rgba_local(STEEL_LIGHT))
    pixel_line(draw, [(hx, hy + 8), (hx + 6, hy + 21)], fill=rgba_local(STEEL_DARK))
    pixel_line(draw, [(hx + 5, hy + 21), (hx + 6, hy + 23)], fill=rgba_local(STEEL_DEEP))
    draw.point((hx + 6, hy + 22), fill=rgba_local(STEEL_LIGHT))

    # Guarda (cruzeta).
    pixel_line(draw, [(hx - 6, hy + 2), (hx + 5, hy + 5)], fill=OUTLINE, width=5)
    pixel_line(draw, [(hx - 5, hy + 3), (hx + 4, hy + 5)], fill=rgba_local(GOLD_BASE), width=3)
    pixel_line(draw, [(hx - 4, hy + 2), (hx + 3, hy + 4)], fill=rgba_local(GOLD_LIGHT))

    # Cabo e pomo.
    pixel_line(draw, [(hx - 2, hy - 2), (hx + 1, hy + 3)], fill=OUTLINE, width=4)
    pixel_line(draw, [(hx - 2, hy - 2), (hx + 1, hy + 3)], fill=rgba_local(LEATHER_DARK), width=2)
    draw.ellipse((hx - 5, hy - 6, hx, hy - 1), fill=rgba_local(GOLD_BASE), outline=OUTLINE)
    draw.point((hx - 4, hy - 5), fill=rgba_local(GOLD_PALE))

    # Mão fechada sobre o cabo.
    draw.ellipse((hx - 3, hy - 3, hx + 3, hy + 3), fill=rgba_local(SKIN), outline=OUTLINE)
    draw.point((hx - 1, hy - 2), fill=rgba_local(SKIN_LIGHT))
    pixel_line(draw, [(hx - 1, hy), (hx + 2, hy + 1)], fill=rgba_local(SKIN_SHADOW))
    draw.point((hx + 1, hy - 1), fill=rgba_local(SKIN))


def _draw_tunic_front(draw: ImageDraw.ImageDraw, bob: int, sway: int) -> None:
    def y(value: int) -> int:
        return value + bob

    # Contorno do tronco + saia da túnica.
    body = [
        (23, y(35)), (28, y(32)), (36, y(32)), (41, y(35)), (43, y(41)),
        (41, y(46)), (45 + sway, y(54)), (41 + sway, y(57)), (23 + sway, y(57)),
        (19 + sway, y(54)), (23, y(46)), (21, y(41)),
    ]
    pixel_poly(draw, body, fill=rgba_local(TUNIC), outline=OUTLINE)

    # Sombreamento das laterais e dobras.
    pixel_line(draw, [(24, y(36)), (22, y(42)), (24, y(46))], fill=rgba_local(TUNIC_LIGHT))
    pixel_line(draw, [(26, y(36)), (25, y(43))], fill=rgba_local(TUNIC_LIGHT))
    pixel_line(draw, [(40, y(36)), (42, y(42)), (40, y(46))], fill=rgba_local(TUNIC_SHADOW))
    pixel_line(draw, [(41, y(47)), (43 + sway, y(54)), (41 + sway, y(56))], fill=rgba_local(TUNIC_SHADOW))
    pixel_line(draw, [(38, y(48)), (40 + sway, y(56))], fill=rgba_local(TUNIC_MID))
    pixel_line(draw, [(27, y(48)), (25 + sway, y(55))], fill=rgba_local(TUNIC_MID))
    pixel_line(draw, [(35, y(49)), (35 + sway, y(56))], fill=rgba_local(TUNIC_SHADOW))
    # Pequenos vincos claros.
    pixel_line(draw, [(25, y(48)), (23 + sway, y(53))], fill=rgba_local(TUNIC_LIGHT))
    pixel_line(draw, [(29, y(52)), (28 + sway, y(55))], fill=rgba_local(TUNIC_MID))

    # Aberturas laterais da saia.
    pixel_line(draw, [(24, y(51)), (23 + sway, y(55))], fill=rgba_local(TUNIC_DARK))
    pixel_line(draw, [(40, y(51)), (41 + sway, y(55))], fill=rgba_local(TUNIC_DARK))

    # Barra dourada da saia.
    hem = [(19 + sway, y(54)), (23 + sway, y(56)), (32 + sway, y(57)), (41 + sway, y(56)), (45 + sway, y(54))]
    pixel_line(draw, hem, fill=rgba_local(GOLD_DARK), width=4)
    pixel_line(draw, [(x, yy - 1) for x, yy in hem], fill=rgba_local(GOLD_BASE), width=2)
    pixel_line(draw, [(x, yy - 2) for x, yy in hem[1:-1]], fill=rgba_local(GOLD_LIGHT), width=1)

    # Faixa central dourada (frente).
    center_x_top = 32
    center_x_bottom = 32 + sway
    pixel_line(draw, [(center_x_top, y(37)), (center_x_bottom, y(55))], fill=rgba_local(GOLD_DARK), width=4)
    pixel_line(draw, [(center_x_top, y(37)), (center_x_bottom, y(54))], fill=rgba_local(GOLD_BASE), width=2)
    for by in (40, 44, 50, 54):
        bx = center_x_top + round((center_x_bottom - center_x_top) * (by - 37) / 18)
        draw.point((bx, y(by)), fill=rgba_local(GOLD_PALE))
    # Losangos decorativos bordados.
    for by in (41, 52):
        bx = center_x_top + round((center_x_bottom - center_x_top) * (by - 37) / 18)
        draw.point((bx, y(by) - 1), fill=rgba_local(GOLD_PALE))
        draw.point((bx, y(by) + 1), fill=rgba_local(GOLD_PALE))

    # Cinturão de couro com fivela dourada.
    belt = [(22, y(46)), (42, y(46)), (41, y(49)), (23, y(49))]
    pixel_poly(draw, belt, fill=rgba_local(LEATHER), outline=rgba_local(OUTLINE))
    pixel_line(draw, [(24, y(47)), (40, y(47))], fill=rgba_local(LEATHER_LIGHT))
    pixel_line(draw, [(24, y(49)), (40, y(49))], fill=rgba_local(LEATHER_DARK))
    # Bolsinha lateral.
    pouch = [(23, y(48)), (27, y(48)), (28, y(54)), (23, y(54))]
    pixel_poly(draw, pouch, fill=rgba_local(LEATHER), outline=rgba_local(OUTLINE))
    pixel_line(draw, [(24, y(49)), (26, y(49))], fill=rgba_local(LEATHER_LIGHT))
    draw.point((25, y(51)), fill=rgba_local(GOLD_BASE))
    # Fivela.
    buckle = [(30, y(45)), (35, y(45)), (35, y(50)), (30, y(50))]
    pixel_poly(draw, buckle, fill=rgba_local(GOLD_BASE), outline=rgba_local(OUTLINE))
    draw.rectangle((32, y(47), 33, y(49)), fill=rgba_local(LEATHER_DARK))
    draw.point((31, y(46)), fill=rgba_local(GOLD_PALE))
    draw.point((34, y(46)), fill=rgba_local(GOLD_LIGHT))

    # Gola.
    pixel_line(draw, [(28, y(33)), (32, y(36)), (36, y(33))], fill=rgba_local(GOLD_DARK), width=2)
    pixel_line(draw, [(29, y(33)), (32, y(35)), (35, y(33))], fill=rgba_local(GOLD_BASE))


def _draw_tunic_back(draw: ImageDraw.ImageDraw, bob: int, sway: int) -> None:
    def y(value: int) -> int:
        return value + bob

    body = [
        (23, y(35)), (28, y(32)), (36, y(32)), (41, y(35)), (43, y(41)),
        (41, y(46)), (45 + sway, y(54)), (41 + sway, y(57)), (23 + sway, y(57)),
        (19 + sway, y(54)), (23, y(46)), (21, y(41)),
    ]
    pixel_poly(draw, body, fill=rgba_local(TUNIC_MID), outline=OUTLINE)

    # Costas: iluminação vinda da esquerda, sombra à direita.
    pixel_line(draw, [(24, y(36)), (22, y(42)), (24, y(46))], fill=rgba_local(TUNIC_LIGHT))
    pixel_line(draw, [(26, y(36)), (25, y(44))], fill=rgba_local(TUNIC))
    pixel_line(draw, [(39, y(36)), (42, y(42)), (40, y(46))], fill=rgba_local(TUNIC_SHADOW))
    pixel_line(draw, [(41, y(47)), (44 + sway, y(54)), (41 + sway, y(56))], fill=rgba_local(TUNIC_SHADOW))
    pixel_line(draw, [(38, y(47)), (40 + sway, y(56))], fill=rgba_local(TUNIC_DARK))
    pixel_line(draw, [(27, y(48)), (25 + sway, y(55))], fill=rgba_local(TUNIC))
    # Costura central das costas.
    pixel_line(draw, [(32, y(34)), (32 + sway, y(55))], fill=rgba_local(TUNIC_DARK), width=2)
    pixel_line(draw, [(31, y(35)), (31 + sway, y(40))], fill=rgba_local(TUNIC_LIGHT))
    for by in (39, 43):
        draw.point((32 + (sway if by > 50 else 0), y(by)), fill=rgba_local(TUNIC_DARK))

    # Aberturas laterais.
    pixel_line(draw, [(24, y(51)), (23 + sway, y(55))], fill=rgba_local(TUNIC_DARK))
    pixel_line(draw, [(40, y(51)), (41 + sway, y(55))], fill=rgba_local(TUNIC_DARK))

    # Barra dourada.
    hem = [(19 + sway, y(54)), (23 + sway, y(56)), (32 + sway, y(57)), (41 + sway, y(56)), (45 + sway, y(54))]
    pixel_line(draw, hem, fill=rgba_local(GOLD_DARK), width=4)
    pixel_line(draw, [(x, yy - 1) for x, yy in hem], fill=rgba_local(GOLD_BASE), width=2)
    pixel_line(draw, [(x, yy - 2) for x, yy in hem[1:-1]], fill=rgba_local(GOLD_LIGHT), width=1)

    # Cinturão.
    belt = [(22, y(46)), (42, y(46)), (41, y(49)), (23, y(49))]
    pixel_poly(draw, belt, fill=rgba_local(LEATHER), outline=rgba_local(OUTLINE))
    pixel_line(draw, [(24, y(47)), (40, y(47))], fill=rgba_local(LEATHER_LIGHT))
    pixel_line(draw, [(24, y(49)), (40, y(49))], fill=rgba_local(LEATHER_DARK))
    clasp = [(30, y(46)), (35, y(46)), (35, y(49)), (30, y(49))]
    pixel_poly(draw, clasp, fill=rgba_local(GOLD_BASE), outline=rgba_local(OUTLINE))
    draw.point((31, y(47)), fill=rgba_local(GOLD_PALE))
    draw.point((34, y(48)), fill=rgba_local(GOLD_DARK))

    # Gola das costas.
    pixel_line(draw, [(28, y(33)), (32, y(35)), (36, y(33))], fill=rgba_local(GOLD_DARK), width=2)
    pixel_line(draw, [(29, y(33)), (32, y(34)), (35, y(33))], fill=rgba_local(GOLD_BASE))


def _draw_head_front(draw: ImageDraw.ImageDraw, bob: int, blink: bool = False) -> None:
    def y(value: int) -> int:
        return value + bob

    # Pescoço.
    pixel_poly(draw, [(29, y(31)), (36, y(31)), (36, y(38)), (29, y(38))], fill=rgba_local(SKIN_SHADOW), outline=OUTLINE)

    # Cabelo de trás.
    draw.ellipse((21, y(12), 43, y(31)), fill=rgba_local(HAIR_MID), outline=OUTLINE)
    # Rosto.
    draw.ellipse((25, y(20), 42, y(36)), fill=rgba_local(SKIN), outline=OUTLINE)
    # Sombra do queixo e orelha.
    pixel_line(draw, [(31, y(33)), (33, y(35)), (37, y(35))], fill=rgba_local(SKIN_SHADOW))
    draw.ellipse((23, y(25), 27, y(31)), fill=rgba_local(SKIN), outline=OUTLINE)
    draw.point((25, y(28)), fill=rgba_local(SKIN_SHADOW))

    # Cabelo: volume superior e franja espetada.
    draw.ellipse((21, y(12), 42, y(27)), fill=rgba_local(HAIR), outline=OUTLINE)
    fringe = [
        (23, y(23)), (23, y(18)), (27, y(15)), (34, y(14)), (40, y(17)), (43, y(21)),
        (43, y(25)), (41, y(24)), (40, y(27)), (38, y(23)), (36, y(26)), (33, y(22)),
        (31, y(26)), (28, y(22)), (26, y(25)),
    ]
    pixel_poly(draw, fringe, fill=rgba_local(HAIR), outline=OUTLINE)
    # Costeleta.
    pixel_poly(draw, [(22, y(22)), (25, y(22)), (26, y(31)), (24, y(30)), (22, y(26))], fill=rgba_local(HAIR_MID), outline=OUTLINE)

    # Brilhos e mechas do cabelo.
    pixel_line(draw, [(26, y(18)), (29, y(16)), (34, y(15)), (37, y(16))], fill=rgba_local(HAIR_LIGHT))
    pixel_line(draw, [(27, y(19)), (30, y(17)), (33, y(17))], fill=rgba_local(HAIR_LIGHT))
    pixel_line(draw, [(35, y(18)), (38, y(20)), (40, y(22))], fill=rgba_local(HAIR_DARK))
    pixel_line(draw, [(28, y(20)), (30, y(22))], fill=rgba_local(HAIR_DARK))
    draw.point((32, y(19)), fill=rgba_local(HAIR_LIGHT))
    draw.point((38, y(22)), fill=rgba_local(HAIR_MID))

    # Sobrancelhas.
    pixel_line(draw, [(32, y(24)), (35, y(24))], fill=rgba_local(HAIR_DARK))
    pixel_line(draw, [(38, y(24)), (40, y(24))], fill=rgba_local(HAIR_DARK))

    # Olhos.
    if blink:
        pixel_line(draw, [(33, y(26)), (35, y(26))], fill=rgba_local(SKIN_DEEP))
        pixel_line(draw, [(39, y(26)), (40, y(26))], fill=rgba_local(SKIN_DEEP))
    else:
        draw.rectangle((33, y(25), 35, y(27)), fill=(38, 27, 45, 255))
        draw.rectangle((39, y(25), 40, y(27)), fill=(38, 27, 45, 255))
        draw.point((33, y(25)), fill=rgba_local("#fff3df"))
        draw.point((39, y(25)), fill=rgba_local("#fff3df"))
        draw.point((35, y(27)), fill=rgba_local("#6c4638"))
        draw.point((40, y(27)), fill=rgba_local("#6c4638"))

    # Nariz, bochecha e boca.
    draw.point((37, y(28)), fill=rgba_local(SKIN_SHADOW))
    draw.point((38, y(29)), fill=rgba_local(SKIN_SHADOW))
    draw.point((32, y(29)), fill=rgba_local(SKIN_LIGHT))
    pixel_line(draw, [(36, y(32)), (38, y(32))], fill=rgba_local("#84443d"))
    draw.point((35, y(32)), fill=rgba_local(SKIN_SHADOW))
    draw.point((34, y(30)), fill=rgba_local(SKIN_LIGHT))


def _draw_head_back(draw: ImageDraw.ImageDraw, bob: int) -> None:
    def y(value: int) -> int:
        return value + bob

    # Pescoço.
    pixel_poly(draw, [(29, y(31)), (36, y(31)), (36, y(38)), (29, y(38))], fill=rgba_local(SKIN_SHADOW), outline=OUTLINE)
    # Bochecha/orelha aparecendo à direita (personagem olhando para nordeste).
    draw.ellipse((39, y(23), 45, y(33)), fill=rgba_local(SKIN), outline=OUTLINE)
    draw.point((42, y(27)), fill=rgba_local(SKIN_SHADOW))
    draw.point((41, y(28)), fill=rgba_local(SKIN_SHADOW))

    # Massa principal do cabelo (de costas).
    draw.ellipse((21, y(12), 43, y(35)), fill=rgba_local(HAIR), outline=OUTLINE)
    # Bicos do cabelo na nuca.
    nape = [
        (22, y(28)), (24, y(36)), (27, y(32)), (29, y(37)), (32, y(33)),
        (35, y(37)), (37, y(32)), (40, y(36)), (42, y(29)),
    ]
    pixel_poly(draw, nape, fill=rgba_local(HAIR), outline=OUTLINE)

    # Mechas e brilhos.
    pixel_line(draw, [(26, y(17)), (29, y(15)), (34, y(15)), (38, y(17))], fill=rgba_local(HAIR_LIGHT))
    pixel_line(draw, [(27, y(18)), (30, y(16)), (33, y(16))], fill=rgba_local(HAIR_LIGHT))
    pixel_line(draw, [(36, y(18)), (39, y(21)), (40, y(26))], fill=rgba_local(HAIR_DARK))
    pixel_line(draw, [(31, y(18)), (30, y(24)), (31, y(29))], fill=rgba_local(HAIR_DARK))
    pixel_line(draw, [(34, y(19)), (35, y(25)), (34, y(30))], fill=rgba_local(HAIR_MID))
    pixel_line(draw, [(27, y(21)), (26, y(27)), (27, y(31))], fill=rgba_local(HAIR_MID))
    pixel_line(draw, [(24, y(19)), (23, y(23))], fill=rgba_local(HAIR_LIGHT))
    draw.point((32, y(21)), fill=rgba_local(HAIR_LIGHT))
    draw.point((37, y(23)), fill=rgba_local(HAIR_DARK))
    draw.point((28, y(25)), fill=rgba_local(HAIR_DARK))


# ---------------------------------------------------------------------------
# Ataque (4 quadros): preparação, corte, acompanhamento e recuperação
# ---------------------------------------------------------------------------

# (mão_x, mão_y, ângulo da lâmina em graus, bob do tronco, caimento da túnica,
#  perna da frente dx, perna de trás dx, braço livre dx, braço livre dy)
ATTACK_POSES = (
    (44, 31, -62, -1, 0, 0, 0, 0, 0),
    (43, 34, 16, 0, 1, 1, -1, -1, -1),
    (46, 40, 56, 1, 2, 2, -1, -2, 0),
    (46, 46, 78, 0, 1, 1, 0, -1, 0),
)


def _draw_oriented_sword(draw: ImageDraw.ImageDraw, hx: float, hy: float, angle_deg: float, length: float = 21.0) -> None:
    """Desenha a espada girada a partir da mão, com guarda, pomo e mão fechada."""
    rad = math.radians(angle_deg)
    ux, uy = math.cos(rad), math.sin(rad)
    px, py = -uy, ux

    def pt(along: float, side: float) -> tuple[float, float]:
        return (hx + ux * along + px * side, hy + uy * along + py * side)

    # Lâmina: base larga, ombros e ponta afilada.
    blade = [
        pt(3.0, 2.6),
        pt(length * 0.55, 2.2),
        pt(length, 0.0),
        pt(length * 0.55, -2.2),
        pt(3.0, -2.6),
    ]
    pixel_poly(draw, blade, fill=rgba_local(STEEL), outline=OUTLINE)
    pixel_line(draw, [pt(4.0, 1.5), pt(length * 0.6, 1.2), pt(length - 2.0, 0.2)], fill=rgba_local(STEEL_LIGHT))
    pixel_line(draw, [pt(3.5, -1.6), pt(length * 0.55, -1.4), pt(length - 3.0, -0.3)], fill=rgba_local(STEEL_DARK))
    tip = pt(length - 1.0, 0.0)
    draw.point((round(tip[0]), round(tip[1])), fill=rgba_local(STEEL_LIGHT))

    # Guarda (cruzeta) perpendicular à lâmina.
    pixel_line(draw, [pt(2.4, 4.2), pt(2.4, -4.2)], fill=OUTLINE, width=4)
    pixel_line(draw, [pt(2.4, 3.4), pt(2.4, -3.4)], fill=rgba_local(GOLD_BASE), width=2)
    pale = pt(2.4, 1.2)
    draw.point((round(pale[0]), round(pale[1])), fill=rgba_local(GOLD_PALE))

    # Cabo e pomo.
    pixel_line(draw, [pt(-3.2, 0), pt(2.6, 0)], fill=OUTLINE, width=4)
    pixel_line(draw, [pt(-2.8, 0), pt(2.2, 0)], fill=rgba_local(LEATHER_DARK), width=2)
    pommel = pt(-4.4, 0)
    pou_x, pou_y = round(pommel[0]), round(pommel[1])
    draw.ellipse((pou_x - 2, pou_y - 2, pou_x + 2, pou_y + 2), fill=rgba_local(GOLD_BASE), outline=OUTLINE)
    draw.point((pou_x - 1, pou_y - 1), fill=rgba_local(GOLD_PALE))

    # Mão fechada sobre o cabo.
    mx, my = round(hx), round(hy)
    draw.ellipse((mx - 3, my - 3, mx + 3, my + 3), fill=rgba_local(SKIN), outline=OUTLINE)
    draw.point((mx - 1, my - 2), fill=rgba_local(SKIN_LIGHT))
    draw.point((mx + 1, my + 2), fill=rgba_local(SKIN_SHADOW))


def _render_attack_frame(view: str, index: int) -> Image.Image:
    image, draw = new_canvas(FRAME_WIDTH, FRAME_HEIGHT)
    front = view == "front"
    hand_x, hand_y, angle, bob, sway, front_dx, back_dx, free_dx, free_dy = ATTACK_POSES[index]
    hand_y += bob

    # Sombra fixa no piso.
    draw.ellipse((17, 69, 48, 78), fill=SHADOW)

    # Pernas em base de golpe (afastadas).
    _draw_leg(draw, 27, back_dx, 0, front_leg=False, back_view=not front)
    _draw_leg(draw, 36, front_dx, 0, front_leg=True, back_view=not front)

    # Braço livre acompanha o impulso do corpo.
    ax0, ay0 = 23, 36 + bob
    elbow_free = (19 + free_dx * 0.6 - 1, 43 + bob + free_dy * 0.5)
    wrist_free = (20 + free_dx - 2, 48 + bob + free_dy)
    cuffs_free = ((wrist_free[0] - 2, wrist_free[1] - 2), (wrist_free[0] + 2, wrist_free[1] + 1))
    _draw_arm(
        draw,
        [(ax0, ay0), elbow_free, wrist_free],
        cuffs_free,
        (20 + free_dx - 2, 51 + bob + free_dy),
        darker=True,
    )

    # Túnica.
    if front:
        _draw_tunic_front(draw, bob, sway)
    else:
        _draw_tunic_back(draw, bob, sway)

    # Espada e braço armado.
    _draw_oriented_sword(draw, hand_x, hand_y, angle)
    rad = math.radians(angle)
    ux, uy = math.cos(rad), math.sin(rad)
    px, py = -uy, ux
    wrist = (hand_x - ux * 2.0, hand_y - uy * 2.0)
    shoulder = (40, 36 + bob)
    dx = wrist[0] - shoulder[0]
    dy = wrist[1] - shoulder[1]
    elbow = (shoulder[0] + dx * 0.45 + 1.5, shoulder[1] + dy * 0.45 + 0.5)
    cuffs = (
        (wrist[0] + px * 2.2, wrist[1] + py * 2.2),
        (wrist[0] - px * 2.2, wrist[1] - py * 2.2),
    )
    _draw_arm_blade_sleeve(draw, [shoulder, elbow, wrist], cuffs)

    # Cabeça.
    if front:
        _draw_head_front(draw, bob)
    else:
        _draw_head_back(draw, bob)

    return image


# ---------------------------------------------------------------------------
# Montagem de um quadro
# ---------------------------------------------------------------------------

def _render_frame(view: str, mode: str, index: int) -> Image.Image:
    """view: 'front' ou 'back'; mode: 'idle', 'walk' ou 'attack'."""
    if mode == "attack":
        return _render_attack_frame(view, index)

    image, draw = new_canvas(FRAME_WIDTH, FRAME_HEIGHT)
    front = view == "front"

    # Sombra de contato (sempre fixa no piso).
    draw.ellipse((17, 69, 48, 78), fill=SHADOW)

    sway, bob = _upper_offset(mode, index)
    (a_dx, a_lift), (b_dx, b_lift) = _leg_pose(mode, index)
    free_dx, free_dy = _free_arm_pose(mode, index)
    sword_dx, sword_dy = _sword_arm_pose(mode, index)

    # Pernas: a perna B (mais distante) é desenhada primeiro.
    _draw_leg(draw, 27, b_dx, b_lift, front_leg=False, back_view=not front)
    _draw_leg(draw, 36, a_dx, a_lift, front_leg=True, back_view=not front)

    # Braço livre (aparece por trás da silhueta do tronco).
    ax0, ay0 = 23, 36 + bob
    elbow = (19 + free_dx * 0.6, 43 + bob + free_dy * 0.5)
    wrist = (20 + free_dx, 48 + bob + free_dy)
    cuffs = ((wrist[0] - 2, wrist[1] - 2), (wrist[0] + 2, wrist[1] + 1))
    _draw_arm(draw, [(ax0, ay0), elbow, wrist], cuffs, (20 + free_dx, 51 + bob + free_dy), darker=True)

    # Túnica.
    if front:
        _draw_tunic_front(draw, bob, sway)
    else:
        _draw_tunic_back(draw, bob, sway)

    # Braço da espada + espada.
    sx0, sy0 = 40, 36 + bob
    selbow = (44 + sword_dx * 0.5, 41 + bob + sword_dy * 0.4)
    swrist = (45 + sword_dx, 45 + bob + sword_dy)
    scuffs = ((swrist[0] - 2, swrist[1] - 2), (swrist[0] + 2, swrist[1] - 1))
    hand_x = 46 + sword_dx
    hand_y = 48 + bob + sword_dy
    _draw_sword(draw, hand_x, hand_y)
    _draw_arm_blade_sleeve(draw, [(sx0, sy0), selbow, scuffs[0]], scuffs)

    # Cabeça.
    if front:
        blink = mode == "idle" and index == 3
        _draw_head_front(draw, bob, blink=blink)
    else:
        _draw_head_back(draw, bob)

    return image


def _draw_arm_blade_sleeve(draw: ImageDraw.ImageDraw, points: list[tuple[float, float]], cuffs: tuple[tuple[float, float], tuple[float, float]]) -> None:
    """Manga do braço armado (a mão já foi desenhada junto com a espada)."""
    (sx, sy), (ex, ey), (wx, wy) = points
    pixel_line(draw, [(sx, sy), (ex, ey), (wx, wy)], fill=OUTLINE, width=8)
    pixel_line(draw, [(sx, sy), (ex, ey), (wx, wy)], fill=rgba_local(TUNIC), width=6)
    pixel_line(draw, [(sx - 1, sy + 1), (ex - 1, ey)], fill=rgba_local(TUNIC_LIGHT))
    draw.point((round(ex), round(ey)), fill=rgba_local(TUNIC_DARK))
    pixel_line(draw, [cuffs[0], cuffs[1]], fill=OUTLINE, width=4)
    pixel_line(draw, [cuffs[0], cuffs[1]], fill=rgba_local(GOLD_BASE), width=2)
    draw.point((round((cuffs[0][0] + cuffs[1][0]) / 2), round((cuffs[0][1] + cuffs[1][1]) / 2) - 1), fill=rgba_local(GOLD_PALE))


def _build_sheet(mode: str) -> Image.Image:
    frame_count = 4 if mode in ("idle", "attack") else 6
    sheet = Image.new("RGBA", (FRAME_WIDTH * frame_count, FRAME_HEIGHT * 4), (0, 0, 0, 0))
    for row, direction in enumerate(HERO_DIRECTIONS):
        view = "front" if direction in ("se", "sw") else "back"
        mirror = direction in ("sw", "nw")
        for column in range(frame_count):
            frame = _render_frame(view, mode, column)
            if mirror:
                frame = ImageOps.mirror(frame)
            sheet.paste(frame, (column * FRAME_WIDTH, row * FRAME_HEIGHT))
    return sheet


def generate_hero_assets(assets_dir: Path) -> list[str]:
    generated: list[str] = []
    characters_dir = assets_dir / "characters"
    for mode in ("idle", "walk", "attack"):
        path = characters_dir / f"hero_{mode}.png"
        save_png(_build_sheet(mode), path)
        generated.append(str(path.relative_to(assets_dir.parent)))
    return generated
