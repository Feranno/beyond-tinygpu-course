#!/bin/bash
# Put "SV Playground" in your Applications folder. Run it again if you move this repository.
set -e
here="$(cd "$(dirname "$0")" && pwd)"
app="$HOME/Applications/SV Playground.app"
mkdir -p "$HOME/Applications"
osacompile -o "$app" -e "do shell script \"bash \" & quoted form of \"$here/open.sh\""

# The icon is the ball your GPU draws.
tmp="$(mktemp -d)"; mkdir "$tmp/i.iconset"
python3 - "$tmp/ball.png" <<'PY'
import struct, sys, zlib
N, M = 512, 48                       # picture size, margin
def pixel(x, y):
    if not (M <= x < N - M and M <= y < N - M):
        return (0, 0, 0, 0)
    c, r = (x - M) * 16 // (N - 2 * M), (y - M) * 16 // (N - 2 * M)
    d = (2 * c - 15) ** 2 + (2 * r - 15) ** 2
    v = max(24, 255 - d) if d < 170 else 24
    return (v, v, v, 255)
raw = b"".join(b"\0" + b"".join(bytes(pixel(x, y)) for x in range(N)) for y in range(N))
def chunk(t, d):
    return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
open(sys.argv[1], "wb").write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", N, N, 8, 6, 0, 0, 0))
                              + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))
PY
for s in 16 32 128 256 512; do sips -z $s $s "$tmp/ball.png" --out "$tmp/i.iconset/icon_${s}x$s.png" >/dev/null; done
iconutil -c icns "$tmp/i.iconset" -o "$app/Contents/Resources/applet.icns"
rm -f "$app/Contents/Resources/Assets.car"
plutil -remove CFBundleIconName "$app/Contents/Info.plist" 2>/dev/null || true
codesign --force --sign - "$app" 2>/dev/null
touch "$app"
echo "Done. Press Command-Space and type SV Playground."
