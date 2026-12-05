from pathlib import Path

file = Path("/usr/games/minecraft/mineos.js")
source = file.read_text()

old = "var args = ['czf', path.join(self.env.awd, filename), '.'];"

new = """var threads = process.env.ARCHIVE_THREADS || '4';
    if (!/^[1-9][0-9]{0,2}$/.test(threads)) {
      return callback(new Error('Invalid ARCHIVE_THREADS'));
    }
    var args = ['-I', 'pigz -p ' + threads, '-cf', path.join(self.env.awd, filename), '.'];"""

count = source.count(old)

if count != 2:
    raise SystemExit(f"[ERROR] Expected 2 archive functions, found {count}")

file.write_text(source.replace(old, new))

print("[OK] Both MineOS archive functions patched for pigz")
