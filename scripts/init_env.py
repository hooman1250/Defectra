"""Create a private development .env without replacing existing configuration."""

import os
import secrets
from pathlib import Path

root = Path(__file__).resolve().parents[1]
template = (root / ".env.example").read_text()
for name in ("SECRET_KEY", "POSTGRES_PASSWORD"):
    template = template.replace(f"{name}=\n", f"{name}={secrets.token_urlsafe(48)}\n")
try:
    fd = os.open(root / ".env", os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
except FileExistsError:
    raise SystemExit("Keeping existing .env")
with os.fdopen(fd, "w") as file:
    file.write(template)
