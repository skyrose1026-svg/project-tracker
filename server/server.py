"""Run from the repository root with python3 -m server.server."""
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from server.gemini import generate
from server.usage import usage
from server.validation import MODEL, payload, require

ROOT = Path(__file__).resolve().parents[1]
STATIC = {"index.html": "text/html", "css/styles.css": "text/css"}
STATIC.update({"js/"+name+".js":"text/javascript" for name in ("app","projects","ui","backup","storage","ai","help","calendar","tasks","dates","upcoming","library","recurrence","timeline","goals","checklist","guides","goal-ai","task-import","task-parser","task-preview","task-csv","task-progress","shared-tasks","project-picker","task-views")})
dispatch = threading.Lock()
failed = False


def request(data):
    global failed
    action = data.get("action")
    raw = payload(action, data.get("fields"))
    require(data.get("confirmed") == raw.decode())
    if not dispatch.acquire(blocking=False):
        return {"error": "A request is already in progress. Check usage before continuing."}
    try:
        if failed:
            raise RuntimeError()
        status = usage("reserve", period=data.get("period"))
        if not status["accepted"]:
            return {"error": status["message"] or "The day changed. Review the request again.", "status": status}
        answer, block = generate(action, raw)
        try:
            answer["status"] = usage(block or "status", period=status["reset"])
        except Exception:
            failed = True
            raise
        return answer
    finally:
        dispatch.release()


class Handler(BaseHTTPRequestHandler):
    timeout = 25

    def log_message(self, *args):
        pass

    def reply(self, data, code=200, mime="application/json"):
        if not isinstance(data, bytes):
            data = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", mime+"; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
        self.end_headers()
        self.wfile.write(data)

    def handle_one(self):
        host = self.headers.get("Host")
        port = self.server.server_port
        if host not in (f"localhost:{port}", f"127.0.0.1:{port}"):
            return self.reply({}, 403)
        if self.command == "GET":
            path = self.path[1:] or "index.html"
            if path in STATIC:
                return self.reply((ROOT/path).read_bytes(), mime=STATIC[path])
            if self.path == "/api/ai/status":
                if failed:
                    raise RuntimeError()
                return self.reply(usage())
            return self.reply({}, 404)
        if (self.headers.get("Origin") != "http://"+host or
                self.headers.get_content_type() != "application/json" or self.headers.get("Transfer-Encoding")):
            return self.reply({}, 403)
        size = int(self.headers.get("Content-Length", "0"))
        require(0 < size <= 32768)
        data = json.loads(self.rfile.read(size))
        require(isinstance(data, dict))
        if self.path == "/api/ai/preview":
            raw = payload(data.get("action"), data.get("fields"))
            return self.reply({"body":raw.decode(), "model":MODEL})
        if self.path == "/api/ai/reminders":
            return self.reply(usage("reminders"))
        if self.path == "/api/ai/request":
            return self.reply(request(data))
        self.reply({}, 404)

    def do_GET(self):
        try:
            self.handle_one()
        except (ValueError, TypeError, RecursionError):
            self.reply({"error":"Check the selected text, size, or AI configuration."}, 400)
        except Exception:
            self.reply({"error":"AI is unavailable. Check the server and usage database."}, 503)

    do_POST = do_GET


if __name__ == "__main__":
    os.umask(0o077)
    with ThreadingHTTPServer(("127.0.0.1", 8000), Handler) as server:
        print("Project Tracker at http://localhost:8000")
        server.serve_forever()
