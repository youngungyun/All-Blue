"""All Blue 수중 로봇(ROV) 개념 3D 모델을 만든다. 웹 대시보드(three.js)에서 띄울 용도다.

실행 (Blender 5.2):
    명령줄: blender --background --python build_rov_model.py -- <출력 폴더> [미리보기 폴더]
    화면 안: Scripting 탭에서 이 파일을 열고 Run Script. 지금 장면을 비우고 모델만 만든다(파일은 쓰지 않음).

결과:
    <출력 폴더>/rov-concept.blend   편집용
    <출력 폴더>/rov-concept.glb     three.js용 (Y-up, 단위 m)
    [미리보기 폴더]/rov-*.png        렌더 미리보기 (주면 만든다)

치수와 관절 구조는 `cad/components/manipulator`(FreeCAD 개념 모델)를 따른다.
    - 좌표계: 원점 = 본체 중심, +X = 전방(카메라·로봇팔 쪽), +Z = 위 (glTF로 내보내면 three.js에서 +X 전방, +Y 위)
    - 본체 지름 120 mm, 원통 길이 300 mm (GIVEN, 참조 형상)
    - 로봇팔: J1(Z) → J2(Y) → J3(Y) → 3지 그리퍼, 링크 100/100 mm, 손가락 50 mm (TEMP)
겉모양은 중간발표 자료(흰색 어뢰형 몸체, 전면 카메라·LED, 하부 포집망, 후면 추진기 4개, 상부 테더)를 따른 임의 디자인이다.
로봇 실물이 정해지면 아래 치수 상수만 고쳐 다시 만든다.

three.js에서 관절을 움직일 수 있도록 관절마다 빈 노드(Empty)를 두고 하위 부품을 자식으로 단다.
    Arm_J1_BaseYaw(Z) > Arm_J2_ShoulderPitch(Y) > Arm_J3_ElbowPitch(Y) > Gripper > Finger_n_Hinge(Z)
"""

import math
import os
import sys

import bmesh
import bpy

# ---------------------------------------------------------------------------
# 치수 (m). cad/components/manipulator/README.md의 Params와 같은 이름을 쓴다.
# ---------------------------------------------------------------------------
MM = 0.001

HULL_R = 60 * MM            # hull_d / 2 (GIVEN)
HULL_LEN = 300 * MM         # hull_len (GIVEN)
NOSE_LEN = 45 * MM          # 앞 반구를 X로 눌러 쓴 길이 (ASSUMED)
TAIL_LEN = 60 * MM          # 뒤 원뿔 길이 (ASSUMED)
TAIL_END_R = 30 * MM        # 뒤 원뿔 끝 반지름 (ASSUMED)

MOUNT_X = 50 * MM           # mount_x (ASSUMED)
BRACKET = (60 * MM, 50 * MM, 12 * MM)  # bracket_lx, ly, h (ASSUMED)
J1_R, J1_H = 20 * MM, 25 * MM
J2_DROP = 20 * MM
YOKE_T = 6 * MM
HUB_R, HUB_W = 14 * MM, 36 * MM
LINK1_LEN = LINK2_LEN = 100 * MM
LINK_W, LINK_T = 16 * MM, 12 * MM
GB_LEN = 20 * MM
PALM_R, PALM_H = 22 * MM, 15 * MM
HINGE_R = 18 * MM
FINGER_LEN, FINGER_W, FINGER_T = 50 * MM, 8 * MM, 5 * MM

# 기본 자세 (POSE). J2 + J3 = 90°이면 그리퍼가 수직 하향이다.
J1_DEG, J2_DEG, J3_DEG, GRIP_DEG = 0, 30, 60, 26

THRUSTER_OFFSET = 55 * MM   # 추진기 중심의 Y·Z 거리 (X자 배치, ASSUMED)
THRUSTER_R = 28 * MM
THRUSTER_LEN = 45 * MM

NET_SIZE = (120 * MM, 90 * MM, 70 * MM)  # 포집망 가로·세로·깊이 (ASSUMED)
NET_CENTER_X = -65 * MM                  # 로봇팔 뒤쪽 하부

TETHER_X = -80 * MM


