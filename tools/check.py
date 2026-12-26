"""Verify the exact contents of this distribution. Run with python -B tools/check.py."""
import argparse
import base64
import gzip
import hashlib
import json
import math
import posixpath
import re
import struct
import zlib
from pathlib import Path
from urllib.parse import unquote, urlsplit

from pack import HEADER, MODELS, ROOT

DEMO = 'example/reflection.mp4'
DEMO_HASH = '7ae39b6a5b418a888290b789095827e333347d2c66e2ce7a8c4d5d44a7837af9'
SUMS = 'SHA256SUMS.txt'
TEXT = ('.gitattributes', '.gitignore', 'README.md', 'index.html', 'models.html',
        'app/mark.svg', 'app/style.css', 'app/ui.js', 'app/compare.js', 'app/meter.js',
        'app/viewer.js', 'app/models.css', 'app/models.js', 'models/catalog.json',
        'guide/README.md', 'guide/index.html', 'guide/guide.css',
        'guide/workflow.md', 'guide/troubleshooting.md', 'guide/qa.md', 'guide/realtime.md',
        'guide/clay.md', 'guide/cycles.md', 'guide/threejs.md', 'guide/shot.md',
        'guide/web-start.md', 'guide/performance.md', 'guide/workbench.md', 'AGENTS.md',
        'comparison/README.md', 'comparison/shot.json', 'comparison/run.py',
        'comparison/blender_studio.py', 'models/README.md', 'tools/check.py',
        'tools/pack.py', 'tools/check_street.mjs')
SAMPLES = tuple('comparison/' + name + '.png' for name in (
    'clay', 'cycles', 'cycles-small-key', 'three', 'three-no-shadow'))
VIEWS = tuple('guide/views/' + name + '.png' for name in (
    '0-after', '4-after', '7-after', 'sedan-raw', 'sedan-clean'))
SHADERS = tuple('src/' + name + '.glsl' for name in (
    'block', 'blockVert', 'common', 'glow', 'object', 'objectVert', 'patina',
    'post', 'rain', 'rainVert', 'reflect', 'road', 'shadow', 'sky'))
STREET_MODULES = ('app', 'assets', 'blocks', 'controls', 'garden', 'music', 'neighborhood',
                  'pacing', 'plates', 'render', 'route', 'sound', 'time', 'traffic',
                  'viaduct', 'view', 'visibility')
STREET_TEXT = ('street/README.md', 'street/LOCAL.txt', 'street/.gitattributes', 'street/index.html', 'street/credits.txt',
               *('street/' + key for key in SHADERS),
               'street/demo/index.html', 'street/src/ui.css', 'street/vendor/LICENSE',
               'street/vendor/three.core.js', 'street/vendor/three.module.js',
               *('street/src/' + name + '.js' for name in STREET_MODULES))
TOKYO_TEXT = tuple('tokyo-three/' + name for name in (
    'README.md', 'METHOD.md', 'first-scene.html', 'run.mjs', 'export_blender.py',
    'package.json', 'package-lock.json',
    'src/browser.mjs', 'src/model.js', 'src/horizon.js', 'src/renderer.js', 'src/verify.mjs',
    'shaders/restore.frag', 'shaders/compose.frag'))
FILES = sorted((*TEXT, *STREET_TEXT, *TOKYO_TEXT, DEMO, *('models/' + i + '.glb' for i in MODELS),
                'street/cover.jpg', 'street/demo/afterrain.mp4', 'tokyo-three/preview.png',
                *SAMPLES, *VIEWS))


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def atoms(data):
    """Read the small, known MP4 container. Reject padding outside its declared boxes."""
    pos = 0
    result = {}
    while pos < len(data):
        size, name = struct.unpack_from('>I4s', data, pos)
        require(8 <= size <= len(data) - pos, 'Invalid ISO BMFF box size')
        require(name not in result, 'Unexpected extra box or second track')
        result[name] = data[pos + 8:pos + size]
        pos += size
    return result


