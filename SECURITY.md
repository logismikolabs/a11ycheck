# Security Policy

## Supported versions

Only the latest release receives security fixes.

| Version | Supported |
| --- | --- |
| 0.1.0 | Yes |
| < 0.1.0 | No |

## Reporting a vulnerability

Please **do not** open a public issue for security problems. Use
[GitHub private vulnerability reporting](https://github.com/logismikolabs/a11ycheck/security/advisories/new),
or email logismikolabs@gmail.com if you cannot use GitHub reporting.
You get an acknowledgement, and fixes are coordinated before any
public disclosure.

## Scope notes

`a11ycheck` drives a local Chromium browser through same-origin links
starting from a URL you pass, and writes baselines and reports to the
paths you choose. Reports are welcome for issues such as crafted pages
causing hangs or crashes, links that escape the intended origin during
the crawl, and unsafe handling of malicious baseline JSON.

Out of scope: vulnerabilities in Chromium or Playwright themselves, and
sites you point the crawler at.
