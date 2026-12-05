from pathlib import Path

base = Path("/usr/games/minecraft")

options = """{
        useWatchFile: true,
        fsWatchOptions: { interval: 500 },
        follow: true
      }"""

patches = [
    (
        "mineos.js",
        "new tail(path.join(self.env.cwd, 'logs/latest.log'))",
        "new tail(path.join(self.env.cwd, 'logs/latest.log'), "
        + options + ")",
        2
    ),
    (
        "server.js",
        "new tail(abs_filepath)",
        "new tail(abs_filepath, " + options + ")",
        1
    )
]

for filename, old, new, expected in patches:
    file = base / filename
    source = file.read_text()

    if source.count(old) != expected:
        raise SystemExit(
            f"[ERROR] Unexpected source in {filename}"
        )

    source = source.replace(old, new)

    old_listener = "new_tail.on('line', function(data) {"

    new_listener = """new_tail.on('error', function(err) {
        console.error('[TAIL] Read error:', err);
      });

      new_tail.on('line', function(data) {"""

    if source.count(old_listener) != expected:
        raise SystemExit(
            f"[ERROR] Unexpected listeners in {filename}"
        )

    source = source.replace(old_listener, new_listener)
    file.write_text(source)

    print(f"[OK] {filename}: {expected} tail instances patched")

# Harden temporary MineOS log watchers.

file = base / "mineos.js"
source = file.read_text()

start = source.index("  self.saveall_latest_log = function(callback) {")
end = source.index("  self.archive = function(callback) {", start)

source = source[:start] + """  self.saveall_latest_log = function(callback) {
    var TIMEOUT_LENGTH = 10000;
    var tail = require('tail').Tail;
    var new_tail;
    var timeout;
    var finished = false;

    function finish(err) {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      if (new_tail) new_tail.unwatch();
      return callback(err);
    }

    try {
      new_tail = new tail(path.join(self.env.cwd, 'logs/latest.log'), {
        useWatchFile: true,
        fsWatchOptions: { interval: 500 },
        follow: true
      });
    } catch (err) {
      console.error('[TAIL] Save-all initialization failed:', err);
      return finish(true);
    }

    timeout = setTimeout(function() {
      finish(true);
    }, TIMEOUT_LENGTH);

    new_tail.on('error', function(err) {
      console.error('[TAIL] Save-all read error:', err);
    });

    new_tail.on('line', function(data) {
      if (finished) return;
      if (data.match(/INFO]: Saved the world/)) {
        finish(null);
      }
    });

    async.waterfall([
      async.apply(self.verify, 'exists'),
      async.apply(self.verify, 'up'),
      async.apply(self.stuff, 'save-all')
    ], function(err) {
      if (err) finish(true);
    });
  }

""" + source[end:]

start = source.index("      case 'autosave':")
end = source.index("      case 'FTBInstall.sh':", start)

source = source[:start] + """      case 'autosave':
        var TIMEOUT_LENGTH = 2000;
        var tail = require('tail').Tail;
        var new_tail;
        var timeout;
        var finished = false;

        function stopWatching() {
          if (finished) return false;
          finished = true;
          clearTimeout(timeout);
          if (new_tail) new_tail.unwatch();
          return true;
        }

        try {
          new_tail = new tail(path.join(self.env.cwd, 'logs/latest.log'), {
            useWatchFile: true,
            fsWatchOptions: { interval: 500 },
            follow: true
          });
        } catch (err) {
          console.error('[TAIL] Autosave initialization failed:', err);
          stopWatching();
          return callback(err);
        }

        timeout = setTimeout(function() {
          if (stopWatching()) callback(null, true);
        }, TIMEOUT_LENGTH);

        new_tail.on('error', function(err) {
          console.error('[TAIL] Autosave read error:', err);
        });

        new_tail.on('line', function(data) {
          if (finished) return;

          if (data.match(/INFO]: Saving is already turned on/)) {
            if (stopWatching()) callback(null, true);
            return;
          }

          if (data.match(/INFO]: Turned on world auto-saving/)) {
            if (!stopWatching()) return;

            self.stuff('save-off', function(err) {
              if (err) return callback(err);
              return callback(null, false);
            });
          }
        });

        self.stuff('save-on');
        break;
""" + source[end:]

file.write_text(source)
print("[OK] Save-all and autosave lifecycle hardened")
