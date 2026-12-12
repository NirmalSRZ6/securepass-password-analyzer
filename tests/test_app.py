"""Check the page and the boundary between the browser and Flask."""

import re
import unittest
from unittest.mock import patch

from securepass import create_app


class SecurePassTests(unittest.TestCase):
    def setUp(self):
        self.app = create_app()
        self.app.testing = True
        self.client = self.app.test_client()

    def test_password_fields_are_masked_and_cannot_submit(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        html = response.get_data(as_text=True)
        self.assertIn("SecurePass – Password Security Analyzer", html)
        self.assertNotRegex(html.lower(), r"<(form|textarea)\b")
        fields = re.findall(r'<input type="password"[^>]*>', html)
        self.assertEqual(len(fields), 2)
        for field in fields:
            self.assertIn('autocomplete="off"', field)
            self.assertNotRegex(field, r"\b(name|form|value)\s*=")
        self.assertIn('id="generated-password"', fields[1])
        self.assertIn("readonly", fields[1])
        self.assertNotIn("Set-Cookie", response.headers)

    def test_page_loads_local_assets(self):
        html = self.client.get("/").get_data(as_text=True)
        for file in ("css/style.css", "js/main.js", "mark.svg", "shield.svg"):
            path = f"/static/{file}"
            with self.subTest(path=path), self.client.get(path) as response:
                self.assertIn(path, html)
                self.assertEqual(response.status_code, 200)
                self.assertTrue(response.data)

    def test_analysis_modules_are_served_locally(self):
        for file in ("analysis.js", "words.js", "generator.js"):
            with self.subTest(file=file), self.client.get("/static/js/" + file) as response:
                self.assertEqual(response.status_code, 200)
                self.assertIn("javascript", response.mimetype)
                self.assertNotIn("Set-Cookie", response.headers)

    def test_dashboard_starts_empty_with_local_resources(self):
        html = self.client.get("/").get_data(as_text=True)
        self.assertIn('aria-label="Show password"', html)
        self.assertIn('aria-valuenow="0"', html)
        self.assertIn('id="warning" role="alert" hidden', html)
        self.assertEqual(html.count("data-rule="), 5)
        self.assertNotRegex(html, r'(?:src|href)="(?!/static/|#)')

    def test_generator_defaults_and_privacy_warning(self):
        html = self.client.get("/").get_data(as_text=True)
        section = html.split('<section id="generator"', 1)[1].split("</main>", 1)[0]
        self.assertIn('type="range" min="8" max="128" value="20"', section)
        self.assertEqual(len(re.findall(r'data-group="\w+" checked', section)), 4)
        self.assertIn('id="exclude-ambiguous"', section)
        self.assertIn('id="clipboard-warning"', section)
        self.assertIn('aria-describedby="clipboard-warning" disabled', section)
        self.assertIn('id="back"', section)

    def test_only_page_and_static_routes_exist(self):
        rules = list(self.app.url_map.iter_rules())
        self.assertCountEqual([rule.rule for rule in rules], ["/", "/static/<path:filename>"])
        for rule in rules:
            self.assertLessEqual(rule.methods, {"GET", "HEAD", "OPTIONS"})

    def test_submissions_are_rejected(self):
        self.assertEqual(self.client.post("/").status_code, 405)
        self.assertEqual(self.client.post("/api/analyze").status_code, 404)
        self.assertEqual(self.client.post("/api/generate").status_code, 404)

    def test_security_headers(self):
        headers = self.client.get("/").headers
        policy = headers["Content-Security-Policy"].split("; ")
        for directive in ("default-src 'none'", "script-src 'self'",
                          "connect-src 'none'", "form-action 'none'"):
            self.assertIn(directive, policy)
        self.assertEqual(headers["Referrer-Policy"], "no-referrer")
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")

    def test_local_hosts_and_debug_configuration(self):
        with patch.dict("os.environ", FLASK_DEBUG="1"):
            self.assertFalse(create_app().debug)
        for host in ("localhost:5000", "127.0.0.1:5000"):
            self.assertEqual(self.client.get("/", headers={"Host": host}).status_code, 200)
        response = self.client.get("/", headers={"Host": "untrusted.invalid"})
        self.assertEqual(response.status_code, 400)

    def test_isolation_also_applies_to_errors_and_assets(self):
        for path in ("/", "/static/js/main.js", "/missing"):
            with self.subTest(path=path), self.client.get(path) as response:
                headers = response.headers
                for rule in ("worker-src 'none'", "object-src 'none'", "base-uri 'none'",
                             "frame-ancestors 'none'", "require-trusted-types-for 'script'"):
                    self.assertIn(rule, headers["Content-Security-Policy"])
                self.assertIn("clipboard-read=()", headers["Permissions-Policy"])
                self.assertEqual(headers["X-Frame-Options"], "DENY")
                for boundary in ("Opener", "Resource"):
                    self.assertEqual(headers[f"Cross-Origin-{boundary}-Policy"], "same-origin")
                if response.mimetype == "text/html":
                    self.assertIn("no-store", headers["Cache-Control"])
                self.assertNotIn("Set-Cookie", headers)

    def test_query_data_never_enters_template(self):
        marker = "fictional-marker-3072"
        response = self.client.get("/", query_string={"sample": marker})
        self.assertNotIn(marker, response.get_data(as_text=True))
