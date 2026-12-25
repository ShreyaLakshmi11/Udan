import os, json, base64, sys, urllib.request
k = os.environ["SARVAM_KEY"]
txt = sys.argv[1] if len(sys.argv) > 1 else "வணக்கம், நான் உடன். இன்று உங்கள் உடற்பயிற்சியைத் தொடங்குவோம்."
body = json.dumps({"text": txt, "language_code": "ta-IN"}).encode()
req = urllib.request.Request("https://api.sarvam.ai/text-to-speech", data=body,
    headers={"api-subscription-key": k, "Content-Type": "application/json"})
data = json.load(urllib.request.urlopen(req, timeout=60))
open("first.wav", "wb").write(base64.b64decode(data["audios"][0]))
print("OK saved first.wav")
