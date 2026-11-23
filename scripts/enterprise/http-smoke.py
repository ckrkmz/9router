"""Exercise the standalone build against an ephemeral loopback SSE provider."""
import http.client
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = Path(__file__).resolve().parents[2]
SERVER = ROOT / ".next/standalone/custom-server.js"


class Provider(BaseHTTPRequestHandler):
    calls = 0

    def log_message(self, *args):
        pass

    def do_POST(self):
        Provider.calls += 1
        self.rfile.read(int(self.headers["Content-Length"]))
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        for delta, finish in [({"role": "assistant", "content": "fixture-ok"}, None), ({}, "stop")]:
            event = {"id": "fixture", "object": "chat.completion.chunk", "model": "fixture",
                     "choices": [{"index": 0, "delta": delta, "finish_reason": finish}]}
            self.wfile.write(("data: " + json.dumps(event) + "\n\n").encode())
        self.wfile.write(b"data: [DONE]\n\n")


def smoke():
    with tempfile.TemporaryDirectory() as tmp, ThreadingHTTPServer(("127.0.0.1", 0), Provider) as mock:
        threading.Thread(target=mock.serve_forever, daemon=True).start()
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        password = secrets.token_hex()
        env = dict(PATH=os.environ["PATH"], HOME=tmp, DATA_DIR=tmp + "/data", PORT=str(port),
                   BASE_URL=f"http://127.0.0.1:{port}", HOSTNAME="127.0.0.1", NODE_ENV="production",
                   NEXT_TELEMETRY_DISABLED="1", ENABLE_REQUEST_LOGS="false", INITIAL_PASSWORD=password,
                   API_KEY_SECRET=secrets.token_hex(), JWT_SECRET=secrets.token_hex(),
                   NINEROUTER_INSTALL_TYPE="community-scripts")
        def call(method, path, status, data=None, headers=None):
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
            try:
                conn.request(method, path, None if data is None else json.dumps(data),
                             {"Content-Type": "application/json", **(headers or {})})
                res = conn.getresponse()
                assert res.status == status, (method, path, res.status, status)
                return res.headers, res.read()
            finally:
                conn.close()
        proc = subprocess.Popen([shutil.which("node"), SERVER], env=env, cwd=SERVER.parent,
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(80):
                if proc.poll() is not None:
                    raise RuntimeError("Standalone gateway exited during startup")
                try:
                    call("GET", "/api/health", 200)
                    break
                except ConnectionRefusedError:
                    time.sleep(0.1)
            hd, _ = call("POST", "/api/auth/login", 200, {"password": password})
            cookie = {"Cookie": hd["Set-Cookie"].split(";")[0]}
            for action in ("update", "shutdown"):
                call("POST", "/api/version/" + action, 409, {}, cookie)
            _, b = call("POST", "/api/provider-nodes", 201,
                        {"name": "Fixture", "prefix": "fixture", "apiType": "chat",
                         "baseUrl": f"http://127.0.0.1:{mock.server_port}/v1"}, cookie)
            node = json.loads(b)["node"]["id"]
            call("POST", "/api/providers", 201, {"name": "fixture", "provider": node, "apiKey": "fixture"}, cookie)
            _, b = call("POST", "/api/keys", 201, {"name": "test", "rpmLimit": 1}, cookie)
            key = json.loads(b)
            auth = {"Authorization": "Bearer " + key["key"]}
            payload = {"model": "fixture/fixture", "stream": True, "messages": [{"role": "user", "content": "test"}]}
            # Avoid crossing the fixed-minute boundary between the two calls.
            if time.time() % 60 > 53:
                time.sleep(60 - time.time() % 60 + 0.05)
            _, stream = call("POST", "/v1/chat/completions", 200, payload, auth)
            assert b"fixture-ok" in stream and b"[DONE]" in stream
            hd, _ = call("POST", "/api/v1/chat/completions", 429, payload, auth)
            assert int(hd["Retry-After"]) > 0 and Provider.calls == 1
            call("PUT", "/api/keys/" + key["id"], 200, {"expiresAt": "2000-01-01T00:00:00Z"}, cookie)
            call("GET", "/v1/models", 401, headers=auth)
            print("PASS: managed update/shutdown 409, streamed response, one provider call, RPM 429, expiry 401")
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
            mock.shutdown()


if __name__ == "__main__":
    smoke()
