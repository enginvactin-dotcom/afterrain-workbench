"""后台只读打开用户场景。mesh、贴图、摄影机和采样动画合到一份标准 GLB。"""
from pathlib import Path
import json
import sys
import bpy

source, out = [Path(p).resolve() for p in sys.argv[sys.argv.index("--")+1:]]
if not bpy.app.background or source.suffix.lower() != ".blend" or not source.is_file():
    raise ValueError("需要 Blender 后台模式和有效的 .blend 文件")
if any((out / name).exists() for name in ["scene.glb", "scene.json"]):
    raise FileExistsError("输出已存在，请选择新目录")

bpy.ops.wm.open_mainfile(filepath=str(source), use_scripts=False, load_ui=False)
scene = bpy.context.scene
scene.frame_set(scene.frame_start)
lens = scene.camera
if lens and lens.data.type not in {"PERSP", "ORTHO"}:
    print("当前相机不支持 glTF 投影，将使用自动取景")
    lens = None
if lens and (lens.data.shift_x or lens.data.shift_y):
    print("glTF 不传递相机偏移，已记录偏移量以便恢复")
r = scene.render
meta = dict(fps=r.fps/r.fps_base, frames=scene.frame_end-scene.frame_start+1,
            camera=lens.name if lens else "", aspect=r.resolution_x*r.pixel_aspect_x /
            (r.resolution_y*r.pixel_aspect_y), shift=[lens.data.shift_x, lens.data.shift_y] if lens else [0, 0])
# 修改仅在本次 Blender 进程内生效。多机位文件只导出当前场景选定的摄影机。
for obj in scene.objects:
    if obj.type == 'CAMERA':
        obj.hide_render = (obj != lens)
        obj.hide_viewport = (obj != lens)
        if obj == lens:
            obj.hide_set(False)


def animated(obj):
    for block in (obj, obj.data, getattr(obj.data, "shape_keys", None)):
        ad = getattr(block, "animation_data", None)
        if ad and (ad.action or ad.nla_tracks or ad.drivers):
            return True
    return bool(obj.constraints or obj.rigid_body)


motion = meta["frames"] > 1 and any(animated(o) for o in scene.objects if not o.hide_render)
flags = dict(filepath=str(out/"scene.glb"), export_format="GLB", use_active_scene=True,
             use_visible=True, use_renderable=True, export_yup=True,
             export_cameras=bool(lens), export_lights=False, export_animations=motion,
             export_current_frame=not motion, export_frame_range=True,
             export_frame_step=1, export_force_sampling=True, export_animation_mode="SCENE",
             export_anim_scene_split_object=False, export_anim_slide_to_zero=True,
             export_optimize_animation_size=True, export_optimize_animation_keep_anim_object=False)
keys = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
if not {"use_active_scene", "export_animation_mode"}.issubset(keys):
    raise RuntimeError("需要带场景动画导出功能的 Blender glTF 插件")
result = bpy.ops.export_scene.gltf(**{k: v for k, v in flags.items() if k in keys})
if "FINISHED" not in result or not (out/"scene.glb").is_file():
    raise RuntimeError("导出 GLB 失败")
(out/"scene.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
print("TokyoThree", meta)
