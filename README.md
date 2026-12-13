# <img src="securepass/static/mark.svg" width="34" alt=""> SecurePass – Password Security Analyzer

[![Live Demo](docs/live-demo.svg)](https://securepass-password-analyzer-0xqe.onrender.com/)

<https://securepass-password-analyzer-0xqe.onrender.com/>

## Project overview

SecurePass is a web app for exploring what makes a password predictable. It scores a sample as you type, explains the patterns it finds and can generate a random password. Flask serves the dashboard. The password checks run in your browser.

## Why I built it

A password can contain uppercase letters, digits and symbols and still follow a familiar pattern. I built SecurePass to show where a checklist falls short and to explore how to give useful feedback without sending the input to a server.

## Dashboard preview

![SecurePass analyzer showing a masked 12-character sample, a score of 67 and two recommendations](screenshots/strong-password.png)

[Empty dashboard](screenshots/main-dashboard.png) · [Weak sample](screenshots/weak-password.png) · [Common password warning](screenshots/common-password-warning.png) · [Mobile view](screenshots/mobile-analyzer.png)

## Key features

- See a score from 0 to 100, an entropy estimate and a breakdown of the characters in a sample.
- Spot repeated blocks, keyboard sequences, years and words from a small local list.
- Generate 8–128 characters, choose which character groups to include and optionally skip similar-looking characters.
- Inspect a generated password without replacing the original sample. Reveal, copy or clear it when needed.

![Generator with four character groups selected and a masked 20-character result](screenshots/password-generator.png)

[Generated password analysis](screenshots/generated-password-analysis.png) · [Mobile generator](screenshots/mobile-generator.png)

## Technology stack

Python 3.12, Flask and Jinja serve the page. The interface uses HTML, CSS, JavaScript modules, SVG and the browser's Web Crypto API. Tests use Python's `unittest`, Node.js and Playwright.

## How it works

**Analyzer.** The entropy estimate uses `length × log₂(estimated character pool size)`. That model assumes independent, random choices. The score separately accounts for length, repetition, familiar words and sequences.

One example from the tests shows why the distinction matters. Both samples are 12 characters long and use all four character groups.

| Fictional sample | Estimated entropy | Score | What the analyzer found |
| --- | ---: | ---: | --- |
| `Password123!` | 78.8 bits | 12/100 | Common password and a sequence |
| `L9!g75Dpx8-r` | 78.8 bits | 67/100 | No match in the local checks |

**Generator.** The browser draws random bytes with `crypto.getRandomValues()`. Some byte values are discarded so every character has an equal chance of being selected. If a candidate misses a required group, the generator retries the whole password.

## System architecture

```text
Flask on Render (HTTPS) or 127.0.0.1:5000 (local)
    │
    └── HTML, CSS, JavaScript and SVG
                  │
                  ▼
             Browser tab
              ├── Analyzer ── local word list and pattern checks
              └── Generator ── Web Crypto
                      ├── Analyze ── same local analyzer
                      └── Copy ───── device clipboard
```

## Security and privacy

The page has no password submission endpoint, database or analytics. The app keeps the current values in the open tab and clears both fields on page exit. Its Content Security Policy blocks script-initiated network connections and form submissions.

Use fictional samples for demonstrations. Choosing **Copy** puts the result on the device clipboard. Clearing the field cannot remove copies kept by clipboard history or sync services.

## Live demo and hosting

Try the [live demo](https://securepass-password-analyzer-0xqe.onrender.com/) with the fictional samples above. No installation is needed. Render's [free service](https://render.com/docs/free) sleeps after 15 minutes without traffic. The first visit after that can take about a minute. Monthly usage limits can also pause the demo.

Render serves HTTPS and forwards requests to Waitress. The [production entry point](production.py) listens on the assigned port and accepts only the service hostname. Deployments from `main` are manual. The [Render configuration](render.yaml) lists the build and start commands.

## Installation and usage

Download the repository and extract it, or clone it with Git. Install Python 3.12 or newer.

**Windows.** Double-click `Start-SecurePass.bat`. It prepares a local virtual environment, installs missing or mismatched dependencies and opens the dashboard in your default browser. The first installation needs internet access.

**Manual setup.** From the project folder in PowerShell, run the following commands.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe run.py
```

Open [127.0.0.1:5000](http://127.0.0.1:5000/). Try the two sample inputs above, then switch to **Generator** and select **Generate password**. Press **Ctrl+C** in the terminal to stop the server.

## Project structure

```text
securepass-password-analyzer/
├── Start-SecurePass.bat     Windows launcher
├── bootstrap.py             Environment and dependency checks
├── run.py                   Local server and browser startup
├── requirements.txt         Pinned Python dependencies
├── securepass/
│   ├── __init__.py          Flask routes and security headers
│   ├── templates/           Dashboard and inline icons
│   └── static/              JavaScript, CSS and SVG artwork
├── tests/                   Python, JavaScript and browser tests
└── screenshots/             Browser captures with masked examples
```

## Testing results

All 36 automated tests passed locally on Windows with Python 3.12.10 and Node.js 24.19.0.

| Suite | Passed | Coverage |
| --- | ---: | --- |
| Python | 18/18 | Flask routes, headers, privacy controls, startup and deployment host checks |
| JavaScript | 18/18 | Scoring, Unicode, long inputs and 3,630 generator configurations |

Chromium checks passed locally and on the live site at eight viewport widths from 320 to 1920 pixels. Each page loaded eight resources from its own origin. Typing, generating and analyzing made no further requests. The automated suite simulates clipboard writes. A separate live check confirmed a browser clipboard write with permission enabled.

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
node --test tests/analysis.test.mjs tests/generator.test.mjs
```

To repeat the browser checks, keep the app running and use a second PowerShell window. Playwright is optional and runs in a separate environment.

```powershell
py -3.12 -m venv .venv-qa
.\.venv-qa\Scripts\python.exe -m pip install playwright
.\.venv-qa\Scripts\python.exe -m playwright install chromium
.\.venv-qa\Scripts\python.exe tests/browser_check.py
```

Add `--screenshots` to the last command to refresh the previews. To test the hosted version instead, append `--url https://securepass-password-analyzer-0xqe.onrender.com/` to the browser test command.

## Cybersecurity concepts demonstrated

- **Data minimization** by keeping password processing out of the Flask routes.
- **Rejection sampling** to avoid bias when mapping random bytes to characters.
- **Defense in depth** through local asset loading, restrictive response headers and safe text rendering.

## Known limitations

A high score cannot prove a password is unique or safe. The mostly English word list can miss predictable choices, and the app cannot detect reuse or past breaches. The Flask development server is intended for local use.

## Future improvements

Possible next steps include testing in Firefox and WebKit and adding more language-specific examples to the local word checks.

## License

SecurePass is available under the [MIT License](LICENSE). The Python packages listed in [requirements.txt](requirements.txt) are installed separately and retain their own licenses.
