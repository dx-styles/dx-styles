import type { WywInJsProcessorOptions } from "@wyw-in-js/shared";
import wyw from "@wyw-in-js/vite";
import { type CascadeOptions, type DxStylesProcessorOptions, dxStylesProcessors } from "dx-styles";

wyw({
  processors: dxStylesProcessors({
    minifyClassNames: true,
  }),
});

wyw({
  processors: dxStylesProcessors({}),
});

wyw({
  processors: dxStylesProcessors({
    // @ts-expect-error dx-styles processor options require a boolean value.
    minifyClassNames: "yes",
  }),
});

wyw({
  processors: dxStylesProcessors({
    output: "atomic",
  }),
});

wyw({
  processors: dxStylesProcessors({
    minifyClassNames: true,
    output: "semantic",
  }),
});

wyw({
  processors: dxStylesProcessors({
    // @ts-expect-error dx-styles output accepts only "semantic" or "atomic".
    output: "atoms",
  }),
});

wyw({
  processors: dxStylesProcessors({
    layer: "dx.components",
    output: "semantic",
  }),
});

wyw({
  processors: dxStylesProcessors({
    // @ts-expect-error dx-styles layer is the name of a cascade layer.
    layer: true,
  }),
});

// The cascade option and each of its keys.
wyw({
  processors: dxStylesProcessors({
    cascade: {
      after: ["northwind"],
      layer: "acme",
      preprocessor: "none",
      sublayers: ["tokens", "themes", "contrast", "components"],
    },
  }),
});

wyw({
  processors: dxStylesProcessors({ cascade: { layer: "vendor.acme" } }),
});

wyw({
  processors: dxStylesProcessors({ cascade: { layer: "acme", preprocessor: "stylis" } }),
});

wyw({
  processors: dxStylesProcessors({
    cascade: {
      layer: "acme",
      // @ts-expect-error cascade.preprocessor accepts only "stylis" or "none".
      preprocessor: "postcss",
    },
  }),
});

wyw({
  processors: dxStylesProcessors({
    // @ts-expect-error cascade needs its layer.
    cascade: { sublayers: ["tokens", "themes", "components"] },
  }),
});

wyw({
  processors: dxStylesProcessors({
    cascade: {
      layer: "acme",
      // @ts-expect-error cascade.after is a list of layer names.
      after: "northwind",
    },
  }),
});

// A misspelled key fails through the parameter.
wyw({
  processors: dxStylesProcessors({
    // @ts-expect-error minifyClassname is not a dx-styles processor option.
    minifyClassname: true,
  }),
});

wyw({
  processors: dxStylesProcessors({
    cascade: {
      layer: "acme",
      // @ts-expect-error sublayer is not a cascade option.
      sublayer: ["tokens", "themes", "components"],
    },
  }),
});

// A 1.x config written as a plain literal compiles.
wyw({
  processors: {
    dxStyles: {
      minifyClassNames: true,
    },
  },
});

// The spread next to another processor's options.
wyw({
  processors: {
    ...dxStylesProcessors({ cascade: { layer: "acme" } }),
    otherProcessor: { enabled: true },
  },
});

const cascade: CascadeOptions = { layer: "acme", sublayers: ["tokens", "themes", "components"] };
const options: DxStylesProcessorOptions = { cascade };
const processors: WywInJsProcessorOptions = dxStylesProcessors(options);

wyw({ processors });
