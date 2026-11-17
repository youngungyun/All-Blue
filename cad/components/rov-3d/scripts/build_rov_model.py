"""All Blue 수중 로봇(ROV) 3D 모델을 만든다. 웹 대시보드(three.js)에서 띄울 용도다.

실행 (Blender 5.2):
    명령줄: blender --background --factory-startup --python build_rov_model.py -- <출력 폴더> [미리보기 폴더]
    화면 안: Scripting 탭에서 이 파일을 열고 Run Script. 지금 장면을 비우고 모델만 만든다(파일은 쓰지 않음).

결과:
    <출력 폴더>/rov.blend   편집용
    <출력 폴더>/rov.glb     three.js용 (Y-up, 단위 m)
    [미리보기 폴더]/rov-*.png 렌더 미리보기 (주면 만든다)

실물 사진(2026-11-17)을 보고 만든 외형이다. 치수는 사진에서 눈대중으로 잡은 값이라 실측하면 위쪽 상수만 고친다.
    - 좌표계: 원점 = 아크릴 관 중심, +X = 전방(돔·카메라 쪽), +Z = 위 (glTF로 내보내면 three.js에서 +X 전방, +Y 위)
    - 몸체: 투명 아크릴 관. 앞뒤 끝에 흰 플랜지(관 쪽 칼라 + 홈 파인 조임 링)
    - 전면: 투명 반구 돔과 안쪽 카메라 브래킷
    - 후면: 흰 원뿔 꼬리, 검은 핀 4개(+자), 덕트형 추진기 1개
    - 하부: 앞쪽 조임 밴드(양옆 나사 귀). 사진의 받침대(납추 트레이·새들)는 넣지 않는다
    - 내부: 검은 테이프로 감은 부품과 배선 (관이 투명해서 보인다)
"""

import math
import os
import sys

import bmesh
import bpy

# ---------------------------------------------------------------------------
# 치수 (m). 사진 눈대중 값이다 (ESTIMATED).
# ---------------------------------------------------------------------------
MM = 0.001

TUBE_R = 55 * MM            # 아크릴 관 바깥 반지름
TUBE_WALL = 3 * MM
TUBE_LEN = 380 * MM         # 플랜지 사이에 보이는 길이를 포함한 관 전체 길이

COLLAR_R, COLLAR_W = 66 * MM, 34 * MM     # 관 끝에 끼운 흰 칼라
NUT_R, NUT_W = 74 * MM, 40 * MM           # 홈 파인 조임 링 (유니언 너트 모양)
NUT_RIBS = 16                             # 조임 링 둘레의 홈 수
GASKET_R = NUT_R - 1 * MM                 # 칼라·링 사이 얇은 띠

DOME_R = 60 * MM            # 전면 투명 돔 반지름
DOME_NECK = 10 * MM         # 돔 아래 원통 부분

BAND_R, BAND_W = 63 * MM, 50 * MM         # 앞쪽 조임 밴드
BAND_X = TUBE_LEN / 2 - NUT_W - COLLAR_W - 30 * MM

CONE_LEN = 95 * MM          # 후면 원뿔
CONE_END_R = 26 * MM
FIN_CHORD_ROOT, FIN_CHORD_TIP = 75 * MM, 40 * MM
FIN_SPAN, FIN_T = 45 * MM, 5 * MM

THRUSTER_R = 42 * MM        # 덕트 바깥 반지름
THRUSTER_LEN = 50 * MM
THRUSTER_GAP = 18 * MM      # 원뿔 끝과 덕트 사이 몸통



