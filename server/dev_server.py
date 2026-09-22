#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
DreamEupho 本地开发统一服务
- 静态资源托管（当前目录）
- /api/* 请求自动透明代理到后端 8090 端口（无需修改前端代码，完全模拟线上反向代理）
- 开发模式静态文件响应头添加 Cache-Control 避免浏览器旧缓存干扰
"""
import sys
import os
import urllib.request
import urllib.error
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

API_TARGET = os.environ.get("API_TARGET", "http://127.0.0.1:8090")
ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class DevHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def do_GET(self):
        if self.path.startswith("/api/"):
            self._proxy()
        else:
            super().do_GET()

    def do_POST(self):
        if self.path.startswith("/api/"):
            self._proxy()
        else:
            self.send_error(405, "Method Not Allowed")

    def do_DELETE(self):
        if self.path.startswith("/api/"):
            self._proxy()
        else:
            self.send_error(405, "Method Not Allowed")
    def do_OPTIONS(self):
        if self.path.startswith("/api/"):
            self._proxy()
        else:
            self.send_error(405, "Method Not Allowed")

    def _proxy(self):
        target_url = API_TARGET + self.path
        body = None
        content_len = int(self.headers.get("Content-Length", 0))
        if content_len > 0:
            body = self.rfile.read(content_len)

        headers = {}
        for k, v in self.headers.items():
            if k.lower() not in ("host", "content-length"):
                headers[k] = v

        req = urllib.request.Request(target_url, data=body, headers=headers, method=self.command)
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                self.send_response(resp.status)
                for k, v in resp.headers.items():
                    if k.lower() not in ("transfer-encoding", "content-encoding"):
                        self.send_header(k, v)
                self.end_headers()
                self.wfile.write(resp.read())
        except urllib.error.HTTPError as e:
            self.send_response(e.code)
            for k, v in e.headers.items():
                if k.lower() not in ("transfer-encoding", "content-encoding"):
                    self.send_header(k, v)
            self.end_headers()
            self.wfile.write(e.read())
        except Exception as e:
            self.send_error(502, f"Bad Gateway (Dev API server unreachable at {API_TARGET}): {e}")

    def end_headers(self):
        # 开发模式禁用静态文件缓存，保证修改即时刷新
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.send_header("Pragma", "no-cache")
            self.send_header("Expires", "0")
        super().end_headers()


def run():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    host = sys.argv[2] if len(sys.argv) > 2 else "0.0.0.0"
    server = ThreadingHTTPServer((host, port), DevHandler)
    print(f"DreamEupho Dev Server running at http://{host}:{port}/ (Root: {ROOT_DIR}, API Proxy -> {API_TARGET})", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    run()
