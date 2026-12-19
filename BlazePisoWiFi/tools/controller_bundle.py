"""Package the board distribution and each pinned Windows project tool."""
from pathlib import Path
import hashlib
import json
import zipfile

def bundle(root, output, index, downloads):
    package = json.loads(index.read_text(encoding="utf-8"))["packages"][0]
    board = next(p for p in package["platforms"] if p["version"] == "3.1.2")
    assets = [board]
    for dependency in board["toolsDependencies"]:
        tool = next(t for t in package["tools"] if t["name"] == dependency["name"] and t["version"] == dependency["version"])
        assets.append(next(s for s in tool["systems"] if s["host"] == "x86_64-mingw32"))
    with zipfile.ZipFile(output / "BlazePisoWiFi-ESP8266-RemoteCS.zip", "w") as archive:
        for path in sorted((root / "controller/RemoteCS").iterdir()):
            archive.write(path, "RemoteCS/" + path.name)
        archive.write(root / "LICENSE", "LICENSE")
        archive.write(index, "dependencies/" + index.name)
        for asset in assets:
            path = downloads / asset["archiveFileName"]
            expected = asset["checksum"].split(":")[-1].lower()
            if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
                raise ValueError("Dependency checksum mismatch: " + path.name)
            archive.write(path, "dependencies/" + path.name)
        archive.writestr("BUILD.txt", "Open RemoteCS/RemoteCS.ino with Arduino IDE or Arduino CLI. Select ESP8266 core 3.1.2, NodeMCU 1.0, 4 MB with 1 MB LittleFS. All sketch headers are in RemoteCS. dependencies contains the official board package (including the SDK and bundled libraries), its board-manager index, and its four Windows tool archives. For an offline board-manager install, place the archives in Arduino's downloads/packages cache and the index in its data directory, then install esp8266:esp8266@3.1.2. Compile with arduino-cli compile --fqbn esp8266:esp8266:nodemcuv2:eesz=4M1M RemoteCS. Firmware is for 4 MB ESP8266 only.\n")
