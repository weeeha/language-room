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
from urllib.parse import unquote

HERE = os.path.dirname(os.path.abspath(__file__))


class Handler(SimpleHTTPRequestHandler):
    media_dir = None
    results_path = None

    def translate_path(self, path):
        if self.media_dir and path.startswith("/media/"):
            rel = unquote(path[len("/media/"):].split("?", 1)[0].split("#", 1)[0])
            full = os.path.realpath(os.path.join(self.media_dir, *rel.split("/")))
            media = os.path.realpath(self.media_dir)
            # Only files inside media/, and never the TLS key and certificate in media/certs/.
            inside = os.path.commonpath([full, media]) == media
            if not inside or os.path.commonpath([full, os.path.join(media, "certs")]) == os.path.join(media, "certs"):
                return os.path.join(media, ".refused", "not-served")
            return full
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


class TLSServer(ThreadingHTTPServer):
    """HTTPS server that runs each TLS handshake in the request's own thread, with a
    timeout, so a client that connects and never finishes the handshake cannot block accept()."""

    handshake_timeout = 10

    def __init__(self, address, handler, context):
        self.context = context
        super().__init__(address, handler)

    def get_request(self):
        sock, addr = self.socket.accept()
        return self.context.wrap_socket(sock, server_side=True, do_handshake_on_connect=False), addr

    def finish_request(self, request, client_address):
        request.settimeout(self.handshake_timeout)
        request.do_handshake()
        request.settimeout(None)
        super().finish_request(request, client_address)

    def handle_error(self, request, client_address):
        # A browser that rejects the self-signed certificate drops the handshake; that is not news.
        import sys
        if isinstance(sys.exc_info()[1], (ssl.SSLError, TimeoutError, ConnectionError)):
            return
        super().handle_error(request, client_address)


def build_server(args):
    media = os.path.abspath(args.media)
    os.makedirs(media, exist_ok=True)

    # A subclass per server, so two servers in one process do not share folders.
    class ServerHandler(Handler):
        media_dir = media
        results_path = os.path.join(media, args.results_name)

    handler = partial(ServerHandler, directory=os.path.abspath(args.dir))
    if not args.cert:
        return ThreadingHTTPServer((args.host, args.port), handler)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(args.cert, args.key)
    return TLSServer((args.host, args.port), handler, context)


def main():
    args = parse_args()
    server = build_server(args)
    handler = server.RequestHandlerClass.func
    scheme = "https" if args.cert else "http"
    print(f"serving {os.path.abspath(args.dir)} on {scheme}://{args.host}:{server.server_address[1]}, results to {handler.results_path}")
    server.serve_forever()


if __name__ == "__main__":
    main()
