import { withWyw } from "@wyw-in-js/nextjs";

const wyw = {
  displayName: true,
  prefixer: false,
  processors: {
    dxStyles: {
      minifyClassNames: false,
    },
  },
};

export default withWyw(
  { reactStrictMode: true },
  // Turbopack reads the first, webpack the second.
  { turbopackLoaderOptions: wyw, loaderOptions: wyw },
);
