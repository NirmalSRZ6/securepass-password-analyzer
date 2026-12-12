"""Check launcher behavior without installing packages or opening real tabs."""
import os
from pathlib import Path
import socket
import subprocess
import unittest
from unittest.mock import patch

import bootstrap
import run


class StartupTests(unittest.TestCase):
    def test_current_install_is_offline(self):
        with patch("bootstrap.subprocess.run") as install:
            bootstrap.prepare_environment()
            install.assert_not_called()

    def test_missing_package_requires_install(self):
        with patch("bootstrap.metadata.version", side_effect=bootstrap.metadata.PackageNotFoundError):
            self.assertFalse(bootstrap.matches_requirements())

    def test_setup_failure_is_reported(self):
        with patch("bootstrap.prepare_environment", side_effect=subprocess.CalledProcessError(1, "pip")), \
                patch("builtins.print") as message:
            self.assertEqual(bootstrap.main(), 1)
            self.assertIn("setup failed", message.call_args.args[0])

    def test_browser_only_opens_after_dashboard_response(self):
        with patch("run.http.client.HTTPConnection") as connection, \
                patch("run.os.startfile", create=True) as start, \
                patch("run.webbrowser.open_new_tab") as other, patch("builtins.print"):
            response = connection.return_value.getresponse.return_value
            for status, body in [(503, b"Unavailable"), (200, b"Other site")]:
                response.status = status
                response.read.return_value = body
                run.open_when_ready()
            start.assert_not_called()
            other.assert_not_called()
            response.read.return_value = b'<section id="analyzer">'
            run.open_when_ready()
            (start if os.name == "nt" else other).assert_called_once_with(run.URL)

    @unittest.skipUnless(os.name == "nt", "Windows batch launcher")
    def test_occupied_port_stops_and_pauses(self):
        root = Path(__file__).resolve().parents[1]
        with socket.socket() as reserved:
            try:
                reserved.bind((run.HOST, run.PORT))
                reserved.listen()
            except OSError:
                self.skipTest("Stop the live server first to test the reserved port.")
            command = subprocess.run(
                ["cmd.exe", "/d", "/c", "Start-SecurePass.bat"],
                cwd=root, input=b"\n", capture_output=True, timeout=25,
            )
        self.assertEqual(command.returncode, 1)
        self.assertIn(b"port 5000", command.stdout)
        self.assertIn(b"did not start", command.stdout)
        self.assertNotIn(b"Dashboard ready", command.stdout)
