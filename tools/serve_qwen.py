"""Serve Etiketka locally and relay explicit photo searches to a Qwen service."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from urllib.error import URLError
from urllib.parse import unquote, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]
MAX_UPLOAD = 10 * 1024 * 1024
MAX_RESPONSE = 128 * 1024


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, upstream, **kwargs):
        self.upstream = upstream
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def reply(self, value, status=200):
        body = json.dumps(value, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def request_qwen(self, path, data=None, headers=None):
        request = Request(self.upstream + path, data=data, headers=headers or {})
        with build_opener(NoRedirect).open(request, timeout=30) as response:
            body = response.read(MAX_RESPONSE + 1)
        if len(body) > MAX_RESPONSE:
            raise ValueError("unexpected Qwen response size")
        return json.loads(body)

    def do_GET(self):
        if self.path == "/api/qwen/health":
            try:
                status = self.request_qwen("/health")
                available = status.get("status") == "ok" and status.get("backend") == "qwen"
            except (URLError, OSError, ValueError, AttributeError):
                available = False
            self.reply({"available": available})
        elif any(part.startswith(".") for part in unquote(urlsplit(self.path).path).split("/") if part):
            self.send_error(404)
        else:
            super().do_GET()

    def list_directory(self, path):
        self.send_error(404)
        return None

    def do_POST(self):
        if self.path != "/api/qwen/search":
            self.send_error(404)
            return
        if self.headers.get("Origin") != f"http://127.0.0.1:{self.server.server_port}":
            self.reply({"error": "Откройте приложение по локальному адресу из команды запуска."}, 403)
            return
        upload_type = self.headers.get("Content-Type", "")
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            size = 0
        if not 0 < size <= MAX_UPLOAD or not upload_type.startswith("multipart/form-data;"):
            self.reply({"error": "Нужен файл изображения размером до 10 МБ."}, 400)
            return
        try:
            status = self.request_qwen("/health")
            if status.get("status") != "ok" or status.get("backend") != "qwen":
                raise ValueError("Qwen unavailable")
            result = self.request_qwen("/v1/search", self.rfile.read(size), {"Content-Type": upload_type})
            if not isinstance(result.get("alternatives"), list) or not isinstance(result.get("no_wine"), bool):
                raise ValueError("unexpected Qwen response")
        except (URLError, OSError, ValueError, AttributeError):
            self.reply({"error": "Сервис Qwen не ответил или вернул неподдерживаемый результат."}, 502)
            return
        self.reply(result)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    upstream = os.environ.get("ETIKETKA_QWEN_URL", "").rstrip("/")
    url = urlsplit(upstream)
    if (not url.hostname or url.username or url.password or url.query or url.fragment
            or not (url.scheme == "https" or (url.scheme == "http" and url.hostname == "127.0.0.1"))):
        parser.error("Укажите ETIKETKA_QWEN_URL с адресом HTTPS сервиса Qwen.")
    with ThreadingHTTPServer(("127.0.0.1", args.port), partial(Handler, upstream=upstream)) as server:
        print(f"http://127.0.0.1:{server.server_port}/qwen.html", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
