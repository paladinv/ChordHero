class AlphaTabModuleAssetPlugin {
  apply(compiler) {
    const stage = compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE_SIZE - 1;
    compiler.hooks.compilation.tap("AlphaTabModuleAssetPlugin", (compilation) => {
      compilation.hooks.processAssets.tap({ name: "AlphaTabModuleAssetPlugin", stage }, (assets) => {
        for (const name of Object.keys(assets)) {
          if (!/alphaTab\.(?:core|worker|worklet)\..*\.mjs$/i.test(name)) continue;
          const asset = compilation.getAsset(name);
          // Keep module assets emitted by new URL() intact; Next's SWC minifier treats them as scripts.
          if (asset) compilation.updateAsset(name, asset.source, { ...asset.info, minimized: true });
        }
      });
    });
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.CHORD_HERO_NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  webpack(config) {
    config.plugins.push(new AlphaTabModuleAssetPlugin());
    return config;
  }
};

module.exports = nextConfig;
