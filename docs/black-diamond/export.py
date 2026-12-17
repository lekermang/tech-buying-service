import bpy
import math
import json
from pathlib import Path
from mathutils import Vector

from math import sin, cos, pi

# ============================================================
# GRAND ROYAL CLUB
# BLACK DIAMOND - 3D STUDIO V1
# ============================================================

ROOT = Path(__file__).parent

for folder in ["Blender", "GLB", "Renders", "Data"]:
    (ROOT / folder).mkdir(parents=True, exist_ok=True)

SCENE = bpy.data.scenes.new("GRAND ROYAL - BLACK DIAMOND")
bpy.context.window.scene = SCENE

SCENE.unit_settings.system = 'METRIC'
SCENE.render.engine = 'CYCLES'
SCENE.cycles.samples = 64
SCENE.cycles.use_denoising = False

SCENE.render.resolution_x = 1920
SCENE.render.resolution_y = 1080
SCENE.render.resolution_percentage = 100

SCENE.frame_start = 1
SCENE.frame_end = 150
SCENE.render.fps = 30

# ============================================================
# COLLECTIONS
# ============================================================

def collection(name):
    c = bpy.data.collections.new(name)
    SCENE.collection.children.link(c)
    return c

TABLE = collection("01 - ROYAL TABLE")
CARDS = collection("02 - PLAYING CARDS")
CHAIRS = collection("03 - LEATHER CHAIRS")
ROOM = collection("04 - ROYAL INTERIOR")
DECOR = collection("05 - JEWELRY AND GIFTS")
LIGHTS = collection("06 - LIGHTING")
CAMERAS = collection("07 - CAMERAS")

def move_to(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj

# ============================================================
# MATERIALS
# ============================================================

def material(name, color, metallic=0, roughness=0.4):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True

    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = roughness

    return m

GOLD = material(
    "18K Champagne Gold",
    (0.83, 0.53, 0.19), 0.95, 0.23
)

DARK_GOLD = material(
    "Antique Gold",
    (0.38, 0.21, 0.06), 0.85, 0.32
)

BLACK = material(
    "Black Piano Lacquer",
    (0.012, 0.014, 0.018), 0.35, 0.18
)

LEATHER = material(
    "Italian Black Leather",
    (0.023, 0.019, 0.016), 0, 0.48
)

VELVET = material(
    "Royal Emerald Velvet",
    (0.012, 0.105, 0.063), 0, 0.88
)

IVORY = material(
    "Premium Ivory Card Stock",
    (0.91, 0.87, 0.75), 0, 0.37
)

RED = material(
    "Burgundy Card Ink",
    (0.42, 0.009, 0.018), 0, 0.42
)

INK = material(
    "Black Card Ink",
    (0.008, 0.009, 0.012), 0, 0.42
)

MARBLE = material(
    "Black Marble",
    (0.018, 0.023, 0.029), 0.1, 0.23
)

WALL = material(
    "Charcoal Wall Panels",
    (0.035, 0.033, 0.038), 0, 0.65
)

CRYSTAL = material(
    "Diamond Crystal",
    (0.75, 0.88, 0.98), 0.15, 0.08
)

cp = CRYSTAL.node_tree.nodes.get("Principled BSDF")
cp.inputs["Transmission Weight"].default_value = 0.95
cp.inputs["IOR"].default_value = 2.417

# Procedural surface detail

def add_grain(mat, scale, strength, distance):
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    p = nodes.get("Principled BSDF")

    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = 3

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance

    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], p.inputs["Normal"])

add_grain(LEATHER, 180, 0.28, 0.003)
add_grain(VELVET, 350, 0.17, 0.001)
add_grain(IVORY, 220, 0.08, 0.0005)

# ============================================================
# GEOMETRY HELPERS
# ============================================================

def finish(obj, name, mat, col, smooth=False):
    obj.name = name

    if mat:
        obj.data.materials.append(mat)

    move_to(obj, col)

    if smooth and obj.type == 'MESH':
        for poly in obj.data.polygons:
            poly.use_smooth = True

    return obj

def bevel(obj, width, segments=2):
    mod = obj.modifiers.new("Precision rounded edges", 'BEVEL')
    mod.width = width
    mod.segments = segments

    mod = obj.modifiers.new("Weighted normals", 'WEIGHTED_NORMAL')
    return obj

