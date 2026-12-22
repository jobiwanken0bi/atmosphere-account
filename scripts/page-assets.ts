/** The styles and scripts a page of the site asks for, read from its HTML. */
function extractPaths(text: string, pattern: RegExp): string[] {
  const values = new Set<string>();
  for (const match of text.matchAll(pattern)) values.add(match[1]);
  return [...values];
}

export function isGeneratedAssetPath(path: string): boolean {
  return path.startsWith("/assets/") ||
    path.startsWith("/_appview/assets/");
}

export function extractHtmlAssetPaths(html: string): {
  stylesheets: string[];
  staticScripts: string[];
  generatedAssets: string[];
} {
  return {
    stylesheets: extractPaths(html, /<link[^>]+href="([^"]+\.css[^"]*)"/g),
    staticScripts: extractPaths(
      html,
      /<script[^>]+src="([^"]+\.js[^"]*)"/g,
    ).filter((path) => !isGeneratedAssetPath(path)),
    generatedAssets: extractPaths(
      html,
      /["'](\/(?:_appview\/)?assets\/[^"']+\.js)["']/g,
    ),
  };
}

export function extractJsImports(js: string, assetUrl: URL): string[] {
  const paths = extractPaths(js, /(?:from|import)\s*["']([^"']+\.js)["']/g);
  const dynamicPaths = extractPaths(js, /import\(["']([^"']+\.js)["']\)/g);
  return [...new Set([...paths, ...dynamicPaths])]
    .map((path) => new URL(path, assetUrl).pathname)
    .filter(isGeneratedAssetPath);
}
