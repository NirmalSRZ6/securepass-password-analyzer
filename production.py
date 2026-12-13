"""Render entry point. Keep the Windows launcher restricted to loopback."""

import os
import re

from securepass import create_app


def production_app():
    hostname = os.environ.get("RENDER_EXTERNAL_HOSTNAME", "")
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*\.onrender\.com", hostname):
        raise RuntimeError("Render must provide the service hostname.")
    app = create_app()
    app.config["TRUSTED_HOSTS"] = [hostname]
    return app


if __name__ == "__main__":
    from waitress import serve

    # Render terminates TLS before forwarding requests to this process.
    serve(production_app(), host="0.0.0.0", port=int(os.environ["PORT"]),
          url_scheme="https", expose_tracebacks=False)
