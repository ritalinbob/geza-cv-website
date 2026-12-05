#!/usr/bin/env python3
"""
Lightweight Web Server with AI Chat Reverse Proxy & Live Remote MCP Endpoint.

- Serves static portfolio files (including /llms.txt, /llms-full.txt, /.well-known/agent.json)
- Proxies /api/chat and /api/contact to Mac mini M6 (n8n on port 5678)
- Exposes a live Model Context Protocol (MCP) Streamable HTTP server at /mcp
"""

import http.server
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

from mcp_server import GezaMCPServer, build_default_contact_forwarder

PORT = int(os.environ.get("PORT", 3030))
ENABLE_LAN_FALLBACK = os.environ.get("ENABLE_LAN_FALLBACK", "0") == "1"

MAC_MINI_CHAT_ENDPOINTS = [
    os.environ.get("MAC_MINI_CHAT_URL", "https://gezas-mac-mini.taild096ba.ts.net/webhook/resume-chat"),
] + ([
    "http://Gezas-Mac-mini.local:5678/webhook/resume-chat",
    "http://192.168.1.128:5678/webhook/resume-chat",
    "http://192.168.1.248:5678/webhook/resume-chat",
] if ENABLE_LAN_FALLBACK else [])

MAC_MINI_CONTACT_ENDPOINTS = [
    os.environ.get("MAC_MINI_CONTACT_URL", "https://gezas-mac-mini.taild096ba.ts.net/webhook/contact-submit"),
] + ([
    "http://Gezas-Mac-mini.local:5678/webhook/contact-submit",
    "http://192.168.1.128:5678/webhook/contact-submit",
    "http://192.168.1.248:5678/webhook/contact-submit",
] if ENABLE_LAN_FALLBACK else [])

MCP_SERVER = GezaMCPServer(
    contact_forwarder=build_default_contact_forwarder(MAC_MINI_CONTACT_ENDPOINTS),
)

DISCOVERY_STATIC_PATHS = {
    "/llms.txt",
    "/llms-full.txt",
    "/robots.txt",
    "/sitemap.xml",
    "/.well-known/agent.json",
    "/.well-known/mcp.json",
}


class ProxyHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        serve_dir = os.path.dirname(os.path.abspath(__file__))
        super().__init__(*args, directory=serve_dir, **kwargs)

    def _clean_path(self) -> str:
        return urllib.parse.urlsplit(self.path).path

    def _client_ip(self) -> str:
        xff = self.headers.get("X-Forwarded-For")
        if xff:
            return xff.split(",")[0].strip()
        x_real = self.headers.get("X-Real-IP")
        if x_real:
            return x_real.strip()
        return self.client_address[0] if self.client_address else "127.0.0.1"

    def end_headers(self):
        path = self._clean_path()
        if path in DISCOVERY_STATIC_PATHS:
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "public, max-age=300")
        elif path in ("/", "/index.html", "/cv", "/cv/", "/cv.html"):
            self.send_header("Cache-Control", "public, max-age=300, must-revalidate")
            self.send_header(
                "Link",
                '<https://gezahorvath.dev/llms.txt>; rel="alternate"; type="text/markdown"',
            )
            self.send_header("X-Robots-Tag", "index, follow")
        super().end_headers()

    def do_OPTIONS(self):
        path = self._clean_path()
        if path in ("/mcp", "/mcp/"):
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
            self.send_header(
                "Access-Control-Allow-Headers",
                "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version",
            )
            self.send_header("Access-Control-Expose-Headers", "Mcp-Session-Id, MCP-Protocol-Version")
            self.end_headers()
        elif path in ("/api/chat", "/api/contact"):
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Accept")
            self.end_headers()
        else:
            super().do_OPTIONS()

    def do_GET(self):
        path = self._clean_path()
        if path in ("/mcp", "/mcp/"):
            accept = (self.headers.get("Accept") or "").lower()
            # Per MCP Streamable HTTP spec, return 405 if client strictly requests an SSE stream only
            if "text/event-stream" in accept and "application/json" not in accept and "text/html" not in accept and "*/*" not in accept:
                self.send_response(405)
                self.send_header("Allow", "POST, GET, DELETE, OPTIONS")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                return

            doc = MCP_SERVER.get_discovery_document()
            body = json.dumps(doc, indent=2, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(body)
            return

        if path in ("/cv", "/cv/"):
            parsed = urllib.parse.urlsplit(self.path)
            self.path = "/cv.html" + (f"?{parsed.query}" if parsed.query else "")
            super().do_GET()
            return

        super().do_GET()

    def do_DELETE(self):
        path = self._clean_path()
        if path in ("/mcp", "/mcp/"):
            status, headers, body = MCP_SERVER.handle_http_delete(dict(self.headers.items()))
            self.send_response(status)
            for key, val in headers.items():
                self.send_header(key, val)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if body:
                self.wfile.write(body)
            return

        self.send_response(405)
        self.end_headers()

    def do_POST(self):
        path = self._clean_path()
        if path in ("/mcp", "/mcp/"):
            content_length = int(self.headers.get("Content-Length", 0))
            if content_length > 262144:  # 256 KB safety cap
                err_body = b'{"jsonrpc":"2.0","id":null,"error":{"code":-32600,"message":"Payload too large"}}'
                self.send_response(413)
                self.send_header("Content-Type", "application/json")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(err_body)
                return

            post_body = self.rfile.read(content_length)
            status, headers, body = MCP_SERVER.handle_http_post(
                post_body,
                headers=dict(self.headers.items()),
                client_ip=self._client_ip(),
            )
            self.send_response(status)
            for key, val in headers.items():
                self.send_header(key, val)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if body:
                self.wfile.write(body)
            return

        if path in ("/api/chat", "/api/contact"):
            endpoints = MAC_MINI_CHAT_ENDPOINTS if path == "/api/chat" else MAC_MINI_CONTACT_ENDPOINTS
            content_length = int(self.headers.get("Content-Length", 0))
            post_body = self.rfile.read(content_length)

            for endpoint in endpoints:
                try:
                    req = urllib.request.Request(
                        endpoint,
                        data=post_body,
                        headers={
                            "Content-Type": "application/json",
                            "Accept": "application/json",
                        },
                        method="POST",
                    )
                    req_timeout = 45 if endpoint.startswith("https://") else 5
                    with urllib.request.urlopen(req, timeout=req_timeout) as response:
                        res_data = response.read()
                        self.send_response(200)
                        self.send_header("Content-Type", "application/json")
                        self.send_header("Access-Control-Allow-Origin", "*")
                        self.end_headers()
                        self.wfile.write(res_data)
                        return
                except (BrokenPipeError, ConnectionResetError):
                    return
                except Exception as e:
                    print(f"[Proxy] Error contacting {endpoint}: {e}", file=sys.stderr)
                    continue

            # Fallback if unreachable
            try:
                self.send_response(502)
                self.send_header("Content-Type", "application/json")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(b'{"status":"error","message":"Mac mini automation backend unreachable"}')
            except (BrokenPipeError, ConnectionResetError):
                pass
        else:
            self.send_response(404)
            self.end_headers()


if __name__ == "__main__":
    server_address = ("", PORT)
    httpd = http.server.ThreadingHTTPServer(server_address, ProxyHTTPRequestHandler)
    print(f"🚀 Server running at http://localhost:{PORT}/")
    print(f"   • Live MCP Endpoint:  http://localhost:{PORT}/mcp")
    print(f"   • AI Discovery:       http://localhost:{PORT}/llms.txt & /.well-known/agent.json")
    print(f"   • Backend Proxies:    /api/chat & /api/contact")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.")
        sys.exit(0)