# ---------------------------------------------------------------------------
# 재질
# ---------------------------------------------------------------------------
def make_material(name, color, metallic=0.0, roughness=0.5, emission=None, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission[0], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission[1]
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        # 4.2+ EEVEE와 glTF 내보내기가 투명으로 다루게 한다. 이전 버전 속성도 함께 둔다.
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
        if hasattr(mat, "blend_method"):
            try:
                mat.blend_method = "BLEND"
            except (AttributeError, TypeError):
                pass
    # Workbench 미리보기용 색
    mat.diffuse_color = (*color, alpha)
    return mat


MAT = {}


def init_materials():
    MAT["hull"] = make_material("Hull_White", (0.86, 0.87, 0.88), roughness=0.35)
    MAT["dark"] = make_material("Trim_Dark", (0.05, 0.055, 0.06), metallic=0.3, roughness=0.45)
    MAT["metal"] = make_material("Metal_Gray", (0.45, 0.47, 0.5), metallic=0.8, roughness=0.35)
    MAT["accent"] = make_material("Accent_Yellow", (0.95, 0.68, 0.08), roughness=0.4)
    MAT["glass"] = make_material("Lens_Glass", (0.01, 0.02, 0.05), metallic=0.2, roughness=0.05)
    MAT["led"] = make_material("LED", (1.0, 0.98, 0.9), emission=((1.0, 0.97, 0.88), 6.0))
    MAT["net"] = make_material("Net", (0.04, 0.045, 0.05), metallic=0.4, roughness=0.6)


# ---------------------------------------------------------------------------
# 도우미
# ---------------------------------------------------------------------------
def active_object():
    """방금 만든(활성) 오브젝트. Blender 화면의 텍스트 편집기에서 실행해도 동작하도록 view_layer에서 읽는다."""
    return bpy.context.view_layer.objects.active


def select_only(obj):
    for other in bpy.context.view_layer.objects:
        other.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def finish(obj, name, material, parent=None, location=None, rotation=None, smooth_angle=None, bevel=None):
    """이름·재질·부모·로컬 위치를 정한다. 부모를 먼저 달고 로컬 좌표로 놓는다."""
    obj.name = name
    if obj.data is not None and material is not None:
        obj.data.materials.clear()
        obj.data.materials.append(material)
    if parent is not None:
        obj.parent = parent
    if location is not None:
        obj.location = location
    if rotation is not None:
        obj.rotation_euler = rotation
    if bevel is not None:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    if smooth_angle is not None:
        select_only(obj)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_angle))
    return obj


def cylinder(name, material, radius, depth, axis="X", vertices=32, fill="NGON", **kw):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, end_fill_type=fill)
    obj = active_object()
    rot = {"X": (0, math.pi / 2, 0), "Y": (math.pi / 2, 0, 0), "Z": (0, 0, 0)}[axis]
    # 축 회전은 메시에 굳혀서, 오브젝트 회전은 자세용으로 비워 둔다.
    obj.rotation_euler = rot
    select_only(obj)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    kw.setdefault("smooth_angle", 40)
    return finish(obj, name, material, **kw)


def box(name, material, size, **kw):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = active_object()
    obj.scale = size
    select_only(obj)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    kw.setdefault("bevel", min(size) * 0.25)
    return finish(obj, name, material, **kw)


