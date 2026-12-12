"""Windows setup. Use only the standard library until Flask is installed."""

from importlib import metadata
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent


def matches_requirements():
    """The project uses exact name==version pins for every runtime dependency."""
    for line in (ROOT / "requirements.txt").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        name, version = line.split("==")
        try:
            if metadata.version(name) != version:
                return False
        except metadata.PackageNotFoundError:
            return False
    return True


def prepare_environment():
    if Path(sys.prefix).resolve() != (ROOT / ".venv").resolve():
        raise RuntimeError("Start SecurePass using the project's .venv environment.")
    if matches_requirements():
        return
    print("Installing missing or mismatched dependencies from PyPI...")
    python = [sys.executable, "-I", "-m"]
    install = python + ["pip", "--isolated", "--disable-pip-version-check", "install",
                        "--only-binary=:all:", "--index-url", "https://pypi.org/simple"]
    try:
        metadata.version("pip")
    except metadata.PackageNotFoundError:
        subprocess.run(python + ["ensurepip", "--upgrade"], check=True)
    subprocess.run(install + ["pip>=26.2"], check=True)
    subprocess.run(install + ["-r", str(ROOT / "requirements.txt")], check=True)
    subprocess.run(python + ["pip", "check"], check=True)


def main():
    try:
        prepare_environment()
        from run import serve
    except subprocess.CalledProcessError:
        print("Python setup failed. Check internet access and the installation messages above.")
    except (ImportError, OSError, ValueError, RuntimeError) as error:
        print(f"Cannot load SecurePass. Check the project files and .venv. Details: {error}")
    else:
        return serve(open_browser=True)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