def verify_excerpt(data):
    require(sha(data) == DEMO_HASH, 'Unexpected demo bytes')
    tree = atoms(data)
    require(set(tree) == {b'ftyp', b'free', b'moov', b'mdat'} and not tree[b'free'], 'Extra container data')
    movie = atoms(tree[b'moov'])
    track = atoms(movie[b'trak'])
    media = atoms(track[b'mdia'])
    require(media[b'hdlr'][8:12] == b'vide', 'Expected one video track')
    rate, duration = struct.unpack_from('>II', media[b'mdhd'], 12)
    require(rate > 0 and duration == 6 * rate, 'Expected exactly 6 seconds')
    tables = atoms(atoms(media[b'minf'])[b'stbl'])
    desc = tables[b'stsd']
    require(desc[12:16] == b'avc1' and struct.unpack_from('>HH', desc, 40) == (960, 540), 'Invalid frame size or codec')
    runs, frames, step = struct.unpack_from('>III', tables[b'stts'], 4)
    require((runs, frames, step * 24) == (1, 144, rate), 'Incorrect sample timing')
    fixed, count = struct.unpack_from('>II', tables[b'stsz'], 4)
    require(fixed == 0 and count == 144, 'Incorrect number of samples')
    sizes = struct.unpack('>144I', tables[b'stsz'][12:])
    require(sum(sizes) == len(tree[b'mdat']), 'Unaccounted payload bytes')
    print('Demo: 1 silent AVC track, 144 frames, 6.000 s, one 960 x 540 view.')


