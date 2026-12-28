---
"dx-styles": patch
---

Two options that a mistake turned off without a word are errors now. A `processors.dxStyles` that is no object, such as `true`, and a `minifyClassNames` that is no boolean, such as `"true"`, stop the build. `checkCascade()` throws its `TypeError` also for a `layer` or an anchor that is no layer name, such as `anchors: { after: ["theme, base"] }`, as its documentation says.
