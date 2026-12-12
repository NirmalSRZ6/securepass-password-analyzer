"""Flask serves the page and local assets. Passwords belong in the browser."""

from flask import Flask, render_template


def create_app():
    app = Flask(__name__)
    app.config.update(DEBUG=False, TRUSTED_HOSTS=["127.0.0.1", "localhost"])

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.after_request
    def set_security_headers(response):
        response.headers["Content-Security-Policy"] = (
            "default-src 'none'; script-src 'self'; style-src 'self'; "
            "img-src 'self'; connect-src 'none'; form-action 'none'; "
            "base-uri 'none'; frame-ancestors 'none'; worker-src 'none'; "
            "object-src 'none'; require-trusted-types-for 'script'; trusted-types 'none'"
        )
        response.headers["Permissions-Policy"] = (
            "camera=(), microphone=(), geolocation=(), clipboard-read=(), "
            "clipboard-write=(self)"
        )
        response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
        response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
        response.headers["X-Frame-Options"] = "DENY"
        if response.mimetype == "text/html":
            response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    return app
