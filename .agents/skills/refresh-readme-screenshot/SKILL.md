---
name: refresh-readme-screenshot
description: Refresh the README hero screenshot after the dbt Code Intelligence UI or Jaffle Shop demo changes.
---

1. Build and serve the current checkout using [Browser playground](../../../DEVELOPMENT.md#browser-playground). The deployed demo may show an older UI.
2. Open the local demo in a fresh Chromium tab at roughly 1120×656 CSS pixels (1.5× capture scale). Start with `fct_orders.sql`, expand **Lineage** and **Columns**, and collapse other sections to make room. Hover `ref('stg_orders')` and wait for its docs to appear. If the demo changed, choose an equivalent model that shows both live documentation and lineage.
3. Capture the workbench without browser chrome. Keep the existing dark-editor look and add a slim violet-to-rust frame without covering any UI. Replace `media/playground.png` with an optimized PNG. Update `README.md` alt text only if the scene changed; keep the image linked to the public playground.
4. Preview the README at normal reading width. Check that the hover and lineage are legible and that clicking the image opens the playground. Remove temporary captures and stop the local server.