def box(name, loc, size, mat, col, rounding=0.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.dimensions = size

    bpy.ops.object.transform_apply(
        location=False,
        rotation=False,
        scale=True
    )

    finish(obj, name, mat, col)

    if rounding > 0:
        bevel(obj, rounding)

    return obj

def cylinder(name, loc, radius, depth, mat, col, vertices=48):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices,
        radius=radius,
        depth=depth,
        location=loc
    )

    obj = finish(
        bpy.context.object, name, mat, col, True
    )

    bevel(obj, 0.008, 3)
    return obj

def ellipse(name, a, b, z, depth, mat, col):
    obj = cylinder(name, (0, 0, z), 1, depth, mat, col, 96)
    obj.scale = (a, b, 1)

    bpy.ops.object.transform_apply(
        location=False,
        rotation=False,
        scale=True
    )

    return obj

def curve_tube(name, points, radius, mat, col, closed=False):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D'
    data.resolution_u = 12
    data.bevel_depth = radius
    data.bevel_resolution = 1

    spline = data.splines.new('POLY')
    spline.points.add(len(points) - 1)

    for p, xyz in zip(spline.points, points):
        p.co = (*xyz, 1)

    spline.use_cyclic_u = closed

    obj = bpy.data.objects.new(name, data)
    col.objects.link(obj)
    data.materials.append(mat)

    return obj

def oval_ring(name, a, b, z, radius, mat, col):
    points = [
        (
            a * cos(i * 2 * pi / 96),
            b * sin(i * 2 * pi / 96),
            z
        )
        for i in range(96)
    ]

    return curve_tube(
        name, points, radius, mat, col, True
    )

def text_obj(name, body, loc, size, mat, col):
    data = bpy.data.curves.new(name, 'FONT')
    data.body = body
    data.size = size
    data.align_x = 'CENTER'
    data.align_y = 'CENTER'
    data.extrude = 0.0002

    obj = bpy.data.objects.new(name, data)
    col.objects.link(obj)
    obj.location = loc
    data.materials.append(mat)

    return obj

# ============================================================
# ROYAL TABLE
# ============================================================

ellipse(
    "Table pedestal base",
    0.72, 0.48, 0.10, 0.15,
    BLACK, TABLE
)

oval_ring(
    "Pedestal gold border",
    0.69, 0.45, 0.17, 0.018,
    GOLD, TABLE
)

ellipse(
    "Central pedestal",
    0.36, 0.28, 0.47, 0.65,
    BLACK, TABLE
)

for i in range(32):
    t = i * 2 * pi / 32

    curve_tube(
        "Pedestal gold flute %02d" % i,
        [
            (0.34*cos(t), 0.26*sin(t), 0.20),
            (0.34*cos(t), 0.26*sin(t), 0.76)
        ],
        0.009, GOLD, TABLE
    )

ellipse(
    "Main table body",
    1.65, 1.02, 0.84, 0.18,
    BLACK, TABLE
)

ellipse(
    "Leather padded surface",
    1.67, 1.04, 0.955, 0.14,
    LEATHER, TABLE
)

ellipse(
    "Recessed velvet playing surface",
    1.43, 0.80, 1.025, 0.025,
    VELVET, TABLE
)

oval_ring(
    "Outer champagne gold trim",
    1.65, 1.02, 0.965, 0.018,
    GOLD, TABLE
)

oval_ring(
    "Inner champagne gold trim",
    1.445, 0.815, 1.035, 0.012,
    GOLD, TABLE
)

oval_ring(
    "Decorative fine line",
    1.34, 0.71, 1.04, 0.0025,
    DARK_GOLD, TABLE
)

# Individual leather stitches

for i in range(144):
    t = i * 2 * pi / 144
    t2 = t + 0.012

    curve_tube(
        "Leather stitch %03d" % i,
        [
            (1.55*cos(t), 0.92*sin(t), 1.029),
            (1.55*cos(t2), 0.92*sin(t2), 1.029)
        ],
        0.002, DARK_GOLD, TABLE
    )

text_obj(
    "Table royal branding",
    "GRAND ROYAL CLUB",
    (0, 0.37, 1.041),
    0.075, GOLD, TABLE
)

text_obj(
    "Table collection branding",
    "B L A C K   D I A M O N D",
    (0, 0.27, 1.041),
    0.025, DARK_GOLD, TABLE
)

# ============================================================
# CARD GEOMETRY
# ============================================================

CARD_W = 0.063
CARD_H = 0.088
CARD_T = 0.0008

