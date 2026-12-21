"""Geração procedural do esqueleto (pixel art original) e efeitos de combate.

Layout dos spritesheets do esqueleto (64x80 por quadro, 4 linhas = SE, SW,
NE, NW; a origem vertical usada pela cena é 74/80):
- skeleton_idle.png   : 4 quadros por direção;
- skeleton_walk.png   : 6 quadros por direção;
- skeleton_attack.png : 4 quadros por direção;
- skeleton_death.png  : 4 quadros por direção (colapso até virar ossada).

Efeitos:
- fx_hit_spark.png     (32x32): faísca de impacto;
- fx_enemy_bar_bg.png  (36x7) : fundo da barra de vida do inimigo;
- fx_enemy_bar_fill.png (32x3): preenchimento quase branco (recebe tint na cena).
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

from .common import (
    OUTLINE,
    new_canvas,
    pixel_line,
    pixel_poly,
    rgba,
    save_png,
)

FRAME_WIDTH = 64
FRAME_HEIGHT = 80
FOOT_BASELINE = 70
SKELETON_DIRECTIONS = ("se", "sw", "ne", "nw")

# Paleta de ossos (marfim envelhecido).
BONE_LIGHT = "#f2ead6"
BONE = "#d9cdb2"
BONE_MID = "#b9ac90"
BONE_SHADOW = "#92856d"
BONE_DEEP = "#665c4c"

# Tecido esfarrapado (púrpura sujo).
CLOTH = "#4c3a63"
CLOTH_LIGHT = "#6d5788"
CLOTH_DARK = "#332646"
CLOTH_DEEP = "#21182f"

# Vazios e brilho das órbitas.
SOCKET = "#15111b"
EMBER = "#e85c32"
EMBER_LIGHT = "#ffb45e"
EMBER_PALE = "#ffe2a1"

# Lâmina enferrujada.
BLADE = "#8d989e"
BLADE_LIGHT = "#c9d3d6"
BLADE_DARK = "#586268"
BLADE_DEEP = "#343b41"
RUST = "#a5643c"
RUST_DARK = "#6f3d28"
RUST_LIGHT = "#d18a58"

SHADOW = (8, 10, 18, 122)

# (mão_x, mão_y, ângulo da lâmina, bob do tronco, perna frente dx,
#  perna de trás dx, braço livre dx, braço livre dy)
ATTACK_POSES = (
    (44, 30, -60, -1, 0, 0, 0, 0),
    (43, 34, 15, 0, 1, -1, -1, -1),
    (46, 40, 54, 1, 2, -1, -2, 0),
    (46, 47, 76, 0, 1, 0, -1, 0),
)


def _p(x: float, y: float) -> tuple[int, int]:
    return (round(x), round(y))


# ---------------------------------------------------------------------------
# Ossos, crânio, tórax e espada
# ---------------------------------------------------------------------------

def _draw_bone_segment(
    draw: ImageDraw.ImageDraw,
    start: tuple[float, float],
    end: tuple[float, float],
    *,
    light: str = BONE_LIGHT,
    base: str = BONE,
    thickness: int = 3,
) -> None:
    """Fêmur/braço estilizado: contorno escuro, osso e realce claro."""
    pixel_line(draw, [start, end], fill=OUTLINE, width=thickness + 2)
    pixel_line(draw, [start, end], fill=rgba(base), width=thickness)
    mx = start[0] + (end[0] - start[0]) * 0.45 - 0.6
    my = start[1] + (end[1] - start[1]) * 0.45
    draw.point(_p(mx, my), fill=rgba(light))
    draw.point(_p(mx + 0.8, my + 1), fill=rgba(light))


def _draw_joint(draw: ImageDraw.ImageDraw, x: float, y: float, radius: int = 2, color: str = BONE) -> None:
    cx, cy = _p(x, y)
    draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=rgba(color), outline=OUTLINE)


def _draw_leg(
    draw: ImageDraw.ImageDraw,
    hip_x: int,
    dx: int,
    lift: int,
    *,
    front: bool,
    back_view: bool,
) -> None:
    base = BONE if front else BONE_MID
    light = BONE_LIGHT if front else BONE
    hip = (hip_x, 55)
    knee = (hip_x + round(dx * 0.55) + (1 if front else -1), 62 - lift * 0.5)
    ankle = (hip_x + dx, FOOT_BASELINE - 1 - lift)
    _draw_bone_segment(draw, hip, knee, light=light, base=base, thickness=3)
    _draw_bone_segment(draw, knee, ankle, light=light, base=base, thickness=3)
    _draw_joint(draw, knee[0], knee[1], radius=2, color=BONE_LIGHT if front else BONE)

    foot_dir = -2 if back_view else 4
    foot_end = (ankle[0] + foot_dir, ankle[1] + 2)
    pixel_line(draw, [ankle, foot_end], fill=OUTLINE, width=5)
    pixel_line(draw, [ankle, foot_end], fill=rgba(base), width=3)
    draw.point(_p(foot_end[0], foot_end[1]), fill=rgba(light))


def _draw_arm_bones(
    draw: ImageDraw.ImageDraw,
    shoulder: tuple[float, float],
    elbow: tuple[float, float],
    wrist: tuple[float, float],
    *,
    hand_radius: int = 2,
    darker: bool = False,
) -> None:
    base = BONE_MID if darker else BONE
    light = BONE if darker else BONE_LIGHT
    _draw_bone_segment(draw, shoulder, elbow, light=light, base=base, thickness=2)
    _draw_bone_segment(draw, elbow, wrist, light=light, base=base, thickness=2)
    _draw_joint(draw, elbow[0], elbow[1], radius=2, color=base)
    _draw_joint(draw, wrist[0], wrist[1], radius=hand_radius, color=base)
    hx, hy = _p(wrist[0], wrist[1])
    draw.point((hx - 1, hy - 1), fill=rgba(light))
    draw.point((hx + 1, hy + 1), fill=rgba(BONE_SHADOW))


def _draw_rusty_sword(
    draw: ImageDraw.ImageDraw,
    hx: float,
    hy: float,
    angle_deg: float,
    length: float = 19.0,
) -> None:
    """Espada curta enferrujada, com gume lascado, presa por uma mão óssea."""
    rad = math.radians(angle_deg)
    ux, uy = math.cos(rad), math.sin(rad)
    px, py = -uy, ux

    def pt(along: float, side: float) -> tuple[float, float]:
        return (hx + ux * along + px * side, hy + uy * along + py * side)

    blade = [
        pt(2.4, 2.5),
        pt(length * 0.36, 2.7),
        pt(length * 0.46, 1.9),
        pt(length * 0.58, 2.6),
        pt(length * 0.72, 1.6),
        pt(length * 0.86, 1.6),
        pt(length, 0.0),
        pt(length * 0.82, -1.4),
        pt(length * 0.62, -2.4),
        pt(length * 0.34, -2.2),
        pt(2.4, -2.5),
    ]
    pixel_poly(draw, blade, fill=rgba(BLADE), outline=OUTLINE)
    pixel_line(draw, [pt(3.2, 1.5), pt(length * 0.6, 1.2), pt(length - 2.2, 0.2)], fill=rgba(BLADE_LIGHT))
    pixel_line(draw, [pt(3.4, -1.5), pt(length * 0.58, -1.6), pt(length - 3.0, -0.3)], fill=rgba(BLADE_DARK))
    tip = pt(length - 1.0, 0.0)
    draw.point(_p(*tip), fill=rgba(BLADE_LIGHT))

    # Manchas de ferrugem ao longo da lâmina.
    for along, side, color in (
        (length * 0.35, -0.4, RUST),
        (length * 0.5, 0.9, RUST_DARK),
        (length * 0.64, -0.8, RUST),
        (length * 0.78, 0.3, RUST_LIGHT),
    ):
        qx, qy = pt(along, side)
        draw.point(_p(qx, qy), fill=rgba(color))
        draw.point(_p(qx + 0.6, qy + 1), fill=rgba(RUST_DARK))

    # Guarda e cabo.
    pixel_line(draw, [pt(2.0, 4.0), pt(2.0, -4.0)], fill=OUTLINE, width=4)
    pixel_line(draw, [pt(2.0, 3.2), pt(2.0, -3.2)], fill=rgba(RUST_DARK), width=2)
    gx, gy = pt(2.0, 1.0)
    draw.point(_p(gx, gy), fill=rgba(RUST_LIGHT))
    pixel_line(draw, [pt(-3.0, 0), pt(2.2, 0)], fill=OUTLINE, width=4)
    pixel_line(draw, [pt(-2.6, 0), pt(1.8, 0)], fill=rgba(CLOTH_DARK), width=2)
    pommel = pt(-4.2, 0)
    mx, my = _p(*pommel)
    draw.ellipse((mx - 2, my - 2, mx + 2, my + 2), fill=rgba(BONE_MID), outline=OUTLINE)
    draw.point((mx - 1, my - 1), fill=rgba(BONE_LIGHT))

    # Mão óssea fechada no cabo.
    hx_i, hy_i = _p(hx, hy)
    draw.ellipse((hx_i - 3, hy_i - 3, hx_i + 3, hy_i + 3), fill=rgba(BONE), outline=OUTLINE)
    draw.point((hx_i - 1, hy_i - 2), fill=rgba(BONE_LIGHT))
    draw.point((hx_i + 1, hy_i + 2), fill=rgba(BONE_SHADOW))
    draw.point((hx_i + 2, hy_i - 1), fill=rgba(BONE_MID))


def _draw_pelvis_cloth(draw: ImageDraw.ImageDraw, bob: int, sway: int) -> None:
    """Pelve óssea coberta por tanga esfarrapada em tons de púrpura."""
    def y(value: float) -> int:
        return round(value + bob)

    cloth = [
        (24, y(49)), (40, y(49)), (41 + sway, y(53)), (43 + sway, y(60)),
        (39 + sway, y(58)), (37 + sway, y(63)), (34, y(58)), (31, y(62)),
        (28 + sway, y(57)), (25 + sway, y(62)), (24 + sway, y(56)), (22, y(53)),
    ]
    pixel_poly(draw, cloth, fill=rgba(CLOTH), outline=OUTLINE)
    pixel_line(draw, [(25, y(51)), (26 + sway, y(56))], fill=rgba(CLOTH_LIGHT))
    pixel_line(draw, [(39, y(51)), (40 + sway, y(58))], fill=rgba(CLOTH_DARK))
    pixel_line(draw, [(32, y(51)), (31, y(59))], fill=rgba(CLOTH_DEEP))
    pixel_line(draw, [(28 + sway, y(55)), (27 + sway, y(60))], fill=rgba(CLOTH_DARK))
    pixel_line(draw, [(36 + sway, y(54)), (37 + sway, y(60))], fill=rgba(CLOTH_DEEP))
    # Cinto de corda/ossos.
    pixel_line(draw, [(23, y(50)), (40, y(50))], fill=OUTLINE, width=4)
    pixel_line(draw, [(24, y(50)), (39, y(50))], fill=rgba(BONE_SHADOW), width=2)
    draw.point((30, y(50)), fill=rgba(BONE_LIGHT))
    draw.point((34, y(50)), fill=rgba(BONE_MID))
    # Quadril ósseo aparecendo nas laterais.
    draw.point((23, y(52)), fill=rgba(BONE))
    draw.point((41, y(52)), fill=rgba(BONE))


def _draw_ribcage(draw: ImageDraw.ImageDraw, bob: int) -> None:
    """Caixa torácica com cavidade escura, costelas, esterno e clavículas."""
    def y(value: float) -> int:
        return round(value + bob)

    # Cavidade escura (dá contraste às costelas).
    draw.ellipse((22, y(30), 43, y(46)), fill=rgba("#1b1622"), outline=OUTLINE)
    # Clavículas / ombros.
    pixel_line(draw, [(21, y(31)), (32, y(31)), (43, y(31))], fill=OUTLINE, width=5)
    pixel_line(draw, [(22, y(31)), (32, y(31)), (42, y(31))], fill=rgba(BONE), width=2)
    pixel_line(draw, [(24, y(30)), (30, y(30))], fill=rgba(BONE_LIGHT))
    _draw_joint(draw, 21, y(32), radius=2, color=BONE_MID)
    _draw_joint(draw, 43, y(32), radius=2, color=BONE_MID)

    # Costelas (arcos claros sobre a cavidade).
    for offset in (35, 39, 43):
        row_y = y(offset)
        pixel_line(draw, [(24, row_y), (30, row_y + 1)], fill=rgba(BONE), width=2)
        pixel_line(draw, [(34, row_y + 1), (40, row_y)], fill=rgba(BONE), width=2)
        pixel_line(draw, [(25, row_y - 1), (29, row_y)], fill=rgba(BONE_LIGHT))
        pixel_line(draw, [(35, row_y), (39, row_y - 1)], fill=rgba(BONE_LIGHT))
        pixel_line(draw, [(24, row_y + 2), (29, row_y + 3)], fill=rgba(BONE_SHADOW))
        pixel_line(draw, [(35, row_y + 3), (40, row_y + 2)], fill=rgba(BONE_SHADOW))
    # Esterno.
    pixel_line(draw, [(32, y(31)), (32, y(45))], fill=OUTLINE, width=4)
    pixel_line(draw, [(32, y(31)), (32, y(45))], fill=rgba(BONE), width=2)
    for vy in (34, 38, 42):
        draw.point((32, y(vy)), fill=rgba(BONE_LIGHT))
    # Coluna lombar entre tórax e pelve.
    pixel_line(draw, [(32, y(45)), (32, y(51))], fill=OUTLINE, width=5)
    pixel_line(draw, [(32, y(45)), (32, y(51))], fill=rgba(BONE_MID), width=3)
    for vy in (46, 48, 50):
        draw.point((31, y(vy)), fill=rgba(BONE_LIGHT))
        draw.point((33, y(vy)), fill=rgba(BONE_SHADOW))


def _draw_skull_front(draw: ImageDraw.ImageDraw, bob: int, *, glow: int = 2) -> None:
    """Crânio de frente: órbitas com brasa, nariz e mandíbula com dentes."""
    def y(value: float) -> int:
        return round(value + bob)

    # Mandíbula primeiro (para o crânio se sobrepor).
    jaw = [(26, y(27)), (39, y(27)), (38, y(34)), (35, y(35)), (29, y(35)), (26, y(34))]
    pixel_poly(draw, jaw, fill=rgba(BONE), outline=OUTLINE)
    pixel_line(draw, [(29, y(34)), (35, y(34))], fill=rgba(BONE_SHADOW))
    # Boca e dentes.
    pixel_line(draw, [(27, y(30)), (38, y(30))], fill=rgba(SOCKET), width=2)
    for tx in (28, 31, 34, 37):
        draw.point((tx, y(30)), fill=rgba(BONE_LIGHT))
        draw.point((tx, y(31)), fill=rgba(BONE))
    draw.point((29, y(32)), fill=rgba(SOCKET))
    draw.point((32, y(32)), fill=rgba(SOCKET))
    draw.point((35, y(32)), fill=rgba(SOCKET))

    # Cranio.
    draw.ellipse((22, y(11), 43, y(30)), fill=rgba(BONE), outline=OUTLINE)
    # Volume: luz no topo esquerdo, sombra na base/direita.
    pixel_line(draw, [(25, y(15)), (29, y(13)), (34, y(12))], fill=rgba(BONE_LIGHT))
    pixel_line(draw, [(25, y(16)), (28, y(15))], fill=rgba(BONE_LIGHT))
    pixel_line(draw, [(37, y(14)), (40, y(17)), (41, y(22))], fill=rgba(BONE_MID))
    pixel_line(draw, [(24, y(27)), (30, y(29)), (36, y(29))], fill=rgba(BONE_SHADOW))
    pixel_line(draw, [(39, y(25)), (40, y(28))], fill=rgba(BONE_SHADOW))
    # Rachadura.
    pixel_line(draw, [(35, y(13)), (34, y(16)), (36, y(18))], fill=rgba(BONE_SHADOW))

    # Órbitas vazias com brasa.
    draw.ellipse((26, y(20), 31, y(26)), fill=rgba(SOCKET), outline=OUTLINE)
    draw.ellipse((34, y(20), 39, y(26)), fill=rgba(SOCKET), outline=OUTLINE)
    ember_color = EMBER_PALE if glow >= 3 else (EMBER_LIGHT if glow == 2 else EMBER)
    inner_color = EMBER_LIGHT if glow >= 2 else EMBER
    draw.point((28, y(23)), fill=rgba(inner_color))
    draw.point((29, y(23)), fill=rgba(ember_color))
    draw.point((28, y(24)), fill=rgba(EMBER))
    draw.point((36, y(23)), fill=rgba(inner_color))
    draw.point((37, y(23)), fill=rgba(ember_color))
    draw.point((37, y(24)), fill=rgba(EMBER))
    if glow >= 3:
        draw.point((29, y(22)), fill=rgba(EMBER_LIGHT))
        draw.point((36, y(22)), fill=rgba(EMBER_LIGHT))

    # Cavidade nasal.
    pixel_poly(draw, [(31, y(26)), (34, y(26)), (33, y(29)), (32, y(29))], fill=rgba(SOCKET))


def _draw_skull_back(draw: ImageDraw.ImageDraw, bob: int) -> None:
    """Crânio de costas: massa óssea, suturas e sem órbitas visíveis."""
    def y(value: float) -> int:
        return round(value + bob)

    # Base da mandíbula aparecendo de perfil.
    draw.ellipse((24, y(26), 41, y(35)), fill=rgba(BONE_MID), outline=OUTLINE)
    pixel_line(draw, [(29, y(32)), (38, y(31))], fill=rgba(BONE_SHADOW))
    # Cranio.
    draw.ellipse((22, y(11), 43, y(30)), fill=rgba(BONE), outline=OUTLINE)
    pixel_line(draw, [(25, y(15)), (30, y(13)), (35, y(12))], fill=rgba(BONE_LIGHT))
    pixel_line(draw, [(26, y(16)), (29, y(15))], fill=rgba(BONE_LIGHT))
    pixel_line(draw, [(37, y(14)), (40, y(18)), (41, y(24)), (39, y(28))], fill=rgba(BONE_MID))
    # Suturas (linhas sinuosas) e sombreamento da nuca.
    pixel_line(draw, [(32, y(12)), (31, y(16)), (33, y(19)), (32, y(23))], fill=rgba(BONE_SHADOW))
    pixel_line(draw, [(24, y(22)), (27, y(24)), (25, y(27))], fill=rgba(BONE_SHADOW))
    pixel_line(draw, [(38, y(21)), (36, y(24)), (38, y(27))], fill=rgba(BONE_SHADOW))
    draw.point((30, y(20)), fill=rgba(BONE_MID))
    draw.point((35, y(18)), fill=rgba(BONE_MID))
    draw.point((29, y(29)), fill=rgba(BONE_SHADOW))
    draw.point((34, y(29)), fill=rgba(BONE_SHADOW))


def _draw_free_arm(draw: ImageDraw.ImageDraw, bob: int, free_dx: int, free_dy: int) -> None:
    shoulder = (21, 33 + bob)
    elbow = (18 + free_dx * 0.6, 41 + bob + free_dy * 0.5)
    wrist = (20 + free_dx, 49 + bob + free_dy)
    _draw_arm_bones(draw, shoulder, elbow, wrist, hand_radius=2, darker=True)


def _draw_sword_arm(
    draw: ImageDraw.ImageDraw,
    bob: int,
    hand_x: float,
    hand_y: float,
    angle: float,
    *,
    length: float = 19.0,
) -> None:
    rad = math.radians(angle)
    ux, uy = math.cos(rad), math.sin(rad)
    _draw_rusty_sword(draw, hand_x, hand_y, angle, length=length)
    wrist = (hand_x - ux * 2.4, hand_y - uy * 2.4)
    shoulder = (43, 33 + bob)
    dx = wrist[0] - shoulder[0]
    dy = wrist[1] - shoulder[1]
    elbow = (shoulder[0] + dx * 0.45 + 1.4, shoulder[1] + dy * 0.45 + 0.8)
    _draw_arm_bones(draw, shoulder, elbow, wrist, hand_radius=2)


# ---------------------------------------------------------------------------
# Quadro em pé (idle, walk e attack)
# ---------------------------------------------------------------------------

def _render_standing(view: str, mode: str, index: int) -> Image.Image:
    image, draw = new_canvas(FRAME_WIDTH, FRAME_HEIGHT)
    front = view == "front"

    if mode == "attack":
        hand_x, hand_y, angle, bob, front_dx, back_dx, free_dx, free_dy = ATTACK_POSES[index]
        hand_y += bob
        front_lift = back_lift = 0
    else:
        if mode == "idle":
            bob = (0, -1, -1, 0)[index % 4]
            front_dx = back_dx = 0
            front_lift = back_lift = 0
            free_dx = free_dy = 0
            hand_x = 46
            hand_y = 46 + bob
            angle = 75 + (1 if index in (1, 2) else 0)
        else:
            theta = 2 * math.pi * index / 6
            bob = -1 if index in (1, 2, 4, 5) else 0
            front_dx = round(math.cos(theta) * 3.0)
            front_lift = max(0, round(-math.sin(theta) * 2.0))
            back_dx = round(-math.cos(theta) * 3.0)
            back_lift = max(0, round(math.sin(theta) * 2.0))
            free_dx = round(-math.cos(theta) * 2.0)
            free_dy = -1 if index in (1, 2, 4, 5) else 0
            hand_x = 46 + round(math.sin(theta) * 1.6)
            hand_y = 46 + bob
            angle = 72 + round(math.sin(theta) * 5)

    # Sombra no piso.
    draw.ellipse((16, 69, 48, 78), fill=SHADOW)

    # Pernas (a de trás primeiro).
    _draw_leg(draw, 27, back_dx, back_lift, front=False, back_view=not front)
    _draw_leg(draw, 36, front_dx, front_lift, front=True, back_view=not front)

    # Braço livre atrás do tórax.
    _draw_free_arm(draw, bob, free_dx, free_dy)

    # Pelve e tórax.
    _draw_pelvis_cloth(draw, bob, 0)
    _draw_ribcage(draw, bob)

    # Braço armado + espada.
    _draw_sword_arm(draw, bob, hand_x, hand_y, angle)

    # Crânio.
    if front:
        if mode == "attack":
            glow = 3
        elif mode == "idle":
            glow = 3 if index in (0, 3) else 2
        else:
            glow = 2
        _draw_skull_front(draw, bob, glow=glow)
    else:
        _draw_skull_back(draw, bob)

    return image


# ---------------------------------------------------------------------------
# Morte (4 quadros: ajoelha, desaba e vira uma ossada)
# ---------------------------------------------------------------------------

def _draw_collapsed_legs(draw: ImageDraw.ImageDraw, spread: int) -> None:
    """Pernas dobradas/espalhadas no chão."""
    if spread == 0:
        # Ajoelhado: coxas descem até os joelhos e canelas dobram para trás.
        for hip_x, knee_x, foot_x, base in ((27, 21, 27, BONE_MID), (37, 43, 37, BONE)):
            _draw_bone_segment(draw, (hip_x, 60), (knee_x, 68), light=BONE_LIGHT, base=base, thickness=3)
            _draw_bone_segment(draw, (knee_x, 68), (foot_x, 69), light=BONE_LIGHT, base=base, thickness=3)
            _draw_joint(draw, knee_x, 68, radius=2, color=BONE)
    else:
        # Desabado: pernas abertas para os lados.
        for hip_x, knee_x, foot_x, base, light in (
            (29, 19, 12, BONE_MID, BONE),
            (38, 47, 53, BONE, BONE_LIGHT),
        ):
            _draw_bone_segment(draw, (hip_x, 63), (knee_x, 68), light=light, base=base, thickness=3)
            _draw_bone_segment(draw, (knee_x, 68), (foot_x, 70), light=light, base=base, thickness=3)
            _draw_joint(draw, knee_x, 68, radius=2, color=base)


def _render_death_frame(index: int) -> Image.Image:
    image, draw = new_canvas(FRAME_WIDTH, FRAME_HEIGHT)

    if index == 0:
        # Ajoelhando: tronco e crânio caem, espada escapa da mão.
        draw.ellipse((14, 68, 50, 78), fill=(8, 10, 18, 110))
        _draw_collapsed_legs(draw, spread=0)
        bob = 14
        _draw_pelvis_cloth(draw, bob, 0)
        _draw_ribcage(draw, bob)
        # Braço livre caindo.
        _draw_arm_bones(draw, (21, 47), (16, 56), (17, 65), hand_radius=2, darker=True)
        # Espada largada ao lado.
        _draw_rusty_sword(draw, 50, 67, 12, length=15)
        _draw_arm_bones(draw, (43, 47), (46, 55), (44, 63), hand_radius=2)
        # Crânio pende para a frente.
        _draw_skull_front(draw, bob + 1, glow=2)
        return image

    if index == 1:
        # Desabando de lado: tronco desce, pernas se abrem, braços no chão.
        draw.ellipse((12, 68, 52, 78), fill=(8, 10, 18, 108))
        _draw_collapsed_legs(draw, spread=1)
        _draw_rusty_sword(draw, 50, 70, 6, length=14)
        bob = 21
        _draw_pelvis_cloth(draw, 16, -2)
        _draw_ribcage(draw, bob)
        _draw_arm_bones(draw, (21, 54), (15, 62), (12, 70), hand_radius=2, darker=True)
        _draw_arm_bones(draw, (43, 54), (49, 62), (52, 70), hand_radius=2)
        _draw_skull_front(draw, bob + 3, glow=2)
        # Pequenas rachaduras/poeira do impacto.
        for dx, dy in ((24, 67), (38, 65), (33, 73)):
            draw.point((dx, dy), fill=rgba(BONE_SHADOW))
        return image

    # Quadros 2 e 3: ossada espalhada no chão (o segundo já assentou).
    settled = index >= 3
    drop = 1 if settled else 0
    draw.ellipse((11, 67, 53, 79), fill=(8, 10, 18, 112))

    # Ossos longos espalhados.
    bones = [
        ((14, 71), (27, 67), BONE_MID),
        ((36, 73), (51, 69), BONE),
        ((19, 76), (38, 75), BONE_MID),
        ((40, 65), (52, 64), BONE_MID),
    ]
    for i, (start, end, base) in enumerate(bones):
        offset = drop if i % 2 == 0 else 0
        s = (start[0], start[1] + offset)
        e = (end[0], end[1] + offset)
        _draw_bone_segment(draw, s, e, light=BONE_LIGHT, base=base, thickness=3)
        _draw_joint(draw, s[0], s[1], radius=2, color=base)
        _draw_joint(draw, e[0], e[1], radius=2, color=base)

    # Pelve/tanga esfarrapada no centro.
    cloth = [(27, 63 + drop), (43, 62 + drop), (46, 68 + drop), (40, 71 + drop), (34, 68 + drop), (28, 71 + drop), (25, 67 + drop)]
    pixel_poly(draw, cloth, fill=rgba(CLOTH), outline=OUTLINE)
    pixel_line(draw, [(29, 65 + drop), (35, 68 + drop)], fill=rgba(CLOTH_LIGHT))
    pixel_line(draw, [(39, 64 + drop), (42, 68 + drop)], fill=rgba(CLOTH_DARK))
    draw.point((37, 67 + drop), fill=rgba(CLOTH_DEEP))

    # Caixa torácica tombada sobre o tecido.
    draw.ellipse((30, 53 + drop, 51, 65 + drop), fill=rgba("#1b1622"), outline=OUTLINE)
    for offset in (0, 3, 6):
        ry = 55 + drop + offset
        pixel_line(draw, [(33, ry), (47, ry - 1)], fill=rgba(BONE), width=2)
        pixel_line(draw, [(34, ry - 1), (42, ry - 1)], fill=rgba(BONE_LIGHT))
        pixel_line(draw, [(34, ry + 1), (46, ry)], fill=rgba(BONE_SHADOW))
    pixel_line(draw, [(40, 53 + drop), (40, 65 + drop)], fill=rgba(BONE_MID), width=2)

    # Crânio tombado à esquerda, olhando para o observador.
    _draw_skull_front(draw, 42 + drop, glow=1 if settled else 2)
    if settled:
        # Últimos fragmentos assentando.
        draw.point((48, 72), fill=rgba(BONE_LIGHT))
        draw.point((24, 72), fill=rgba(BONE))
        draw.point((31, 74), fill=rgba(BONE_SHADOW))
    return image


def _build_sheet(mode: str) -> Image.Image:
    if mode == "death":
        frame_count = 4
        sheet = Image.new("RGBA", (FRAME_WIDTH * frame_count, FRAME_HEIGHT * 4), (0, 0, 0, 0))
        for row, _direction in enumerate(SKELETON_DIRECTIONS):
            for column in range(frame_count):
                sheet.paste(_render_death_frame(column), (column * FRAME_WIDTH, row * FRAME_HEIGHT))
        return sheet

    frame_count = 6 if mode == "walk" else 4
    sheet = Image.new("RGBA", (FRAME_WIDTH * frame_count, FRAME_HEIGHT * 4), (0, 0, 0, 0))
    for row, direction in enumerate(SKELETON_DIRECTIONS):
        view = "front" if direction in ("se", "sw") else "back"
        mirror = direction in ("sw", "nw")
        for column in range(frame_count):
            frame = _render_standing(view, mode, column)
            if mirror:
                frame = ImageOps.mirror(frame)
            sheet.paste(frame, (column * FRAME_WIDTH, row * FRAME_HEIGHT))
    return sheet


# ---------------------------------------------------------------------------
# Efeitos de combate
# ---------------------------------------------------------------------------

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
    characters_dir = assets_dir / "characters"
    for mode in ("idle", "walk", "attack", "death"):
        path = characters_dir / f"skeleton_{mode}.png"
        save_png(_build_sheet(mode), path)
        generated.append(str(path.relative_to(assets_dir.parent)))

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
