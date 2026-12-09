---
name: prepare-release-pr
description: Prepare a pull request that bumps the dbt Code Intelligence release version. Use for requests to prepare a release PR, not to tag or publish a release.
---

Read [Releasing in DEVELOPMENT.md](../../../DEVELOPMENT.md#releasing) before making changes. It is the source of truth for the version bump, release branch, and PR target.

Read the current version from `package.json` on the documented PR target branch. Report that version to the user first, then ask which version to release. Wait for the user's answer before creating a release branch or bumping the version; do not infer the target version.

Follow the documented steps through opening the PR. Review the manifest and lockfile diffs, and keep unrelated changes out of the release commit. Never commit or push directly to the target branch. Report the version and PR URL, then stop.

Do not merge the PR, create or push a tag, or publish a release. Tagging is a separate, explicitly requested action after the PR merges.