def card_parent(obj, parent):
    obj.parent = parent
    return obj

def suit_symbol(suit, x, y, z, scale, mat, parent):
    pts = []

    if suit == "D":
        pts = [
            (0, 1), (0.68, 0),
            (0, -1), (-0.68, 0)
        ]

    elif suit == "H":
        for i in range(64):
            t = i * 2*pi / 64
            px = 16*sin(t)**3 / 17
            py = (
                13*cos(t) - 5*cos(2*t)
                - 2*cos(3*t) - cos(4*t)
            ) / 17
            pts.append((px, py))

    elif suit == "S":
        for i in range(64):
            t = i * 2*pi / 64
            px = 16*sin(t)**3 / 17
            py = -(
                13*cos(t) - 5*cos(2*t)
                - 2*cos(3*t) - cos(4*t)
            ) / 17
            pts.append((px, py))

    else:
        for i in range(90):
            t = i * 2*pi / 90
            r = 0.70 + 0.25*cos(3*t)
            pts.append((r*cos(t), r*sin(t)))

    mesh = bpy.data.meshes.new("Suit mesh")
    verts = [
        (x + px*scale, y + py*scale, z)
        for px, py in pts
    ]

    mesh.from_pydata(
        verts, [], [tuple(range(len(verts)))]
    )
    mesh.update()

    obj = bpy.data.objects.new("Suit " + suit, mesh)
    CARDS.objects.link(obj)
    mesh.materials.append(mat)
    card_parent(obj, parent)

    if suit in ("S", "C"):
        stem = box(
            "Suit stem",
            (x, y-scale*0.72, z),
            (scale*0.28, scale*0.65, 0.0001),
            mat, CARDS, 0
        )
        card_parent(stem, parent)

def make_card(rank, suit, loc, angle=0):
    root = bpy.data.objects.new(
        "CARD_" + rank + "_" + suit, None
    )

    CARDS.objects.link(root)

    body = box(
        "Rounded ivory card",
        (0, 0, 0),
        (CARD_W, CARD_H, CARD_T),
        IVORY, CARDS, 0.00035
    )
    card_parent(body, root)

    color = RED if suit in ("H", "D") else INK

    z = CARD_T/2 + 0.00012

    top = text_obj(
        "Upper rank", rank,
        (-0.022, 0.033, z),
        0.010, color, CARDS
    )
    card_parent(top, root)

    bottom = text_obj(
        "Lower rank", rank,
        (0.022, -0.033, z),
        0.010, color, CARDS
    )
    bottom.rotation_euler.z = pi
    card_parent(bottom, root)

    suit_symbol(
        suit, -0.022, 0.023, z,
        0.0045, color, root
    )

    suit_symbol(
        suit, 0.022, -0.023, z,
        0.0045, color, root
    )

    if rank.isdigit():
        n = int(rank)

        for i in range(n):
            col = i % 2
            row = i // 2

            px = -0.012 if col == 0 else 0.012
            py = 0.022 - row * 0.011

            suit_symbol(
                suit, px, py, z,
                0.0055, color, root
            )
    else:
        suit_symbol(
            suit, 0, 0.008, z,
            0.012, color, root
        )

        letter = text_obj(
            "Royal rank", rank,
            (0, -0.013, z),
            0.019, GOLD, CARDS
        )
        card_parent(letter, root)

    back = box(
        "Black diamond card back",
        (0, 0, -CARD_T/2-0.00005),
        (0.059, 0.084, 0.0001),
        BLACK, CARDS, 0
    )
    card_parent(back, root)

    emblem = text_obj(
        "Card back GRC",
        "GRC",
        (0, 0, -CARD_T/2-0.0002),
        0.014, GOLD, CARDS
    )
    emblem.rotation_euler.x = pi
    card_parent(emblem, root)

    root.location = loc
    root.rotation_euler.z = angle

    return root

# LEATHER CHAIRS
# ============================================================