# ---------------------------------------------------------------------------
# 재질
# ---------------------------------------------------------------------------
def make_material(name, color, metallic=0.0, roughness=0.5, alpha=1.0, transmission=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if transmission > 0:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        # EEVEE와 glTF 내보내기가 투명으로 다루게 한다.
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
        if hasattr(mat, "use_backface_culling"):
            mat.use_backface_culling = False
    mat.diffuse_color = (*color, alpha)
    return mat


MAT = {}


def init_materials():
    MAT["white"] = make_material("PLA_White", (0.88, 0.89, 0.9), roughness=0.55)
    MAT["black"] = make_material("PLA_Black", (0.03, 0.03, 0.035), roughness=0.6)
    MAT["acrylic"] = make_material("Acrylic_Clear", (0.85, 0.93, 1.0), roughness=0.05, alpha=0.12)
    MAT["dome"] = make_material("Dome_Clear", (0.85, 0.93, 1.0), roughness=0.03, alpha=0.15)
    MAT["prop"] = make_material("Propeller_Blue", (0.1, 0.35, 0.85), roughness=0.4)
    MAT["tape"] = make_material("Tape_Black", (0.02, 0.02, 0.022), roughness=0.35)
    MAT["wire_red"] = make_material("Wire_Red", (0.75, 0.2, 0.05), roughness=0.5)
    MAT["wire_black"] = make_material("Wire_Black", (0.02, 0.02, 0.02), roughness=0.5)
    MAT["label"] = make_material("Label_Yellow", (0.95, 0.75, 0.05), roughness=0.5)
    MAT["lens"] = make_material("Lens_Glass", (0.01, 0.02, 0.05), metallic=0.2, roughness=0.05)


# ---------------------------------------------------------------------------
# 도우미
# ---------------------------------------------------------------------------
def active_object():
    """방금 만든(활성) 오브젝트. 화면 안에서 실행해도 동작하도록 view_layer에서 읽는다."""
    return bpy.context.view_layer.objects.active


def select_only(obj):
    for other in bpy.context.view_layer.objects:
        other.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def finish(obj, name, material, parent=None, location=None, rotation=None, smooth_angle=None, bevel=None):
    """이름·재질·부모·로컬 위치를 정한다."""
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


def apply_rotation(obj, rot):
    obj.rotation_euler = rot
    select_only(obj)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)


AXIS_ROT = {"X": (0, math.pi / 2, 0), "Y": (math.pi / 2, 0, 0), "Z": (0, 0, 0)}


def cylinder(name, material, radius, depth, axis="X", vertices=48, fill="NGON", **kw):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, end_fill_type=fill)
    obj = active_object()
    apply_rotation(obj, AXIS_ROT[axis])
    kw.setdefault("smooth_angle", 40)
    return finish(obj, name, material, **kw)


def tube(name, material, radius, depth, thickness, axis="X", vertices=48, **kw):
    """뚜껑 없는 관. 두께는 Solidify로 안쪽에 준다."""
    obj = cylinder(name, material, radius, depth, axis=axis, vertices=vertices, fill="NOTHING", **kw)
    mod = obj.modifiers.new("Solidify", "SOLIDIFY")
    mod.thickness = thickness
    mod.offset = -1
    return obj


def box(name, material, size, **kw):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = active_object()
    obj.scale = size
    select_only(obj)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    kw.setdefault("bevel", min(size) * 0.2)
    return finish(obj, name, material, **kw)


def cone(name, material, r1, r2, depth, vertices=48, **kw):
    """+X 쪽이 r1, -X 쪽이 r2인 원뿔대."""
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth)
    obj = active_object()
    apply_rotation(obj, (0, -math.pi / 2, 0))
    kw.setdefault("smooth_angle", 40)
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


