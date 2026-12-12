"""Loopback-only entry point. The Windows launcher also opens a browser."""

import http.client
import os
from threading import Thread
import webbrowser

from werkzeug.serving import WSGIRequestHandler, make_server

from securepass import create_app

HOST = "127.0.0.1"
PORT = 5000
URL = f"http://{HOST}:{PORT}/"


class LocalRequestHandler(WSGIRequestHandler):
    def log_error(self, *args):
        # HTTP parser errors may include the raw request line.
        self.log("error", "Request rejected")

    def log_request(self, code="-", size="-"):
        # Keep URLs and query strings out of the development access log.
        self.log("info", "HTTP %s", code)


def open_when_ready():
    # A direct loopback request bypasses environment proxy settings.
    connection = http.client.HTTPConnection(HOST, PORT, timeout=10)
    try:
        connection.request("GET", "/")
        response = connection.getresponse()
        if response.status != 200 or b'id="analyzer"' not in response.read():
            print("SecurePass could not load the dashboard. Check the project files.")
            return
    except (OSError, http.client.HTTPException):
        print(f"Startup check timed out. Once the server is ready, open {URL}")
        return
    finally:
        connection.close()

    print("Dashboard ready. Opening your default browser...", flush=True)
    try:
        if os.name == "nt":
            os.startfile(URL)
        elif not webbrowser.open_new_tab(URL):
            raise OSError
    except OSError:
        print(f"Could not start your browser automatically. Open {URL} manually.")


def serve(open_browser=False):
    # Bind first. An occupied port must never open a different application.
    try:
        server = make_server(HOST, PORT, create_app(), threaded=True,
                             request_handler=LocalRequestHandler)
    except (OSError, SystemExit):
        print(f"Cannot start SecurePass on port {PORT}. Close any other instance and retry.")
        return 1
    with server:
        print(f"SecurePass runs at {URL}", flush=True)
        print("Keep this window open. Press Ctrl+C to stop SecurePass.", flush=True)
        if open_browser:
            Thread(target=open_when_ready, daemon=True).start()
        server.serve_forever()
    return 0


if __name__ == "__main__":
    raise SystemExit(serve())