def empty(name, parent=None, location=(0, 0, 0), rotation=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "ARROWS"
    obj.empty_display_size = 0.03
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = location
    obj.rotation_euler = rotation
    return obj


# ---------------------------------------------------------------------------
# 본체
# ---------------------------------------------------------------------------
def build_hull(root):
    cylinder("Hull_Body", MAT["hull"], HULL_R, HULL_LEN, vertices=48, parent=root)

    # 앞 반구(전면부). 구를 X로 눌러 원통 앞에 붙인다.
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=HULL_R)
    nose = active_object()
    nose.scale = (NOSE_LEN / HULL_R, 1, 1)
    select_only(nose)
    bpy.ops.object.transform_apply(scale=True)
    finish(nose, "Hull_Nose", MAT["hull"], parent=root, location=(HULL_LEN / 2, 0, 0), smooth_angle=60)

    # 뒤 원뿔(후면부). 끝이 -X를 향한다.
    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=HULL_R, radius2=TAIL_END_R, depth=TAIL_LEN)
    tail = active_object()
    tail.rotation_euler = (0, -math.pi / 2, 0)
    select_only(tail)
    bpy.ops.object.transform_apply(rotation=True)
    finish(tail, "Hull_Tail", MAT["hull"], parent=root,
           location=(-HULL_LEN / 2 - TAIL_LEN / 2, 0, 0), smooth_angle=40)

    # 이음매 띠: 원통을 세 구간으로 나눠 보이게 한다.
    for index, x in enumerate((-HULL_LEN / 6, HULL_LEN / 6)):
        cylinder(f"Hull_Seam_{index + 1}", MAT["dark"], HULL_R + 0.6 * MM, 3 * MM, vertices=48,
                 parent=root, location=(x, 0, 0))

    # 옆면 점검창(양쪽)
    for side, y in (("L", 1), ("R", -1)):
        box(f"Hull_Hatch_{side}", MAT["dark"], (40 * MM, 2 * MM, 8 * MM),
            parent=root, location=(-HULL_LEN / 3, y * (HULL_R + 0.3 * MM), 12 * MM))


def build_front(root):
    """전면부: 카메라와 LED 2개."""
    nose_tip = HULL_LEN / 2 + NOSE_LEN
    cylinder("Camera_Bezel", MAT["dark"], 32 * MM, 12 * MM, parent=root, location=(nose_tip - 4 * MM, 0, 0))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=24 * MM)
    lens = active_object()
    lens.scale = (0.45, 1, 1)
    select_only(lens)
    bpy.ops.object.transform_apply(scale=True)
    finish(lens, "Camera_Lens", MAT["glass"], parent=root, location=(nose_tip + 2 * MM, 0, 0), smooth_angle=80)

    # LED: 카메라 아래 양옆. 반구 표면에 맞춰 X 위치를 계산한다.
    for side, y in (("L", 1), ("R", -1)):
        led_y, led_z = y * 36 * MM, -28 * MM
        r = math.hypot(led_y, led_z)
        x = HULL_LEN / 2 + NOSE_LEN * math.sqrt(max(0.0, 1 - (r / HULL_R) ** 2))
        cylinder(f"LED_Housing_{side}", MAT["dark"], 9 * MM, 6 * MM, parent=root, location=(x - 1 * MM, led_y, led_z))
        cylinder(f"LED_{side}", MAT["led"], 6 * MM, 2 * MM, parent=root, location=(x + 2.2 * MM, led_y, led_z))


def build_thrusters(root):
    """후면부: 덕트형 추진기 4개를 X자로 배치한다."""
    x = -HULL_LEN / 2 - TAIL_LEN + 5 * MM
    for index, (sy, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1)), start=1):
        y, z = sy * THRUSTER_OFFSET, sz * THRUSTER_OFFSET
        group = empty(f"Thruster_{index}", parent=root, location=(x, y, z))

        duct = cylinder(f"Thruster_{index}_Duct", MAT["dark"], THRUSTER_R, THRUSTER_LEN, fill="NOTHING", parent=group)
        solid = duct.modifiers.new("Solidify", "SOLIDIFY")
        solid.thickness = 4 * MM
        cylinder(f"Thruster_{index}_Rim", MAT["accent"], THRUSTER_R + 0.8 * MM, 4 * MM, fill="NOTHING",
                 parent=group, location=(-THRUSTER_LEN / 2 + 2 * MM, 0, 0)).modifiers.new("Solidify", "SOLIDIFY").thickness = 2 * MM
        cylinder(f"Thruster_{index}_Hub", MAT["metal"], 8 * MM, 20 * MM, vertices=24, parent=group)
        for blade in range(3):
            angle = blade * 2 * math.pi / 3
            box(f"Thruster_{index}_Blade_{blade + 1}", MAT["metal"], (3 * MM, 20 * MM, 7 * MM), bevel=0.8 * MM,
                parent=group, location=(0, 13 * MM * math.cos(angle), 13 * MM * math.sin(angle)),
                rotation=(angle + math.radians(20), 0, 0))

        # 지지대: 꼬리 원뿔 표면에서 덕트 안쪽까지
        dist = math.hypot(y, z)
        tail_r = HULL_R - (HULL_R - TAIL_END_R) * ((-HULL_LEN / 2 - x) / TAIL_LEN)
        inner = dist - THRUSTER_R
        length = inner - tail_r + 6 * MM
        center = (tail_r + inner) / 2
        box(f"Thruster_{index}_Strut", MAT["dark"], (10 * MM, length, 4 * MM), bevel=0.8 * MM,
            parent=root, location=(x, center * sy / math.sqrt(2), center * sz / math.sqrt(2)),
            rotation=(math.atan2(sz, sy) - math.pi / 2 + math.pi / 2, 0, 0))


