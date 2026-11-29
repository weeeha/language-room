"""Static server for the viewer spike that also records results.

Serves spike/viewer/ and, when given, a media folder at /media/. The page POSTs
its numbers to /results; each one is appended as a JSON line to the results
file, so runs in different browsers end up in one place.

Usage: python3 serve.py [--port 5173] [--media ../../media]
       python3 serve.py --dir ../xr --host 0.0.0.0 --port 5443 --cert C --key K --results-name spike-xr-results.jsonl
"""
import argparse
import json
import os
import ssl
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))


class Handler(SimpleHTTPRequestHandler):
    media_dir = None
    results_path = None

    def translate_path(self, path):
        if self.media_dir and path.startswith("/media/"):
            rel = path[len("/media/"):].split("?", 1)[0]
            return os.path.join(self.media_dir, *rel.split("/"))
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        if self.path.startswith("/shot?name="):
            name = os.path.basename(self.path.split("=", 1)[1]) + ".png"
            samples = os.path.join(self.media_dir, "samples")
            os.makedirs(samples, exist_ok=True)
            with open(os.path.join(samples, name), "wb") as f:
                f.write(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            print("shot:", name)
            self.send_response(204)
            self.end_headers()
            return
        if self.path != "/results":
            self.send_error(404)
            return
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        record = json.loads(body)
        record["receivedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with open(self.results_path, "a") as f:
            f.write(json.dumps(record) + "\n")
        print("result:", json.dumps(record))
        self.send_response(204)
        self.end_headers()


def parse_args(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=5173)
    parser.add_argument("--host", default="127.0.0.1", help="0.0.0.0 exposes the folder and media to the local network")
    parser.add_argument("--dir", default=HERE, help="folder to serve (default: spike/viewer)")
    parser.add_argument("--media", default=os.path.join(HERE, "..", "..", "media"))
    parser.add_argument("--cert", help="TLS certificate; serves HTTPS together with --key")
    parser.add_argument("--key", help="TLS private key; serves HTTPS together with --cert")
    parser.add_argument("--results-name", default="spike-results.jsonl", help="results file inside the media folder")
    args = parser.parse_args(argv)
    if bool(args.cert) != bool(args.key):
        parser.error("--cert and --key go together")
    return args


def build_server(args):
    media = os.path.abspath(args.media)
    os.makedirs(media, exist_ok=True)

    # A subclass per server, so two servers in one process do not share folders.
    class ServerHandler(Handler):
        media_dir = media
        results_path = os.path.join(media, args.results_name)

    server = ThreadingHTTPServer((args.host, args.port), partial(ServerHandler, directory=os.path.abspath(args.dir)))
    if args.cert:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(args.cert, args.key)
        server.socket = context.wrap_socket(server.socket, server_side=True)
    return server


def main():
    args = parse_args()
    server = build_server(args)
    handler = server.RequestHandlerClass.func
    scheme = "https" if args.cert else "http"
    print(f"serving {os.path.abspath(args.dir)} on {scheme}://{args.host}:{server.server_address[1]}, results to {handler.results_path}")
    server.serve_forever()


if __name__ == "__main__":
    main()
