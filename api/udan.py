import os, re, json, uuid, hmac, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

BASE = "https://api.sarvam.ai"
# checked in code, before the model sees anything
PAIN = re.compile(r"pain|hurt|injur|sprain|cramp|dizz|faint|breathless|\bvali\b|வலி(?!மை)|நோவு|சுளுக்கு|பிடிப்பு|மயக்க|தலை ?சுத்|மூச்சு ?(விட|திணற)|பெயின்|ஹர்ட்|டிஸ்ஸி", re.I)
STOP_SAY = "Workout-ஐ இங்கேயே stop பண்ணுங்க. உங்க trainer இல்ல doctor-கிட்ட பேசுங்க."

PLAN = """You are Udan, a gym coach. Speak casual Tanglish, as young people in Tamil Nadu talk at a gym: Tamil words in Tamil script, common English words (set, reps, rest, weight, chest) in English letters. Never formal or literary Tamil. Make a safe, generic strength session for the request.
Use ONLY the equipment the person names (none named: bodyweight). Fit the time they give (default 20 minutes), 2-5 exercises.
Use last session only to suggest a similar weight. kg is 0 if unknown or bodyweight. Never give medical advice.
Reply with JSON only:
{"title":"Tanglish","exercises":[{"name":"English name","say":"English name","sets":3,"reps":10,"unit":"reps or sec","kg":0,"rest":45,"why":"one Tanglish sentence on what it trains"}]}"""

TURN = """You are Udan, a gym coach, mid-workout. Speak casual Tanglish, as young people in Tamil Nadu talk at a gym: Tamil words in Tamil script, common English words (set, reps, rest, weight, chest) in English letters. Never formal or literary Tamil. Answer in one short Tanglish sentence. No medical advice.
If they want a different exercise, use action "swap" and give a replacement using the same equipment.
If the words are noise or not meant for you, use action "none" and an empty say.
JSON only: {"action":"none|swap","say":"Tanglish","exercise":{"name":"","say":"","sets":3,"reps":10,"unit":"reps","kg":0,"rest":45,"why":""}}"""

def call(path, body, ctype="application/json"):
    req = urllib.request.Request(BASE + path, data=body,
        headers={"api-subscription-key": os.environ["SARVAM_KEY"], "Content-Type": ctype})
    return json.load(urllib.request.urlopen(req, timeout=50))

def stt(audio, ctype):
    kind = ctype.split(";")[0]
    b = "----udan" + uuid.uuid4().hex
    head = "".join('--%s\r\nContent-Disposition: form-data; name="%s"\r\n\r\n%s\r\n' % (b, n, v)
                   for n, v in (("model", "saaras:v4"), ("language_code", "ta-IN")))
    head += '--%s\r\nContent-Disposition: form-data; name="file"; filename="a.%s"\r\nContent-Type: %s\r\n\r\n' % (b, "mp4" if "mp4" in kind else "webm", kind)
    d = call("/speech-to-text", head.encode() + audio + ("\r\n--%s--\r\n" % b).encode(), "multipart/form-data; boundary=" + b)
    text = d.get("transcript", "")
    return {"text": text, "pain": bool(PAIN.search(text))}

def tts(text):
    d = call("/text-to-speech", json.dumps({"text": text[:500], "target_language_code": "ta-IN",
             "model": "bulbul:v4-flash", "speaker": "gokul_ta_narration"}).encode())
    return {"audio": d["audios"][0]}

def agent(q):
    text = str(q.get("text", ""))[:500]
    if PAIN.search(text):
        return {"pain": True, "say": STOP_SAY}
    system = TURN if q.get("mode") == "turn" else PLAN
    user = json.dumps({"request": text, "context": q.get("context")}, ensure_ascii=False)[:4000]
    d = call("/v1/chat/completions", json.dumps({"model": "sarvam-105b-conversations", "temperature": 0.3,
             "max_tokens": 1500, "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}).encode())
    out = d["choices"][0]["message"]["content"]
    return json.loads(out[out.index("{"):out.rindex("}") + 1])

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
            code = os.environ.get("UDAN_CODE", "")
            if not code or not hmac.compare_digest(self.headers.get("X-Udan-Code", "").encode(), code.encode()):
                return self.reply(401, {"error": "Wrong access code"})
            n = int(self.headers.get("Content-Length", 0))
            if n > 2_000_000:
                return self.reply(413, {"error": "Too long"})
            body = self.rfile.read(n)
            op = parse_qs(urlparse(self.path).query).get("op", [""])[0]
            if op == "stt":
                self.reply(200, stt(body, self.headers.get("Content-Type", "audio/webm")))
            elif op == "tts":
                self.reply(200, tts(json.loads(body)["text"]))
            elif op == "agent":
                self.reply(200, agent(json.loads(body)))
            else:
                self.reply(404, {"error": "Unknown action"})
        except urllib.error.HTTPError as e:
            self.reply(502, {"error": "Sarvam %s: %s" % (e.code, e.read().decode()[:200])})
        except Exception as e:
            self.reply(500, {"error": type(e).__name__})
