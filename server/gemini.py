import http.client
import json
import os
from contextlib import closing

from server.validation import MODEL, suggestions


def generate(action, raw):
    # One HTTPS POST. No redirects, provider SDK, retries, or prompt logging.
    key = os.environ["GEMINI_API_KEY"]
    try:
        with closing(http.client.HTTPSConnection("generativelanguage.googleapis.com", timeout=20)) as conn:
            conn.request("POST", f"/v1beta/models/{MODEL}:generateContent", raw,
                         {"Content-Type": "application/json", "x-goog-api-key": key})
            response = conn.getresponse()
            code = response.status
            if code in (401, 402, 403, 404):
                return {"error": "Gemini access is unavailable. Verify the free project and model."}, "unknown"
            if code == 429:
                # Only release automatically when the daily window is unambiguous.
                block = "unknown"
                try:
                    info = json.loads(response.read(65536))["error"]["details"]
                    ids = [v["quotaId"].lower() for d in info for v in d.get("violations", [])]
                    if ids and all("perday" in item for item in ids):
                        block = "daily"
                except Exception:
                    pass
                return {"error": "Gemini reported a rate or quota limit. Requests are paused."}, block
            if code != 200:
                return {"error": "Gemini could not answer. No changes were made."}, ""
            data = response.read(65537)
    except (OSError, http.client.HTTPException):
        return {"error": "Gemini timed out or could not be reached. The attempt counts toward usage."}, ""
    try:
        if len(data)>65536 or key.encode() in data:
            raise ValueError()
        candidate = json.loads(data)["candidates"][0]
        if candidate["finishReason"] != "STOP":
            raise ValueError()
        text = "".join(part["text"] for part in candidate["content"]["parts"] if not part.get("thought"))
        result = suggestions(action, text)
        if key in json.dumps(result, ensure_ascii=False):
            raise ValueError()
        return {"result": result}, ""
    except Exception:
        return {"error": "Gemini returned an incomplete or invalid suggestion. Nothing was saved."}, ""
