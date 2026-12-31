"""Read GLB metadata without executing or importing anything from asset directories."""
import json
from pathlib import Path
import struct
import sys


def inspect(path):
    data = path.read_bytes()
    magic, version, declared_size = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF" or version != 2 or declared_size != len(data):
        raise ValueError(f"Invalid GLB header: {path}")
    chunk_size, chunk_type = struct.unpack_from("<I4s", data, 12)
    if chunk_type != b"JSON":
        raise ValueError("First GLB chunk is not JSON")
    gltf = json.loads(data[20:20 + chunk_size])
    positions = []
    for mesh in gltf.get("meshes", []):
        for primitive in mesh.get("primitives", []):
            accessor = gltf["accessors"][primitive["attributes"]["POSITION"]]
            positions.append((accessor.get("min"), accessor.get("max")))
    print(f"\n{path.name}")
    print(f"  generator: {gltf.get('asset', {}).get('generator')}")
    print(f"  nodes/meshes/materials: {len(gltf.get('nodes', []))}/{len(gltf.get('meshes', []))}/{len(gltf.get('materials', []))}")
    print(f"  position bounds: {positions}")
    print(f"  materials: {[m.get('name') for m in gltf.get('materials', [])]}")
    print(f"  embedded images: {len(gltf.get('images', []))}")
    print(f"  animations: {[a.get('name') for a in gltf.get('animations', [])]}")
    scene = gltf.get("scenes", [{}])[gltf.get("scene", 0)]
    print(f"  scene roots: {[gltf['nodes'][i].get('name') for i in scene.get('nodes', [])]}")


for argument in sys.argv[1:]:
    inspect(Path(argument))