def wire(name, material, points, radius=2 * MM, parent=None):
    """점들을 잇는 둥근 케이블(베지어 자동 핸들)."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for point, co in zip(spline.bezier_points, points):
        point.co = co
        point.handle_left_type = point.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    select_only(obj)
    bpy.ops.object.convert(target="MESH")
    return finish(active_object(), name, material, parent=parent, smooth_angle=60)


# ---------------------------------------------------------------------------
# 부품
# ---------------------------------------------------------------------------
def build_end_flange(root, prefix, x_end, direction):
    """관 끝 플랜지. direction=+1이면 앞(+X) 끝, -1이면 뒤 끝. 반환값은 플랜지 바깥면 X."""
    collar_x = x_end - direction * COLLAR_W / 2
    cylinder(f"{prefix}_Collar", MAT["white"], COLLAR_R, COLLAR_W, parent=root, location=(collar_x, 0, 0))
    # 칼라 위 보강 링(사진의 턱)
    cylinder(f"{prefix}_Collar_Lip", MAT["white"], COLLAR_R + 3 * MM, 6 * MM, parent=root,
             location=(x_end - direction * (COLLAR_W - 3 * MM), 0, 0))

    nut_x = x_end + direction * NUT_W / 2
    group = empty(f"{prefix}_Nut", parent=root, location=(nut_x, 0, 0))
    cylinder(f"{prefix}_Nut_Ring", MAT["white"], NUT_R, NUT_W, parent=group)
    # 둘레 홈: 링보다 살짝 튀어나온 돌기를 번갈아 두어 홈처럼 보이게 한다.
    for index in range(NUT_RIBS):
        angle = index * 2 * math.pi / NUT_RIBS
        box(f"{prefix}_Nut_Rib_{index + 1}", MAT["white"], (NUT_W - 8 * MM, 9 * MM, 4 * MM), bevel=1 * MM,
            parent=group, location=(0, (NUT_R + 1 * MM) * math.cos(angle), (NUT_R + 1 * MM) * math.sin(angle)),
            rotation=(angle + math.pi / 2, 0, 0))
    # 링과 칼라 사이 이음 띠
    cylinder(f"{prefix}_Gasket", MAT["white"], GASKET_R, 3 * MM, parent=root,
             location=(x_end + direction * 1.5 * MM, 0, 0))
    return x_end + direction * NUT_W


def build_body(root):
    """투명 아크릴 관과 앞뒤 플랜지."""
    tube("Hull_Tube", MAT["acrylic"], TUBE_R, TUBE_LEN, TUBE_WALL, vertices=64, parent=root)
    front = build_end_flange(root, "Flange_Front", TUBE_LEN / 2, +1)
    rear = build_end_flange(root, "Flange_Rear", -TUBE_LEN / 2, -1)
    return front, rear


def build_dome(root, x_base):
    """전면 투명 돔과 안쪽 카메라 브래킷."""
    group = empty("Dome", parent=root, location=(x_base, 0, 0))
    tube("Dome_Neck", MAT["dome"], DOME_R, DOME_NECK, 2 * MM, vertices=64, parent=group,
         location=(DOME_NECK / 2, 0, 0))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=DOME_R)
    shell = active_object()
    # 뒤쪽 반구를 지워 앞쪽 반구만 남긴다.
    mesh = shell.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x < -1e-5], context="VERTS")
    bm.to_mesh(mesh)
    bm.free()
    finish(shell, "Dome_Shell", MAT["dome"], parent=group, location=(DOME_NECK, 0, 0), smooth_angle=80)
    shell.modifiers.new("Solidify", "SOLIDIFY").thickness = 2 * MM

    # 카메라 브래킷: 돔 안의 흰 십자 받침과 카메라
    inner = DOME_R - 8 * MM
    box("Dome_Bracket_V", MAT["white"], (8 * MM, 14 * MM, 2 * inner), parent=group, location=(4 * MM, 0, 0))
    box("Dome_Bracket_H", MAT["white"], (8 * MM, 2 * inner, 14 * MM), parent=group, location=(4 * MM, 0, 0))
    box("Camera_Body", MAT["white"], (26 * MM, 30 * MM, 30 * MM), bevel=2 * MM, parent=group,
        location=(20 * MM, 0, 0))
    cylinder("Camera_Lens", MAT["lens"], 7 * MM, 6 * MM, vertices=24, parent=group, location=(35 * MM, 0, 0))


def build_band(root):
    """앞쪽 조임 밴드와 양옆 귀(나사 자리)."""
    group = empty("Band", parent=root, location=(BAND_X, 0, 0))
    tube("Band_Ring", MAT["white"], BAND_R, BAND_W, BAND_R - TUBE_R, vertices=64, parent=group)
    for side, y in (("L", 1), ("R", -1)):
        box(f"Band_Ear_{side}", MAT["white"], (22 * MM, 18 * MM, 26 * MM), parent=group,
            location=(-BAND_W / 2 + 11 * MM, y * (BAND_R + 6 * MM), -BAND_R * 0.55))


def build_tail(root, x_base):
    """후면 원뿔, 핀 4개, 추진기."""
    group = empty("Tail", parent=root, location=(x_base, 0, 0))
    cone("Tail_Cone", MAT["white"], COLLAR_R - 2 * MM, CONE_END_R, CONE_LEN, parent=group,
         location=(-CONE_LEN / 2, 0, 0))

    # 핀: 원뿔 옆면에 붙인 사다리꼴 판. +자 배치(위·아래·좌·우).
    for index, roll in enumerate((0, math.pi / 2, math.pi, 3 * math.pi / 2), start=1):
        mesh = bpy.data.meshes.new(f"Fin_{index}_Mesh")
        x0 = -CONE_LEN * 0.15
        verts = [
            (x0, 0, 0),
            (x0 - FIN_CHORD_ROOT, 0, 0),
            (x0 - FIN_CHORD_ROOT + 5 * MM, 0, FIN_SPAN),
            (x0 - FIN_CHORD_ROOT + 5 * MM + FIN_CHORD_TIP, 0, FIN_SPAN),
        ]
        mesh.from_pydata(verts, [], [(0, 1, 2, 3)])
        fin = bpy.data.objects.new(f"Fin_{index}", mesh)
        bpy.context.collection.objects.link(fin)
        solid = fin.modifiers.new("Solidify", "SOLIDIFY")
        solid.thickness = FIN_T
        solid.offset = 0
        # 원뿔 표면 반지름(핀 뿌리 중간쯤)에서 바깥으로 뻗게 놓는다.
        root_r = COLLAR_R - (COLLAR_R - CONE_END_R) * 0.55 - 6 * MM
        finish(fin, f"Fin_{index}", MAT["black"], parent=group,
               location=(0, -root_r * math.sin(roll), root_r * math.cos(roll)), rotation=(roll, 0, 0))

    # 추진기: 원뿔 끝 몸통 → 덕트(가운데 모터·노즈콘·파란 날개)
    neck_x = -CONE_LEN - THRUSTER_GAP / 2
    cylinder("Thruster_Neck", MAT["white"], CONE_END_R, THRUSTER_GAP, parent=group, location=(neck_x, 0, 0))
    thruster = empty("Thruster", parent=group, location=(-CONE_LEN - THRUSTER_GAP - THRUSTER_LEN / 2, 0, 0))
    tube("Thruster_Duct", MAT["black"], THRUSTER_R, THRUSTER_LEN, 5 * MM, parent=thruster)
    tube("Thruster_Label", MAT["label"], THRUSTER_R + 0.6 * MM, 14 * MM, 1 * MM, parent=thruster,
         location=(6 * MM, 0, 0))
    cylinder("Thruster_Motor", MAT["black"], 16 * MM, THRUSTER_LEN * 0.9, vertices=32, parent=thruster)
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=16 * MM, radius2=2 * MM, depth=22 * MM)
    nose = active_object()
    apply_rotation(nose, (0, -math.pi / 2, 0))
    finish(nose, "Thruster_Nose", MAT["black"], parent=thruster,
           location=(-THRUSTER_LEN * 0.45 - 11 * MM, 0, 0), smooth_angle=40)
    # 덕트를 잡는 지지대 4개
    for index in range(4):
        angle = math.pi / 4 + index * math.pi / 2
        mid = (16 * MM + THRUSTER_R - 5 * MM) / 2
        box(f"Thruster_Stator_{index + 1}", MAT["black"], (THRUSTER_LEN * 0.6, 3 * MM, THRUSTER_R - 21 * MM),
            bevel=0.5 * MM, parent=thruster, location=(THRUSTER_LEN * 0.15, -mid * math.sin(angle), mid * math.cos(angle)),
            rotation=(angle, 0, 0))
    # 파란 날개 3개
    for index in range(3):
        angle = index * 2 * math.pi / 3
        mid = (16 * MM + THRUSTER_R - 6 * MM) / 2
        box(f"Thruster_Blade_{index + 1}", MAT["prop"], (4 * MM, THRUSTER_R - 24 * MM, 14 * MM), bevel=1 * MM,
            parent=thruster, location=(-THRUSTER_LEN * 0.2, -mid * math.sin(angle), mid * math.cos(angle)),
            rotation=(angle, 0, 0))


def build_internals(root):
    """관 안에 보이는 검은 테이프 부품과 배선."""
    group = empty("Internals", parent=root)
    box("Internal_Mount", MAT["tape"], (110 * MM, 70 * MM, 18 * MM), bevel=2 * MM, parent=group,
        location=(0, 0, TUBE_R - 22 * MM))
    cylinder("Internal_Module", MAT["tape"], 14 * MM, 90 * MM, vertices=32, parent=group,
             location=(-10 * MM, 0, TUBE_R - 38 * MM))
    rear = -TUBE_LEN / 2 + 10 * MM
    wire("Internal_Wire_Black", MAT["wire_black"], [
        (rear, 10 * MM, 10 * MM), (-110 * MM, 25 * MM, -15 * MM), (-60 * MM, 15 * MM, 10 * MM), (-30 * MM, 0, 25 * MM),
    ], radius=2.5 * MM, parent=group)
    wire("Internal_Wire_Servo", MAT["wire_red"], [
        (rear, -15 * MM, 5 * MM), (-120 * MM, -30 * MM, -20 * MM), (-80 * MM, -20 * MM, -35 * MM),
        (-40 * MM, 0, 5 * MM),
    ], radius=1.5 * MM, parent=group)


# ---------------------------------------------------------------------------
# 미리보기 렌더
# ---------------------------------------------------------------------------
def setup_render(target):
    scene = bpy.context.scene
    engines = [item.identifier for item in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "BLENDER_WORKBENCH"):
        if engine in engines:
            scene.render.engine = engine
            break
    scene.render.resolution_x, scene.render.resolution_y = 1400, 900
    world = bpy.data.worlds.new("Preview_World")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.03, 0.12, 0.2, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.8
    scene.world = world

    def aim(obj):
        constraint = obj.constraints.new("TRACK_TO")
        constraint.target = target
        constraint.track_axis = "TRACK_NEGATIVE_Z"
        constraint.up_axis = "UP_Y"

    for name, location, energy, size in (
        ("Key_Light", (0.8, -0.6, 1.0), 45, 1.2),
        ("Fill_Light", (-0.6, -0.9, 0.4), 20, 1.5),
        ("Rim_Light", (-0.9, 0.6, 0.9), 25, 1.0),
    ):
        data = bpy.data.lights.new(name, "AREA")
        data.energy = energy
        data.size = size
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        obj.location = location
        aim(obj)

    cam_data = bpy.data.cameras.new("Preview_Camera")
    cam_data.lens = 50
    cam = bpy.data.objects.new("Preview_Camera", cam_data)
    bpy.context.collection.objects.link(cam)
    aim(cam)
    scene.camera = cam
    return cam


def render_previews(preview_dir):
    target = empty("Preview_Target", location=(-0.03, 0, -0.02))
    cam = setup_render(target)
    views = {
        "three-quarter": (0.9, -1.1, 0.5),
        "side": (0.0, -1.6, 0.0),
        "front": (1.5, -0.3, 0.1),
        "top": (0.0, -0.05, 1.6),
    }
    for name, location in views.items():
        cam.location = location
        bpy.context.scene.render.filepath = os.path.join(preview_dir, f"rov-{name}.png")
        bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------
def reset_scene():
    """빈 장면으로 시작한다. 이미 만든 ROV가 있으면 지우고 다시 만든다."""
    if bpy.app.background:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        return
    # 화면 안에서는 공장 초기화를 하면 실행 중인 화면 정보가 사라져 이후 명령이 실패한다.
    bpy.data.batch_remove(list(bpy.context.scene.objects))
    for collection in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        bpy.data.batch_remove([block for block in collection if block.users == 0])


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out_dir = os.path.abspath(argv[0]) if argv else None
    preview_dir = os.path.abspath(argv[1]) if len(argv) > 1 else None

    reset_scene()
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1.0

    init_materials()
    root = empty("ROV")
    root.empty_display_size = 0.1
    front, rear = build_body(root)
    build_dome(root, front)
    build_band(root)
    build_tail(root, rear)
    build_internals(root)

    if out_dir is None:
        print("[rov] built in current scene (no files written)")
        return

    os.makedirs(out_dir, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out_dir, "rov.blend"))

    # three.js용: 모디파이어를 적용하고 Y-up으로 내보낸다. 미리보기 조명·카메라는 넣지 않는다.
    for obj in bpy.context.selected_objects:
        obj.select_set(False)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(out_dir, "rov.glb"),
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_lights=False,
        export_cameras=False,
    )

    if preview_dir:
        os.makedirs(preview_dir, exist_ok=True)
        render_previews(preview_dir)

    tris = 0
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            evaluated = obj.evaluated_get(depsgraph)
            tris += sum(len(p.vertices) - 2 for p in evaluated.data.polygons)
    print(f"[rov] done: {out_dir} (triangles ~{tris})")


main()
