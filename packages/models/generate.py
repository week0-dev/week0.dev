#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///

"""Export every models/*.FCStd to simplified models/generated/*.glb.

The orchestrator (this file) runs under `uv run` with no deps. The actual
export runs inside `freecadcmd` (FreeCAD's embedded Python), which owns
the `FreeCAD` / `Import` modules.
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import tempfile
import textwrap
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "generated"

SUBSCRIPT = textwrap.dedent("""
    import re, sys
    from pathlib import Path

    import FreeCAD
    import Import
    import Part

    # freecadcmd shape: [binary, scriptpath, '--pass', ...our args]
    try:
        start = sys.argv.index("--pass") + 1
    except ValueError:
        start = 1
    src = Path(sys.argv[start])
    out_dir = Path(sys.argv[start + 1])
    linear = float(sys.argv[start + 2])
    angular = float(sys.argv[start + 3])

    # These settings are set for completeness, but RWGltf_CafWriter in headless
    # mode does not read them — it only emits faces that already carry a
    # triangulation. We call shape.tessellate(linear) below to force one.
    params = FreeCAD.ParamGet("User parameter:BaseApp/Preferences/Mod/Part/Meshing")
    params.SetBool("RelativeLinearDeflection", False)
    params.SetFloat("MeshDeviation", linear)
    params.SetFloat("MeshAngularDeflection", angular)

    def sanitize(name):
        return re.sub(r"[^A-Za-z0-9._-]+", "-", name).strip("-") or "unnamed"

    doc = FreeCAD.openDocument(str(src))
    doc.recompute()

    def body_tip(body):
        return getattr(body, "Tip", None) or body

    # Collect one source shape per logical "part" the glb should expose. The
    # three.js side reads these back via scene.getObjectByName("<label>") and
    # applies per-part materials, so the label is load-bearing.
    sources = []  # list of (label, shape)
    doc_tip = getattr(doc, "Tip", None)
    if doc_tip is not None and doc_tip.TypeId == "PartDesign::Body":
        sources.append((doc_tip.Label, body_tip(doc_tip).Shape))
    else:
        bodies = [o for o in doc.Objects if o.TypeId == "PartDesign::Body"]
        if bodies:
            sources = [(b.Label, body_tip(b).Shape) for b in bodies]
        else:
            sources = [
                (o.Label, o.Shape)
                for o in doc.Objects
                if hasattr(o, "Shape")
                and getattr(o.Shape, "isNull", None) is not None
                and not o.Shape.isNull()
                and o.TypeId not in {"App::Origin", "App::Line", "App::Plane", "App::Point"}
            ]

    # RWGltf_CafWriter in headless mode only accepts Part::Features that carry
    # an already-computed triangulation. Build a scratch doc with one feature
    # per source, pre-tessellate, then export them all in one call so they
    # become siblings under a single scene in the glb.
    scratch = FreeCAD.newDocument("_gltf_scratch")
    exports = []
    for label, shape in sources:
        if shape is None or shape.isNull():
            print(f"[{src.name}] skipping {label}: empty shape", file=sys.stderr)
            continue
        copy = shape.copy()
        copy.tessellate(linear)
        feat = scratch.addObject("Part::Feature", sanitize(label))
        feat.Shape = copy
        feat.Label = label
        exports.append(feat)
    scratch.recompute()

    if not exports:
        print(f"[{src.name}] no exportable shape found", file=sys.stderr)
        sys.exit(2)

    dest = out_dir / f"{sanitize(src.stem)}.glb"
    Import.export(exports, str(dest))
    print(f"[{src.name}] wrote {dest.relative_to(out_dir.parent)} ({dest.stat().st_size} bytes; {len(exports)} part(s))")
""").strip()


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--linear-deflection",
        type=float,
        default=1.0,
        help="OCCT linear deflection in mm (higher = coarser). Default 1.0.",
    )
    ap.add_argument(
        "--angular-deflection",
        type=float,
        default=0.5,
        help="OCCT angular deflection in radians (higher = coarser). Default 0.5.",
    )
    ap.add_argument(
        "--freecadcmd",
        default=shutil.which("freecadcmd") or "freecadcmd",
        help="Path to the freecadcmd binary. Defaults to $PATH lookup.",
    )
    ap.add_argument(
        "--clean",
        action="store_true",
        help="Remove models/generated/ before exporting.",
    )
    args = ap.parse_args()

    if shutil.which(args.freecadcmd) is None and not Path(args.freecadcmd).exists():
        print(
            f"error: freecadcmd not found at {args.freecadcmd!r}. "
            "Install FreeCAD 1.0+ or pass --freecadcmd=<path>.",
            file=sys.stderr,
        )
        return 127

    if args.clean and OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(exist_ok=True)

    sources = sorted(ROOT.glob("*.FCStd"))
    if not sources:
        print("no .FCStd files in models/", file=sys.stderr)
        return 0

    with tempfile.NamedTemporaryFile(
        "w", suffix=".py", prefix="freecad-export-", delete=False
    ) as f:
        f.write(SUBSCRIPT)
        sub_path = f.name

    rc = 0
    try:
        for src in sources:
            print(f"-> {src.name}")
            r = subprocess.run(
                [
                    args.freecadcmd,
                    sub_path,
                    "--pass",
                    str(src),
                    str(OUT),
                    str(args.linear_deflection),
                    str(args.angular_deflection),
                ]
            )
            rc = rc or r.returncode
    finally:
        Path(sub_path).unlink(missing_ok=True)
    return rc


if __name__ == "__main__":
    sys.exit(main())