def verify_glb(data, m):
    require(sha(data) == m['sha256'] and len(data) == m['bytes'], 'Bad GLB hash or size')
    magic, version, total, n, tag = struct.unpack_from('<4sIII4s', data)
    require((magic, version, total, tag) == (b'glTF', 2, len(data), b'JSON'), 'Invalid GLB header')
    doc = json.loads(data[20:20 + n])
    length, tag = struct.unpack_from('<I4s', data, 20 + n)
    binary = memoryview(data)[28 + n:]
    require(tag == b'BIN\0' and length == len(binary), 'Extra GLB chunk or trailer')
    require(set(doc) == set('asset scene scenes nodes meshes materials accessors bufferViews buffers'.split()),
            'Unexpected GLB section (images, textures, animations and extensions are excluded)')
    require(doc['buffers'] == [{'byteLength': length}], 'Unexpected data source')
    require(doc['scene'] == 0 and doc['scenes'] == [{'nodes': [0]}], 'Unexpected scene')
    require(set(doc['asset']) == {'version', 'generator'} and doc['asset']['version'] == '2.0', 'GLB metadata')
    nodes = doc['nodes']
    require(set(nodes[0]) == {'name', 'children'} and nodes[0]['children'] == list(range(1, len(nodes))), 'Model hierarchy')
    require(len(nodes) - 1 == m['parts'] == len(doc['meshes']), 'Wrong part count')
    for i, node in enumerate(nodes[1:]):
        require(set(node) == {'name', 'mesh', 'translation'} and node['mesh'] == i, 'Expected static mesh part')
        require(len(node['translation']) == 3 and all(map(math.isfinite, node['translation'])), 'Invalid translation')
    require(len(doc['materials']) == m['materials'], 'Wrong material count')
    for mat in doc['materials']:
        require(set(mat) <= {'name', 'doubleSided', 'pbrMetallicRoughness', 'emissiveFactor', 'alphaMode'}, 'Material fields')
        pbr = mat['pbrMetallicRoughness']
        require(set(pbr) == {'baseColorFactor', 'metallicFactor', 'roughnessFactor'}, 'Materials must be texture-free')
        require(len(pbr['baseColorFactor']) == 4, 'RGBA factor')
    views = doc['bufferViews']
    accessors = doc['accessors']
    require(len(views) == len(accessors), 'Expected one accessor per view')
    offset = 0
    for i, (v, a) in enumerate(zip(views, accessors)):
        require(set(v) == {'buffer', 'byteLength', 'byteOffset', 'target'} and v['buffer'] == 0, 'Buffer view')
        require(set(a) <= {'bufferView', 'type', 'componentType', 'count', 'min', 'max'}, 'Accessor fields')
        require(a['bufferView'] == i and a['count'] > 0, 'Invalid accessor')
        pos = v['byteOffset']
        require(pos == (offset + 3) // 4 * 4 and not any(binary[offset:pos]), 'Nonzero padding')
        item = {('VEC3', 5126, 34962): 12, ('SCALAR', 5123, 34963): 2, ('SCALAR', 5125, 34963): 4}
        require(v['byteLength'] == item[a['type'], a['componentType'], v['target']] * a['count'], 'Invalid buffer length')
        offset = pos + v['byteLength']
    require(0 <= len(binary) - offset <= 3 and not any(binary[offset:]), 'Unused model data')
    triangles = 0
    used = []
    for mesh in doc['meshes']:
        require(set(mesh) == {'name', 'primitives'}, 'Mesh fields')
        for p in mesh['primitives']:
            require(set(p) == {'attributes', 'indices', 'material'} and set(p['attributes']) == {'POSITION', 'NORMAL'}, 'Primitive fields')
            indices = p['indices']
            pos, normal = (p['attributes'][k] for k in ('POSITION', 'NORMAL'))
            used.extend((indices, pos, normal))
            require(0 <= p['material'] < len(doc['materials']), 'Material index')
            require(accessors[pos]['count'] == accessors[normal]['count'], 'Vertex data mismatch')
            require(accessors[pos]['type'] == accessors[normal]['type'] == 'VEC3', 'Missing vectors')
            a, v = accessors[indices], views[indices]
            require(a['type'] == 'SCALAR' and a['count'] % 3 == 0, 'Triangle indices')
            code = {5123: '<H', 5125: '<I'}[a['componentType']]
            start = v['byteOffset']
            values = struct.iter_unpack(code, binary[start:start + v['byteLength']])
            require(max(x[0] for x in values) < accessors[pos]['count'], 'Out-of-range vertex index')
            triangles += a['count'] // 3
    require(sorted(used) == list(range(len(accessors))), 'Unreferenced buffer data')
    require(triangles == m['triangles'], 'Triangle count')
    print(f"Model {m['id']:9s} {triangles:6d} triangles, {m['parts']:2d} parts, cache matches.")


def verify_cache(files):
    data = json.loads(files['models/catalog.json'])
    source = files['app/models.js'].decode('utf-8')
    before, after = source.split(';\nwindow.AFTER_PACKED=', 1)
    expected = HEADER + 'window.AFTER_MODELS=' + json.dumps(data['models'], ensure_ascii=False, indent=2)
    require(before == expected, 'Model catalog mismatch')
    packed = json.loads(after[:-2])
    require(after == json.dumps(packed, indent=2) + ';\n', 'Unexpected content in cache')
    require(tuple(packed) == MODELS == tuple(m['id'] for m in data['models']), 'Wrong models')
    for m in data['models']:
        require(m['file'] == 'models/' + m['id'] + '.glb', 'Invalid asset path')
        raw = files[m['file']]
        obj = zlib.decompressobj(wbits=31)
        unpacked = obj.decompress(base64.b64decode(packed[m['id']], validate=True), len(raw) + 1)
        require(obj.eof and not obj.unused_data and not obj.unconsumed_tail and unpacked == raw, 'Cache is not a single GLB')
        verify_glb(raw, m)


def street_data():
    """Read only the inline JSON. Never accept a whole directory of unlisted files."""
    entry = ROOT / 'street/index.html'
    require(entry.is_file() and entry.resolve() == entry, 'Missing or redirected street entry')
    _, marker, tail = entry.read_text('utf-8').partition('const manifest=')
    require(marker, 'Street manifest missing')
    manifest, _ = json.JSONDecoder().raw_decode(tail)
    require(isinstance(manifest, dict) and len(manifest) == 76, 'Unexpected street manifest')
    entries = {}
    for name, packed, size in manifest.values():
        require(re.fullmatch(r'data/[0-9a-f]{20}\.bin', name) and packed in (0, 1)
                and isinstance(size, int) and size > 0, 'Invalid street resource')
        entries['street/' + name] = size
    require(len(entries) == len(manifest), 'Duplicate street resource')
    require({k for k in manifest if k.endswith('.glsl')} == set(SHADERS), 'Unexpected shader list')
    return entries, manifest


def verify_learning_files(files, manifest):
    """Check source parity, reference images and case-sensitive relative Markdown links."""
    for key in SHADERS:
        path, packed, _ = manifest[key]
        raw = files['street/' + path]
        require((gzip.decompress(raw) if packed else raw) == files['street/' + key],
                'Shader differs from the street bundle: ' + key)

    shot = json.loads(files['comparison/shot.json'])
    require(shot['model'] == '../models/taxi.glb', 'Unexpected reference model')
    for name in (*SAMPLES, *VIEWS):
        image = files[name]
        size = (shot['width'], shot['height']) if name in SAMPLES else (960, 540)
        require(image.startswith(b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR')
                and struct.unpack_from('>II', image, 16) == size
                and image.endswith(b'\x00\x00\x00\x00IEND\xaeB\x60\x82'), 'Bad PNG: ' + name)
    require(len({sha(files[k]) for k in SAMPLES}) == len(SAMPLES), 'Duplicate studio sample')

    for source in (s for s in files if s.endswith('.md')):
        for link in re.findall(r'\]\(([^)\s]+)\)', files[source].decode('utf-8')):
            url = urlsplit(link)
            if url.scheme or url.netloc or not url.path:
                continue
            target = posixpath.normpath(posixpath.join(posixpath.dirname(source), unquote(url.path)))
            require(target in files, f'Broken local link in {source}: {link}')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--write-sums', action='store_true', help='Regenerate checksums after checking the file list and binary formats')
    opt = parser.parse_args()
    paths = {p.relative_to(ROOT).as_posix() for p in ROOT.rglob('*') if p.is_file() and
             not set(p.relative_to(ROOT).parts).intersection({'.git', '__pycache__'})}
    resources, manifest = street_data()
    expected = sorted([*FILES, *resources])
    extras = paths - set(expected) - {SUMS}
    require(not extras, 'Unexpected files: ' + str(sorted(extras)))
    files = {}
    for name in expected:
        path = ROOT / name
        require(path.is_file() and not path.is_symlink() and path.resolve() == path, 'Missing file or symlink: ' + name)
        files[name] = path.read_bytes()
        if name in resources:
            require(len(files[name]) == resources[name], 'Wrong street resource size: ' + name)
        if name in TEXT or name in STREET_TEXT or name in TOKYO_TEXT:
            text = files[name].decode('utf-8')
            require('\0' not in text and '\r' not in text, 'Use UTF-8 and LF for ' + name)
            if name != 'app/models.js':
                require(not re.search(r'[A-Za-z0-9+/]{240,}', text), 'Unexpected embedded data in ' + name)
    verify_excerpt(files[DEMO])
    verify_cache(files)
    verify_learning_files(files, manifest)
    sums = ''.join(sha(files[f]) + '  ' + f + '\n' for f in expected).encode('ascii')
    dest = ROOT / SUMS
    require(not dest.is_symlink(), 'Checksum path is a symlink')
    if opt.write_sums:
        dest.write_bytes(sums)
    require(dest.read_bytes() == sums, 'Checksum mismatch')
    print(f'OK: {len(files)} payload files and {SUMS}.')


if __name__ == '__main__':
    main()
