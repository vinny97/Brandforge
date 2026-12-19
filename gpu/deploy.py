"""Deploy BrandForge Modal GPU applications for the target environment."""

from __future__ import annotations

import os
import subprocess
import sys

from config import get_environment

WORKER_MODULES = [
    "gpu/workers/image_generation.py",
    "gpu/workers/video_generation.py",
]


def main() -> int:
    env = get_environment()
    print(f"Deploying BrandForge Modal workers for environment={env}...")
    for module in WORKER_MODULES:
        cmd = ["modal", "deploy", module]
        print(f"+ {' '.join(cmd)}")
        result = subprocess.run(cmd, env={**os.environ, "MODAL_ENVIRONMENT": env})
        if result.returncode != 0:
            print(f"Failed deploying {module} (exit {result.returncode})", file=sys.stderr)
            return result.returncode
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
