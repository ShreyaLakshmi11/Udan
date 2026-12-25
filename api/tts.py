import os, json, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler

class handler(BaseHTTPRequestHandler):
    def reply(self, code, data):
        body = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        try:
            n = int(self.headers.get("Content-Length", 0))
            text = json.loads(self.rfile.read(n))["text"][:300]
            payload = {"text": text, "target_language_code": "ta-IN",
                       "model": "bulbul:v4-flash", "speaker": "gokul_ta_narration"}
            req = urllib.request.Request("https://api.sarvam.ai/text-to-speech",
                data=json.dumps(payload).encode(),
                headers={"api-subscription-key": os.environ["SARVAM_KEY"],
                         "Content-Type": "application/json"})
            d = json.load(urllib.request.urlopen(req, timeout=30))
            self.reply(200, {"audio": d["audios"][0]})
        except urllib.error.HTTPError as e:
            self.reply(e.code, {"error": e.read().decode()[:300]})
        except Exception as e:
            self.reply(500, {"error": type(e).__name__})