def build_tether(root):
    """상부 테더 케이블 연결부와 케이블 일부."""
    cylinder("Tether_Port", MAT["dark"], 12 * MM, 14 * MM, axis="Z", parent=root,
             location=(TETHER_X, 0, HULL_R + 5 * MM))
    cylinder("Tether_Collar", MAT["accent"], 13 * MM, 4 * MM, axis="Z", parent=root,
             location=(TETHER_X, 0, HULL_R + 12 * MM))

    curve = bpy.data.curves.new("Tether_Curve", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = 6 * MM
    curve.bevel_resolution = 4
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(1)
    p0, p1 = spline.bezier_points
    p0.co = (TETHER_X, 0, HULL_R + 14 * MM)
    p0.handle_left = (TETHER_X, 0, HULL_R)
    p0.handle_right = (TETHER_X, 0, HULL_R + 90 * MM)
    p1.co = (TETHER_X - 110 * MM, 0, HULL_R + 170 * MM)
    p1.handle_left = (TETHER_X - 40 * MM, 0, HULL_R + 150 * MM)
    p1.handle_right = (TETHER_X - 180 * MM, 0, HULL_R + 190 * MM)
    cable = bpy.data.objects.new("Tether_Cable", curve)
    bpy.context.collection.objects.link(cable)
    select_only(cable)
    bpy.ops.object.convert(target="MESH")
    cable = active_object()
    finish(cable, "Tether_Cable", MAT["dark"], parent=root, smooth_angle=60)


def build_net(root):
    """하부 포집망: 테두리와 그물 바구니(윗면 없음)."""
    sx, sy, sz = NET_SIZE
    top_z = -HULL_R - 8 * MM
    group = empty("Net", parent=root, location=(NET_CENTER_X, 0, top_z))

    # 본체와 잇는 받침
    for index, x in enumerate((-sx / 3, sx / 3), start=1):
        box(f"Net_Mount_{index}", MAT["dark"], (10 * MM, 30 * MM, 12 * MM), parent=group, location=(x, 0, 5 * MM))

    # 테두리
    rim = 5 * MM
    for name, size, loc in (
        ("Front", (rim, sy, rim), (sx / 2, 0, 0)),
        ("Back", (rim, sy, rim), (-sx / 2, 0, 0)),
        ("Left", (sx, rim, rim), (0, sy / 2, 0)),
        ("Right", (sx, rim, rim), (0, -sy / 2, 0)),
    ):
        box(f"Net_Rim_{name}", MAT["metal"], size, bevel=1 * MM, parent=group, location=loc)

    # 그물: 칸을 나눈 상자에서 윗면을 지우고 선만 남긴다(Wireframe).
    mesh = bpy.data.meshes.new("Net_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, 0, -sz / 2), verts=bm.verts)
    top = [f for f in bm.faces if f.normal.z > 0.9]
    bmesh.ops.delete(bm, geom=top, context="FACES")
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=7, use_grid_fill=True)
    bm.to_mesh(mesh)
    bm.free()
    net = bpy.data.objects.new("Net_Basket", mesh)
    bpy.context.collection.objects.link(net)
    wire = net.modifiers.new("Wireframe", "WIREFRAME")
    wire.thickness = 1.6 * MM
    wire.use_even_offset = True
    finish(net, "Net_Basket", MAT["net"], parent=group)


def build_arm(root):
    """3관절 로봇팔 + 3지 그리퍼. 관절은 빈 노드로 두어 three.js에서 돌릴 수 있게 한다."""
    mount_z = -HULL_R
    assembly = empty("Arm", parent=root, location=(MOUNT_X, 0, mount_z))
    box("Arm_Base_Bracket", MAT["dark"], BRACKET, parent=assembly, location=(0, 0, -BRACKET[2] / 2))

    # J1: Z축(요)
    j1 = empty("Arm_J1_BaseYaw", parent=assembly, location=(0, 0, -BRACKET[2]),
               rotation=(0, 0, math.radians(J1_DEG)))
    cylinder("Arm_J1_Rotor", MAT["metal"], J1_R, J1_H, axis="Z", parent=j1, location=(0, 0, -J1_H / 2))
    plate_h = J2_DROP + HUB_R
    for side, y in (("L", 1), ("R", -1)):
        box(f"Arm_J1_Yoke_{side}", MAT["dark"], (2 * HUB_R, YOKE_T, plate_h), bevel=1 * MM,
            parent=j1, location=(0, y * (HUB_W / 2 + YOKE_T / 2), -J1_H - plate_h / 2 + HUB_R / 2))

    # J2: Y축(어깨). +각도면 링크가 아래로 내려간다.
    j2 = empty("Arm_J2_ShoulderPitch", parent=j1, location=(0, 0, -J1_H - J2_DROP),
               rotation=(0, math.radians(J2_DEG), 0))
    cylinder("Arm_J2_Hub", MAT["dark"], HUB_R, HUB_W, axis="Y", parent=j2)
    box("Arm_Link1", MAT["hull"], (LINK1_LEN, LINK_W, LINK_T), parent=j2, location=(LINK1_LEN / 2, 0, 0))

    # J3: Y축(팔꿈치)
    j3 = empty("Arm_J3_ElbowPitch", parent=j2, location=(LINK1_LEN, 0, 0),
               rotation=(0, math.radians(J3_DEG), 0))
    cylinder("Arm_J3_Hub", MAT["dark"], HUB_R, HUB_W, axis="Y", parent=j3)
    box("Arm_Link2", MAT["hull"], (LINK2_LEN, LINK_W, LINK_T), parent=j3, location=(LINK2_LEN / 2, 0, 0))

    # 그리퍼: 링크2 끝 + 고정 브래킷. 접근 방향 = 로컬 +X
    box("Gripper_Bracket", MAT["dark"], (GB_LEN, LINK_W, LINK_T), parent=j3,
        location=(LINK2_LEN + GB_LEN / 2, 0, 0))
    gripper = empty("Gripper", parent=j3, location=(LINK2_LEN + GB_LEN, 0, 0))
    cylinder("Gripper_Palm", MAT["metal"], PALM_R, PALM_H, parent=gripper, location=(PALM_H / 2, 0, 0))
    cylinder("Gripper_Palm_Ring", MAT["accent"], PALM_R + 0.6 * MM, 3 * MM, parent=gripper,
             location=(PALM_H - 2 * MM, 0, 0))

    # 손가락 3개(120° 간격). Root가 둘레 방향을 정하고, Hinge의 Z 회전이 벌림 각도다.
    for index in range(3):
        phi = index * 2 * math.pi / 3
        finger_root = empty(f"Finger_{index + 1}", parent=gripper, location=(PALM_H, 0, 0), rotation=(phi, 0, 0))
        hinge = empty(f"Finger_{index + 1}_Hinge", parent=finger_root, location=(0, HINGE_R, 0),
                      rotation=(0, 0, math.radians(GRIP_DEG)))
        cylinder(f"Finger_{index + 1}_Pin", MAT["dark"], 3 * MM, FINGER_W + 2 * MM, axis="Z", vertices=16,
                 parent=hinge)
        box(f"Finger_{index + 1}_Body", MAT["dark"], (FINGER_LEN, FINGER_T, FINGER_W), bevel=1 * MM,
            parent=hinge, location=(FINGER_LEN / 2, 0, 0))
        # 손끝은 안쪽으로 살짝 굽힌다.
        box(f"Finger_{index + 1}_Tip", MAT["dark"], (12 * MM, FINGER_T, FINGER_W), bevel=1 * MM,
            parent=hinge, location=(FINGER_LEN + 4 * MM, -3 * MM, 0), rotation=(0, 0, math.radians(-35)))


# ---------------------------------------------------------------------------
# 미리보기 렌더
# ---------------------------------------------------------------------------
def setup_render():
    scene = bpy.context.scene
    engines = [item.identifier for item in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "BLENDER_WORKBENCH"):
        if engine in engines:
            scene.render.engine = engine
            break
    scene.render.resolution_x, scene.render.resolution_y = 1400, 900
    scene.render.film_transparent = False
    if scene.render.engine == "BLENDER_WORKBENCH":
        scene.display.shading.color_type = "MATERIAL"
        scene.display.shading.light = "STUDIO"

    world = bpy.data.worlds.new("Preview_World")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.03, 0.12, 0.2, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6
    scene.world = world

    def light(name, kind, location, energy, size=1.0):
        data = bpy.data.lights.new(name, kind)
        data.energy = energy
        if kind == "AREA":
            data.size = size
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        obj.location = location
        aim = obj.constraints.new("TRACK_TO")
        aim.target = TARGET
        aim.track_axis = "TRACK_NEGATIVE_Z"
        aim.up_axis = "UP_Y"
        return obj

    light("Key_Light", "AREA", (0.8, 0.6, 1.0), 120, 1.2)
    light("Fill_Light", "AREA", (-0.6, -0.9, 0.4), 50, 1.5)
    light("Rim_Light", "AREA", (-0.9, 0.5, 0.9), 60, 1.0)

    cam_data = bpy.data.cameras.new("Preview_Camera")
    cam_data.lens = 50
    cam = bpy.data.objects.new("Preview_Camera", cam_data)
    bpy.context.collection.objects.link(cam)
    aim = cam.constraints.new("TRACK_TO")
    aim.target = TARGET
    aim.track_axis = "TRACK_NEGATIVE_Z"
    aim.up_axis = "UP_Y"
    scene.camera = cam
    return cam


def render_previews(preview_dir):
    cam = setup_render()
    views = {
        "three-quarter": (0.75, -0.95, 0.35),
        "side": (0.0, -1.35, -0.05),
        "front": (1.25, -0.25, 0.05),
        "top": (0.0, -0.05, 1.3),
    }
    for name, location in views.items():
        cam.location = location
        bpy.context.scene.render.filepath = os.path.join(preview_dir, f"rov-{name}.png")
        bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------
TARGET = None


def reset_scene():
    """빈 장면으로 시작한다. 이미 만든 ROV가 있으면 지우고 다시 만든다."""
    if bpy.app.background:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        return
    # 화면 안(텍스트 편집기)에서는 공장 초기화를 하면 실행 중인 화면 정보가 사라져 이후 명령이 실패한다.
    bpy.data.batch_remove(list(bpy.context.scene.objects))
    for collection in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        bpy.data.batch_remove([block for block in collection if block.users == 0])


def main():
    global TARGET
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out_dir = os.path.abspath(argv[0]) if argv else None
    preview_dir = os.path.abspath(argv[1]) if len(argv) > 1 else None

    reset_scene()
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1.0

    init_materials()
    root = empty("ROV")
    root.empty_display_size = 0.1
    build_hull(root)
    build_front(root)
    build_thrusters(root)
    build_tether(root)
    build_net(root)
    build_arm(root)

    if out_dir is None:
        # 화면 안에서 실행: 장면만 만들고 끝낸다. 저장·내보내기는 메뉴에서 직접 한다.
        print("[rov] built in current scene (no files written)")
        return

    os.makedirs(out_dir, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out_dir, "rov-concept.blend"))

    # three.js용: 모디파이어(베벨·그물·두께)를 적용하고 Y-up으로 내보낸다. 미리보기 조명·카메라는 넣지 않는다.
    for obj in bpy.context.selected_objects:
        obj.select_set(False)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(out_dir, "rov-concept.glb"),
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_lights=False,
        export_cameras=False,
    )

    if preview_dir:
        os.makedirs(preview_dir, exist_ok=True)
        TARGET = empty("Preview_Target", location=(-0.01, 0, -0.08))
        render_previews(preview_dir)

    tris = 0
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            evaluated = obj.evaluated_get(depsgraph)
            tris += sum(len(p.vertices) - 2 for p in evaluated.data.polygons)
    print(f"[rov] done: {out_dir} (triangles ~{tris})")


main()
