"""Download pinned, CC0 KayKit models and Three.js r147's matching GLTFLoader."""
from base64 import b64decode
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
ADVENTURERS = "KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0"
SKELETONS = "KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0"
ADVENTURER_PATH = "addons/kaykit_character_pack_adventures/Characters/gltf"
SKELETON_PATH = "addons/kaykit_character_pack_skeletons/Characters/gltf"

FILES = [
    (ADVENTURERS, f"{ADVENTURER_PATH}/Knight.glb", "assets/models/knight/Knight.glb", "main"),
    (ADVENTURERS, f"{ADVENTURER_PATH}/Barbarian.glb", "assets/models/barbarian/Barbarian.glb", "main"),
    (ADVENTURERS, f"{ADVENTURER_PATH}/Rogue_Hooded.glb", "assets/models/rogue/Rogue_Hooded.glb", "main"),
    (SKELETONS, f"{SKELETON_PATH}/Skeleton_Warrior.glb", "assets/models/skeleton/Skeleton_Warrior.glb", "main"),
    (ADVENTURERS, "LICENSE.txt", "assets/licenses/adventurers/LICENSE.txt", "main"),
    (SKELETONS, "LICENSE.txt", "assets/licenses/skeletons/LICENSE.txt", "main"),
    ("mrdoob/three.js", "examples/js/loaders/GLTFLoader.js", "vendor/three-r147/GLTFLoader.js", "r147"),
]


def get_json(url):
    result = subprocess.run(
        ["curl", "--fail", "--silent", "--show-error", "--location", url],
        check=True,
        capture_output=True,
        timeout=90,
    )
    return json.loads(result.stdout)


def main():
    for repo, source, destination, ref in FILES:
        target = ROOT / destination
        if target.parent.exists() and any(target.parent.iterdir()):
            raise RuntimeError(f"Refusing non-empty download directory: {target.parent}")
        target.parent.mkdir(parents=True, exist_ok=True)
        metadata = get_json(f"https://api.github.com/repos/{repo}/contents/{source}?ref={ref}")
        if metadata.get("encoding") != "base64":
            metadata = get_json(metadata["git_url"])
        target.write_bytes(b64decode(metadata["content"]))
        print(f"{destination}: {target.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
