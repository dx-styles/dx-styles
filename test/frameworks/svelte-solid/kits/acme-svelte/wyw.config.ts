import { dxStylesProcessors } from "dx-styles";

// The WyW CLI gets this file as its --config: it looks for no `.ts` config by itself. The layer of
// this library comes after the one of @acme/styles.
export default {
  displayName: true,
  processors: dxStylesProcessors({
    cascade: { layer: "acme-svelte", after: ["acme"] },
  }),
};
