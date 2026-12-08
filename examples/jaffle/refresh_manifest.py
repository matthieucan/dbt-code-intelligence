"""Regenerate the compact manifest used by the static Jaffle Shop demo."""

import argparse
import json
import subprocess
from pathlib import Path


def pick(entry, *fields):
    return {field: entry[field] for field in fields if field in entry}


def columns(entry):
    return {
        name: pick(column, "name", "description")
        for name, column in entry.get("columns", {}).items()
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check", action="store_true", help="Fail if the bundle is stale."
    )
    args = parser.parse_args()

    project = Path(__file__).resolve().parent
    subprocess.run(
        ["dbt", "parse", "--profiles-dir", ".", "--no-partial-parse"],
        cwd=project,
        check=True,
    )
    manifest_path = project / "target/runtime/manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    metadata = pick(manifest["metadata"], "project_name")
    project_name = metadata["project_name"]
    common = (
        "resource_type", "name", "package_name", "original_file_path",
        "description",
    )

    nodes = {}
    for key, entry in manifest["nodes"].items():
        if entry["resource_type"] == "model":
            nodes[key] = {
                **pick(entry, *common, "patch_path"),
                "columns": columns(entry),
                "config": pick(entry["config"], "materialized", "tags"),
                "depends_on": pick(entry["depends_on"], "nodes"),
            }
        elif entry["resource_type"] == "test":
            nodes[key] = {
                **pick(
                    entry, "resource_type", "name", "attached_node", "column_name"
                ),
                "test_metadata": pick(
                    entry.get("test_metadata") or {}, "name"
                ),
                "depends_on": pick(entry["depends_on"], "nodes"),
            }

    sources = {
        key: {**pick(entry, *common, "source_name"), "columns": columns(entry)}
        for key, entry in manifest["sources"].items()
    }
    macros = {
        key: pick(entry, *common, "arguments")
        for key, entry in manifest["macros"].items()
        if entry["package_name"] == project_name
    }
    bundle = {
        "metadata": metadata, "nodes": nodes, "sources": sources, "macros": macros
    }
    content = json.dumps(bundle, indent=2, sort_keys=True) + "\n"
    bundled = project / "target/manifest.json"
    if args.check:
        if bundled.read_text(encoding="utf-8") != content:
            raise SystemExit("Bundled manifest is stale; run refresh_manifest.py.")
    else:
        bundled.write_text(content, encoding="utf-8")


if __name__ == "__main__":
    main()
