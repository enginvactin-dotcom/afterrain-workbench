"""Background-only Blender job for run.py. Never open or save an artist's project."""
import json
import math
from pathlib import Path
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector


def surface(name, color, roughness):
    material = bpy.data.materials.new(name)
    if bpy.app.version < (5, 0, 0):
        material.use_nodes = True
    bsdf = material.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    return material


def softbox(name, position, color, watts, width, height):
    bpy.ops.object.light_add(type='AREA', location=position)
    light = bpy.context.object
    light.name = name
    light.data.shape = 'RECTANGLE'
    light.data.size = width
    light.data.size_y = height
    light.data.energy = watts
    light.data.color = color
    light.rotation_euler = (Vector((0, 0, .75)) - light.location).to_track_quat('-Z', 'Y').to_euler()
    return light


def main(out, passes):
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError('请通过 run.py 在独立的空白后台进程中启动')
    s = json.loads((out / 'settings.json').read_text(encoding='utf-8'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(out / 'scene.glb'))
    scene = bpy.context.scene
    model = [o for o in scene.objects if o.type == 'MESH']
    if not model:
        raise ValueError('未导入网格')
    scene.camera, = [o for o in scene.objects if o.type == 'CAMERA']
    cam = scene.camera
    width, height = s['width'], s['height']
    # Same vertical field of view on a horizontal 36 mm sensor, with square pixels.
    cam.data.sensor_fit = 'HORIZONTAL'
    cam.data.sensor_width = 36
    cam.data.lens = 36 / (2 * width/height * math.tan(math.radians(s['verticalFov'])/2))
    scene.render.resolution_percentage = 100
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = s['cyclesSamples']
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.seed = s['seed']
    scene.cycles.max_bounces = 6
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    scene.render.use_motion_blur = False
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.color_depth = '8'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = 0
    scene.frame_set(0)
    bpy.context.view_layer.update()
    low = min((o.matrix_world @ Vector(p)).z for o in model for p in o.bound_box)
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, low-.001))
    floor = bpy.context.object
    floor.name = 'Studio floor'
    floor.data.materials.append(surface('Slate', (.135, .159, .204), .42))
    scene.world = bpy.data.worlds.new('Skylight')
    if bpy.app.version < (5, 0, 0):
        scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get('Background')
    background.inputs['Color'].default_value = (.48, .61, .82, 1)
    background.inputs['Strength'].default_value = .55
    # Blender coordinates, in metres. The bright panels also appear in the car paint.
    key = softbox('Key', (-3.8, 2.3, 5), (1, .83, .66), 900, 4.5, 2)
    softbox('Front fill', (1.5, -4.8, 3.2), (.69, .82, 1), 470, 3.5, 3)
    softbox('Rim', (3.6, 2.8, 4.5), (.75, .87, 1), 1050, 5, 1)
    bpy.context.view_layer.update()

    # glTF (x, y, z) maps to Blender (x, -z, y). Screen origin here is top left.
    probes = []
    for p in ((0, 0, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0)):
        x, y, _ = world_to_camera_view(scene, cam, Vector(p))
        probes.append([x*width, (1-y)*height])
    report = dict(blender=bpy.app.version_string, sensorMm=cam.data.sensor_width,
                  lensMm=cam.data.lens, axisPixels=probes, floorZ=floor.location.z)
    (out / 'blender.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    clay = surface('Clay', (.49, .49, .49), .68)
    for name in ('clay', 'cycles', 'cycles-small-key'):
        if name not in passes:
            continue
        if name == 'cycles-small-key':
            key.data.size *= .1
            key.data.size_y *= .1
        bpy.context.view_layer.material_override = clay if name == 'clay' else None
        scene.render.filepath = str(out / (name + '.png'))
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    directory, *modes = sys.argv[sys.argv.index('--') + 1:]
    main(Path(directory), modes)