def chair(index, x, y, angle):
    root = bpy.data.objects.new(
        "Royal chair %02d" % index, None
    )
    CHAIRS.objects.link(root)

    def part(name, loc, size, mat, rounding):
        obj = box(
            name, loc, size, mat,
            CHAIRS, rounding
        )
        obj.parent = root
        return obj

    part(
        "Leather seat",
        (0, 0, 0.48),
        (0.55, 0.54, 0.15),
        LEATHER, 0.065
    )

    part(
        "Leather backrest",
        (0, 0.24, 0.88),
        (0.55, 0.14, 0.72),
        LEATHER, 0.065
    )

    for side in (-1, 1):
        part(
            "Armrest",
            (side*0.31, 0, 0.72),
            (0.10, 0.52, 0.10),
            LEATHER, 0.04
        )

        for yy in (-0.20, 0.20):
            part(
                "Gold chair leg",
                (side*0.21, yy, 0.24),
                (0.055, 0.055, 0.45),
                GOLD, 0.012
            )

    for row in range(4):
        for col in range(4):
            obj = cylinder(
                "Upholstery button",
                (
                    -0.18+col*0.12,
                    0.164,
                    0.65+row*0.13
                ),
                0.012, 0.012,
                DARK_GOLD, CHAIRS, 24
            )
            obj.rotation_euler.x = pi/2
            obj.parent = root

    root.location = (x, y, 0)
    root.rotation_euler.z = angle

for i in range(6):
    t = i * 2*pi/6
    x = 2.02*cos(t)
    y = 1.48*sin(t)

    chair(i, x, y, math.atan2(-x, y))

# ============================================================
# ROYAL INTERIOR
# ============================================================

box(
    "Black marble floor",
    (0, 0, -0.075),
    (8, 8, 0.15),
    MARBLE, ROOM, 0
)

for i in range(-4, 5):
    box(
        "Floor brass inlay X",
        (i*0.8, 0, 0.001),
        (0.008, 7.8, 0.002),
        DARK_GOLD, ROOM, 0
    )

    box(
        "Floor brass inlay Y",
        (0, i*0.8, 0.001),
        (7.8, 0.008, 0.002),
        DARK_GOLD, ROOM, 0
    )

box(
    "Rear wall",
    (0, 3.65, 1.9),
    (8, 0.18, 3.8),
    WALL, ROOM
)

for side in (-1, 1):
    box(
        "Side wall",
        (side*3.9, 0, 1.9),
        (0.18, 7.3, 3.8),
        WALL, ROOM
    )

for i in range(-3, 4):
    x = i * 1.05

    box(
        "Raised wall panel",
        (x, 3.52, 1.9),
        (0.92, 0.12, 3.0),
        BLACK, ROOM, 0.035
    )

    for dx in (-0.43, 0.43):
        box(
            "Vertical wall gold trim",
            (x+dx, 3.43, 1.9),
            (0.018, 0.025, 2.94),
            GOLD, ROOM, 0.003
        )

for x in (-3.15, 3.15):
    for y in (-2.5, 2.8):
        cylinder(
            "Marble architectural column",
            (x, y, 1.8),
            0.16, 3.6,
            MARBLE, ROOM
        )

        for z in (0.12, 3.48):
            cylinder(
                "Gold column capital",
                (x, y, z),
                0.22, 0.15,
                GOLD, ROOM
            )

logo = text_obj(
    "Grand Royal wall logo",
    "GRAND ROYAL",
    (0, 3.40, 2.8),
    0.32, GOLD, ROOM
)
logo.rotation_euler.x = pi/2

subtitle = text_obj(
    "Club wall subtitle",
    "P R I V A T E   C L U B",
    (0, 3.39, 2.45),
    0.095, GOLD, ROOM
)
subtitle.rotation_euler.x = pi/2

# ============================================================
# CRYSTAL CHANDELIER
# ============================================================

for tier in range(3):
    radius = 0.55 - tier*0.13
    z = 3.35 - tier*0.18

    oval_ring(
        "Chandelier gold ring",
        radius, radius, z,
        0.018, GOLD, DECOR
    )

    for i in range(24):
        t = i*2*pi/24

        bpy.ops.mesh.primitive_ico_sphere_add(
            subdivisions=1,
            radius=0.055,
            location=(
                radius*cos(t),
                radius*sin(t),
                z-0.075
            )
        )

        obj = finish(
            bpy.context.object,
            "Faceted chandelier crystal",
            CRYSTAL, DECOR
        )
        obj.scale.z = 1.8

# ============================================================
# LIGHTING
# ============================================================

def area_light(name, loc, target, power, size, color):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy = power
    data.shape = 'DISK'
    data.size = size
    data.color = color

    obj = bpy.data.objects.new(name, data)
    LIGHTS.objects.link(obj)
    obj.location = loc

    obj.rotation_euler = (
        Vector(target)-obj.location
    ).to_track_quat('-Z', 'Y').to_euler()

    return obj

