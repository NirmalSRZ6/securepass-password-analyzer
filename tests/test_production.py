"""Deployment checks that do not require Render or a running web server."""

import unittest
from unittest.mock import patch

from production import production_app
from securepass import create_app


class ProductionTests(unittest.TestCase):
    @patch.dict("os.environ", RENDER_EXTERNAL_HOSTNAME="example.onrender.com", FLASK_DEBUG="1")
    def test_trust_only_assigned_host_and_keep_local_app_separate(self):
        app = production_app()
        self.assertFalse(app.debug)
        client = app.test_client()
        response = client.get("/", base_url="https://example.onrender.com")
        self.assertEqual(response.status_code, 200)
        self.assertIn("connect-src 'none'", response.headers["Content-Security-Policy"])
        for host in ("localhost", "other.onrender.com", "example.onrender.com.invalid"):
            self.assertEqual(client.get("/", headers={"Host": host}).status_code, 400)
        self.assertEqual(create_app().test_client().get("/").status_code, 200)

    def test_invalid_or_missing_hostname_fails_closed(self):
        for host in ("", ".onrender.com", "*", "https://example.onrender.com", "example.org"):
            with patch.dict("os.environ", RENDER_EXTERNAL_HOSTNAME=host):
                with self.assertRaises(RuntimeError):
                    production_app()
