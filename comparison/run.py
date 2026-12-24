"""Render the same GLB with one camera. This entry point never makes a movie."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
POINTS = [(0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1)]


def check(condition, message):
    if not condition:
        raise ValueError(message)


def save(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + '\n',
                    encoding='utf-8', newline='\n')


def camera(s):
    for key in ('eye', 'target'):
        check(len(s[key]) == 3 and all(math.isfinite(x) for x in s[key]), f'{key} 需要三个坐标')
    w, h = s['width'], s['height']
    check(all(type(x) is int and 320 <= x <= 4096 and x % 2 == 0 for x in (w, h)), '请使用 320–4096 的偶数边长')
    check(1 <= s['verticalFov'] <= 150, '垂直视场角超出范围')
    check(type(s['seed']) is int and 0 <= s['seed'] < 2**31, 'seed 需要非负整数')
    check(type(s['cyclesSamples']) is int and 1 <= s['cyclesSamples'] <= 4096
          and type(s['threeSamples']) is int and s['threeSamples'] in (1, 2), '请检查采样数')
    dx, dy, dz = [a - b for a, b in zip(s['eye'], s['target'])]
    horizontal = math.hypot(dx, dz)
    check(horizontal > 1e-5, '请将相机与目标在水平方向上分开')
    yaw, pitch = math.atan2(dx, dz), -math.atan2(dy, horizontal)
    cy, sy = math.cos(yaw / 2), math.sin(yaw / 2)
    cp, sp = math.cos(pitch / 2), math.sin(pitch / 2)
    # glTF uses +Y up and a camera facing along local -Z. Rotate Y, then local X.
    rotation = [cy * sp, sy * cp, -sy * sp, cy * cp]
    perspective = dict(aspectRatio=w/h, yfov=math.radians(s['verticalFov']), znear=.05, zfar=200)
    return rotation, perspective


def add_lens(raw, s):
    """Append a camera to a copy of a self-contained, static GLB. Preserve the BIN chunk."""
    magic, version, size, n, kind = struct.unpack_from('<4sIII4s', raw)
    check((magic, version, size, kind) == (b'glTF', 2, len(raw), b'JSON'), '需要 glTF 2.0 GLB')
    g = json.loads(raw[20:20+n])
    check(not any(g.get(k) for k in ('cameras', 'animations', 'skins'))
          and not any('KHR_lights_punctual' in node.get('extensions', {}) for node in g['nodes']),
          '对照实验需要无相机、灯光、骨骼、动画的静态模型，通用模型请直接使用 TokyoThree')
    check(not any('uri' in item for key in ('buffers', 'images') for item in g.get(key, [])),
          '请把贴图和几何嵌入 GLB')
    # A film may use a separate helper mesh for one scripted shot. Detach only
    # explicitly selected leaves in this copy. Keep node ids and BIN bytes stable.
    for name in s.get('hideNodes', []):
        matches = [node for node in g['nodes'] if node.get('name') == name]
        check(len(matches) == 1 and 'mesh' in matches[0] and not matches[0].get('children'),
              f'需要唯一且不含子节点的网格名称，未能隐藏 {name}')
        del matches[0]['mesh']
    check(any('mesh' in node for node in g['nodes']), '场景中没有保留网格')
    rotation, perspective = camera(s)
    g['scenes'][g.get('scene', 0)]['nodes'].append(len(g['nodes']))
    g['nodes'].append(dict(name='CompareCamera', camera=0, translation=s['eye'], rotation=rotation))
    g['cameras'] = [dict(name='CompareCamera', type='perspective', perspective=perspective)]
    data = json.dumps(g, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()
    data += b' ' * (-len(data) % 4)
    return struct.pack('<4sIII4s', magic, version, size-n+len(data), len(data), kind) + data + raw[20+n:]


def blender_command():
    if os.environ.get('BPY_PYTHON'):
        return [os.environ['BPY_PYTHON'], '-B']
    installs = Path(os.environ.get('ProgramFiles', 'C:/Program Files')) / 'Blender Foundation'
    candidates = [os.environ.get('BLENDER_PATH'), shutil.which('blender'),
                  *sorted(installs.glob('*/blender.exe'), reverse=True),
                  '/Applications/Blender.app/Contents/MacOS/Blender']
    path = next((str(p) for p in candidates if p and Path(p).is_file()), None)
    check(path, '找不到 Blender。请设置 BLENDER_PATH 指向可执行文件，或用 --only three')
    return [path, '--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python']


def reference_pixels(s):
    # Independent of either renderer. The four probes are the origin and the three unit axes.
    def unit(v):
        return [x / math.hypot(*v) for x in v]

    def dot(a, b):
        return sum(x*y for x, y in zip(a, b))

    forward = unit([b-a for a, b in zip(s['eye'], s['target'])])
    x, y, z = forward
    right = unit([-z, 0, x])
    up = [-right[2]*y, right[2]*x-right[0]*z, right[0]*y]
    focal = s['height'] / (2*math.tan(math.radians(s['verticalFov'])/2))
    pixels = []
    for p in POINTS:
        d = [a-b for a, b in zip(p, s['eye'])]
        depth = dot(d, forward)
        check(abs(depth) > 1e-5, '相机与校验点共面，请移动相机')
        pixels.append([s['width']/2 + focal*dot(d, right)/depth,
                       s['height']/2 - focal*dot(d, up)/depth])
    return pixels


def main():
    parser = argparse.ArgumentParser(description='白模 / Cycles / Three.js 同机位静帧对照')
    parser.add_argument('--shot', type=Path, default=HERE / 'shot.json')
    parser.add_argument('--model', type=Path, help='直接换成另一份尺寸相近的静态 GLB')
    parser.add_argument('--hide-node', action='append', help='只在场景副本中隐藏指定名称的叶子网格，可重复')
    parser.add_argument('--out', type=Path, help='新建结果目录，默认使用系统临时目录')
    parser.add_argument('--only', choices=['all', 'clay', 'cycles', 'three'], default='all')
    parser.add_argument('--study', action='store_true', help='追加小主灯和关闭阴影的对照帧')
    args = parser.parse_args()
    if args.study and args.only == 'clay':
        parser.error('--study 适用于 cycles、three 或 all')
    s = json.loads(args.shot.read_text(encoding='utf-8-sig'))
    if args.model:
        s['model'] = str(args.model.resolve())
    if args.hide_node:
        s['hideNodes'] = args.hide_node
    check(isinstance(s.get('hideNodes', []), list) and
          all(isinstance(n, str) and n.strip() for n in s.get('hideNodes', [])), 'hideNodes 需要网格名列表')
    raw = (args.shot.parent / s['model']).read_bytes()
    glb = add_lens(raw, s)
    pixels = reference_pixels(s)
    passes = ['clay', 'cycles', 'three'] if args.only == 'all' else [args.only]
    if args.study:
        if 'cycles' in passes:
            passes.append('cycles-small-key')
        if 'three' in passes:
            passes.append('three-no-shadow')
    blender = blender_command() if args.only != 'three' else None
    node = shutil.which('node')
    check(node or 'three' not in passes, 'Three.js 需要 Node.js 22+，或仅运行 --only cycles')
    out = args.out.resolve() if args.out else Path(tempfile.mkdtemp(prefix='afterrain-'))
    if args.out:
        check(not out.exists(), '为保护已有结果，请指定尚未创建的 --out 目录')
        out.mkdir(parents=True, exist_ok=False)
    print('结果目录', out, flush=True)
    (out / 'scene.glb').write_bytes(glb)
    save(out / 'settings.json', s)
    results = dict(shot=s, sourceSha256=hashlib.sha256(raw).hexdigest(), referencePixels=pixels,
                   frame=0, projectionErrorPx={}, images={})
    reports = {}
    if blender:
        subprocess.run([*blender, str(HERE / 'blender_studio.py'), '--', str(out),
                        *(name for name in passes if not name.startswith('three'))], check=True)
        reports['cycles'] = json.loads((out / 'blender.json').read_text(encoding='utf-8'))
    for name in (p for p in passes if p.startswith('three')):
        script = HERE.parent / 'tokyo-three' / 'run.mjs'
        extra = ['--no-shadows'] if name == 'three-no-shadow' else []
        subprocess.run([node, str(script), str(out / 'scene.glb'), '--look', 'studio', '--frame', '0',
                        '--width', str(s['width']), '--samples', str(s['threeSamples']),
                        *extra, '--out', str(out / name)], check=True)
        meta = json.loads((out / name / 'render.json').read_text(encoding='utf-8'))
        check(meta['camera'] == 'CompareCamera' and meta['written'] == 1, 'Three.js 没有采用共用相机')
        reports[name] = meta
        shutil.copyfile(out / name / 'preview.png', out / (name + '.png'))
    for engine, report in reports.items():
        actual = report['axisPixels']
        check(len(actual) == len(POINTS), '投影校验点缺失')
        errors = [math.dist(a, b) for a, b in zip(actual, pixels)]
        check(all(e < .05 for e in errors), f'{engine} 的相机投影误差过大 {errors}')
        results['projectionErrorPx'][engine] = max(errors)
    for name in passes:
        data = (out / (name + '.png')).read_bytes()
        check(data[:8] == b'\x89PNG\r\n\x1a\n' and struct.unpack_from('>II', data, 16) ==
              (s['width'], s['height']), f'{name} 输出格式或尺寸不符')
        results['images'][name] = hashlib.sha256(data).hexdigest()
    save(out / 'run.json', results)
    print('投影误差（像素）', results['projectionErrorPx'])
    print('完成', out / 'run.json')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError, struct.error, subprocess.CalledProcessError) as exc:
        sys.exit(f'对照实验未完成 · {exc}')