area_light(
    "Main cinematic softbox",
    (0, -1.5, 3.8),
    (0, 0, 1),
    850, 3.0,
    (1.0, 0.87, 0.72)
)

area_light(
    "Cool edge light",
    (-3, 0.5, 2.8),
    (0, 0, 1),
    450, 2.0,
    (0.65, 0.78, 1.0)
)

area_light(
    "Warm gold rim",
    (2.8, 1.8, 3.0),
    (0, 0, 1),
    650, 2.0,
    (1.0, 0.72, 0.42)
)

area_light(
    "Rear wall illumination",
    (0, 2.2, 3.4),
    (0, 3.5, 2.2),
    280, 2.5,
    (1.0, 0.85, 0.62)
)

SCENE.world = bpy.data.worlds.new("Royal ambient")
SCENE.world.use_nodes = True

bg = SCENE.world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.15, 0.18, 0.23, 1)
bg.inputs[1].default_value = 0.25

# ============================================================
# CAMERAS
# ============================================================

def camera(name, loc, target, lens):
    data = bpy.data.cameras.new(name)
    data.lens = lens

    obj = bpy.data.objects.new(name, data)
    CAMERAS.objects.link(obj)
    obj.location = loc

    obj.rotation_euler = (
        Vector(target)-obj.location
    ).to_track_quat('-Z', 'Y').to_euler()

    return obj

hero = camera(
    "01 - Cinematic presentation",
    (3.9, -5.2, 3.7),
    (0, 0.25, 1.25),
    38
)

desktop = camera(
    "02 - Desktop gameplay",
    (0, -2.65, 3.6),
    (0, 0, 1.02),
    40
)

mobile = camera(
    "03 - Mobile gameplay",
    (0, -1.9, 4.2),
    (0, 0, 1.02),
    35
)

SCENE.camera = hero
SCENE.frame_set(100)

# ============================================================

# Web exports: exact V1 geometry, only static environment. Origin at felt.
from mathutils import Matrix
from collections import defaultdict
out = ROOT / 'assets'
out.mkdir(exist_ok=True)
bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()
xf = Matrix.Diagonal((1.32, 1.37, 1.32, 1.0)) @ Matrix.Translation((0,0,-1.0375))
web = collection('WEB EXPORT')
def combine(col, label):
    by_mat = defaultdict(list)
    for obj in list(col.all_objects):
        if obj.type not in {'MESH','CURVE','FONT'}: continue
        ev = obj.evaluated_get(deps)
        mesh = bpy.data.meshes.new_from_object(ev, depsgraph=deps)
        # Bake object transforms to match existing in-game coordinates.
        mesh.transform(xf @ ev.matrix_world)
        copy = bpy.data.objects.new(obj.name, mesh)
        web.objects.link(copy)
        mat = mesh.materials[0] if mesh.materials else None
        by_mat[mat.name if mat else 'default'].append(copy)
    joined = []
    for name, objs in by_mat.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs)>1: bpy.ops.object.join()
        ob=objs[0]
        ob.name=label+'__'+name
        joined.append(ob)
    return joined

objects = {'table':combine(TABLE, 'Table'), 'chairs':combine(CHAIRS,'Chairs'), 'room':combine(ROOM,'Interior'), 'chandelier':combine(DECOR,'Chandelier')}
def export(name, keys):
    bpy.ops.object.select_all(action='DESELECT')
    for key in keys:
        for obj in objects[key]:
            obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out / name),export_format='GLB',use_selection=True,use_active_scene=True,export_animations=False,export_cameras=False,export_lights=False)
    print('EXPORTED',name,(out/name).stat().st_size,flush=True)
export('black-diamond-table.glb',['table'])
export('black-diamond-hall.glb',['chairs','room'])
export('black-diamond-chandelier.glb',['chandelier'])
# Restore clean scene for a visual preview of the same V1 model.
for obj in list(web.objects): bpy.data.objects.remove(obj,do_unlink=True)
bpy.data.collections.remove(web)
SCENE.render.resolution_x=1100
SCENE.render.resolution_y=650
SCENE.cycles.samples=12
SCENE.cycles.use_denoising=False
SCENE.render.image_settings.file_format='PNG'
SCENE.camera=hero
SCENE.render.filepath=str(out/'black-diamond-preview.png')
bpy.ops.render.render(write_still=True)
print('COMPLETE',flush=True)
