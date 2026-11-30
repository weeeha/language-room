"""Tests for the spike server flags (plan-webxr-spike.md, task 1).

Run: python3 -m unittest discover -s spike/viewer -p "test_*.py" -v
"""
import json
import os
import shutil
import socket
import ssl
import subprocess
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from contextlib import redirect_stderr
from io import StringIO

import serve


def start(server):
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server.server_address[1]


class ParseArgsTest(unittest.TestCase):
    def test_defaults_keep_phase_0_behaviour(self):
        args = serve.parse_args([])
        self.assertEqual(args.host, "127.0.0.1")
        self.assertIsNone(args.cert)
        self.assertIsNone(args.key)
        self.assertEqual(args.results_name, "spike-results.jsonl")
        self.assertEqual(args.port, 5173)
        self.assertEqual(os.path.abspath(args.dir), serve.HERE)

    def test_cert_without_key_is_an_error(self):
        with redirect_stderr(StringIO()), self.assertRaises(SystemExit):
            serve.parse_args(["--cert", "a.crt"])


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)

    def serve(self, argv):
        server = serve.build_server(serve.parse_args(argv))
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        return start(server)

    def test_results_post_appends_one_line(self):
        port = self.serve(["--port", "0", "--media", self.tmp, "--results-name", "x.jsonl"])
        req = urllib.request.Request(
            f"http://127.0.0.1:{port}/results", data=json.dumps({"kind": "xr-turn"}).encode(), method="POST"
        )
        with urllib.request.urlopen(req) as res:
            self.assertEqual(res.status, 204)
        with open(os.path.join(self.tmp, "x.jsonl")) as f:
            lines = f.read().splitlines()
        self.assertEqual(len(lines), 1)
        record = json.loads(lines[0])
        self.assertEqual(record["kind"], "xr-turn")
        self.assertIn("receivedAt", record)

    def test_media_route_refuses_paths_outside_media_and_the_certs_folder(self):
        media = os.path.join(self.tmp, "media")
        os.makedirs(os.path.join(media, "certs"))
        with open(os.path.join(self.tmp, "outside.txt"), "w") as f:
            f.write("secret")
        with open(os.path.join(media, "certs", "spike.key"), "w") as f:
            f.write("key")
        with open(os.path.join(media, "ok.txt"), "w") as f:
            f.write("ok")
        port = self.serve(["--port", "0", "--media", media])
        conn = socket.create_connection(("127.0.0.1", port))
        conn.sendall(b"GET /media/../outside.txt HTTP/1.0\r\n\r\n")
        reply = b""
        while chunk := conn.recv(4096):
            reply += chunk
        conn.close()
        self.assertIn(b" 404 ", reply.split(b"\r\n", 1)[0])
        self.assertNotIn(b"secret", reply)
        with self.assertRaises(urllib.error.HTTPError) as caught:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/media/certs/spike.key")
        self.assertEqual(caught.exception.code, 404)
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/media/ok.txt") as res:
            self.assertEqual(res.read(), b"ok")

    def make_cert(self):
        cert, key = os.path.join(self.tmp, "t.crt"), os.path.join(self.tmp, "t.key")
        subprocess.run(
            ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
             "-subj", "/CN=language-room-spike", "-addext", "subjectAltName=DNS:localhost",
             "-keyout", key, "-out", cert],
            check=True, capture_output=True,
        )
        return cert, key

    @unittest.skipUnless(shutil.which("openssl"), "openssl not installed")
    def test_an_idle_connection_does_not_block_https(self):
        site = os.path.join(self.tmp, "site")
        os.makedirs(site)
        with open(os.path.join(site, "index.html"), "w") as f:
            f.write("ok")
        cert, key = self.make_cert()
        port = self.serve(["--port", "0", "--dir", site, "--media", self.tmp, "--cert", cert, "--key", key])
        idle = socket.create_connection(("127.0.0.1", port))
        self.addCleanup(idle.close)
        context = ssl.create_default_context(cafile=cert)
        with urllib.request.urlopen(f"https://localhost:{port}/index.html", context=context, timeout=3) as res:
            self.assertEqual(res.read().decode(), "ok")

    @unittest.skipUnless(shutil.which("openssl"), "openssl not installed")
    def test_https_serves_the_dir(self):
        site = os.path.join(self.tmp, "site")
        os.makedirs(site)
        with open(os.path.join(site, "index.html"), "w") as f:
            f.write("ok")
        cert, key = os.path.join(self.tmp, "t.crt"), os.path.join(self.tmp, "t.key")
        subprocess.run(
            ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
             "-subj", "/CN=language-room-spike", "-addext", "subjectAltName=DNS:localhost",
             "-keyout", key, "-out", cert],
            check=True, capture_output=True,
        )
        port = self.serve(["--port", "0", "--dir", site, "--media", self.tmp, "--cert", cert, "--key", key])
        context = ssl.create_default_context(cafile=cert)
        with urllib.request.urlopen(f"https://localhost:{port}/index.html", context=context) as res:
            self.assertEqual(res.read().decode(), "ok")


if __name__ == "__main__":
    unittest.main()
