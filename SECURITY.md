# Security Policy

## Reporting a Vulnerability

Because `skill-crate` installs `SKILL.md` instructions directly into developers' coding agents (**Claude Code**, **OpenAI Codex**, **Antigravity**, and **Cursor**), we treat stealth prompt-injection bypasses, malicious skill submissions, lockfile/path-traversal escapes, and XSS in HTML catalog exports as top-priority security issues.

Please report vulnerabilities privately via GitHub **Security Advisories** under the Security tab of this repository.

## Supply-Chain & Skill Safety Guarantees

- **Zero Runtime Dependencies**: Pure Node.js `>= 18.18.0` built-ins (`node:*`).
- **100% Offline**: Zero remote fetches during `list`, `search`, `add`, `lint`, `eval`, or `mcp`.
- **Mandatory Security Lint**: Every skill in `registry/` is checked for invisible Unicode/BiDi/Tag smuggling, hidden HTML-comment prompts, prompt-injection patterns, dangerous pipe-to-shell commands, hardcoded secrets, and workstation paths.
- **SHA-256 Lockfile Verification**: `skill-crate status` detects any local tampering of installed skills.
- **Strict Path Containment**: Installer refuses skill IDs or target paths resolving outside the selected workspace/home skill directory.
