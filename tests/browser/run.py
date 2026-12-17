"""Run the interaction suite against both loopback hosts using disposable ports."""
import os
import subprocess
import sys
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from server.server import Handler
from server import usage


def main(playwright, chromium):
    with tempfile.TemporaryDirectory() as tmp:
        usage.DB = Path(tmp) / "usage.sqlite3"
        os.environ["AI_ENABLED"] = "0"
        env = {**os.environ, "TMPDIR": tmp}
        for handler in (partial(SimpleHTTPRequestHandler, directory=ROOT), Handler):
            with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
                thread = Thread(target=server.serve_forever)
                thread.start()
                try:
                    subprocess.run(["node", "tests/browser/task-views.mjs", playwright, chromium,
                                    str(server.server_port)], cwd=ROOT, env=env, check=True)
                finally:
                    server.shutdown()
                    thread.join()


if __name__ == "__main__":
    main(*sys.argv[1:])
