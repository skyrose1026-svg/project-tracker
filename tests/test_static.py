import re
import threading
import unittest
from html.parser import HTMLParser
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from urllib.parse import urljoin

from server.server import Handler, ROOT, STATIC


class EntryAssets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.assets = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "link" and "stylesheet" in attrs.get("rel", "").split():
            self.assets[attrs["href"]] = "text/css"
        if tag == "script" and "src" in attrs:
            self.assets[attrs["src"]] = "text/javascript"


class StaticServing(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.port = server.server_port
        cls.addClassCleanup(server.server_close)
        thread = threading.Thread(target=server.serve_forever)
        thread.start()
        cls.addClassCleanup(thread.join)
        cls.addClassCleanup(server.shutdown)

    def fetch(self, path, method="GET", headers=None):
        connection = HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            connection.request(method, path, headers=headers or {})
            response = connection.getresponse()
            return response.status, response.headers.get_content_type(), response.read()
        finally:
            connection.close()

    def test_entry_and_modules(self):
        index = (ROOT / "index.html").read_bytes()
        for path in ("/", "/index.html"):
            self.assertEqual(self.fetch(path), (200, "text/html", index))
        parser = EntryAssets()
        parser.feed(index.decode())
        self.assertIn("text/css", parser.assets.values())
        self.assertIn("text/javascript", parser.assets.values())
        assets = dict(parser.assets)
        for module in (ROOT / "js").rglob("*.js"):
            path = module.relative_to(ROOT).as_posix()
            assets[path] = "text/javascript"
            # Named imports/re-exports, side-effect imports and literal import().
            for spec in re.findall(r"""\b(?:from\s*|import\s*(?:\(\s*)?)["']([^"']+)["']""",
                                   module.read_text(encoding="utf-8")):
                if spec.startswith((".", "/")):
                    with self.subTest(module=path, specifier=spec):
                        self.assertIn(urljoin("/" + path, spec)[1:], STATIC)
        for path, mime in assets.items():
            with self.subTest(asset=path):
                self.assertEqual(self.fetch("/" + path), (200, mime, (ROOT / path).read_bytes()))

    def test_restricted_paths(self):
        for path in ("/missing.js", "/js/", "/.env", "/.git/config", "/server/server.py",
                     "/usage.sqlite3", "/js/../server/server.py", "/%2e%2e/.env"):
            with self.subTest(path=path):
                self.assertIn(self.fetch(path)[0], (403, 404))

    def test_host_and_origin(self):
        self.assertEqual(self.fetch("/", headers={"Host": "untrusted.invalid"})[0], 403)
        for origin in ({}, {"Origin": "http://untrusted.invalid"}):
            headers = {"Content-Type": "application/json", **origin}
            self.assertEqual(self.fetch("/api/ai/preview", "POST", headers)[0], 403)
