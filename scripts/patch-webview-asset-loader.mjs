import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const projectRoot = path.resolve(import.meta.dirname, '..');
const webViewPackagePath = path.join(projectRoot, 'node_modules/react-native-webview/package.json');
const clientPath = path.join(
  projectRoot,
  'node_modules/react-native-webview/android/src/main/java/com/reactnativecommunity/webview/RNCWebViewClient.java',
);

const webViewPackage = JSON.parse(await readFile(webViewPackagePath, 'utf8'));
if (webViewPackage.version !== '14.0.1') {
  throw new Error(`Expected react-native-webview 14.0.1, found ${webViewPackage.version}`);
}

let source = await readFile(clientPath, 'utf8');
if (source.includes('MY_GROUP_LOCAL_WEB_ASSET_LOADER')) {
  console.log('Android WebView asset loader patch already applied.');
  process.exit(0);
}

if (source.includes('import androidx.webkit.WebViewAssetLoader;')) {
  throw new Error('Found an unexpected WebViewAssetLoader import without the patch marker; refusing to patch.');
}

source = source.replace(
  'import android.graphics.Bitmap;\n',
  'import android.content.Context;\nimport android.graphics.Bitmap;\nimport android.net.Uri;\n',
);
source = source.replace(
  'import androidx.core.util.Pair;\n',
  'import androidx.core.util.Pair;\nimport androidx.webkit.WebViewAssetLoader;\n',
);
source = source.replace(
  'import java.util.concurrent.atomic.AtomicReference;\n',
  'import java.io.IOException;\nimport java.io.InputStream;\nimport java.util.Collections;\nimport java.util.concurrent.atomic.AtomicReference;\n',
);

const anchor = '    private static String TAG = "RNCWebViewClient";\n';
const implementation = `    private static String TAG = "RNCWebViewClient";\n\n    // MY_GROUP_LOCAL_WEB_ASSET_LOADER: serve the bundled SPA from a same-origin HTTPS URL.\n    private static final String LOCAL_ASSET_HOST = "appassets.androidplatform.net";\n    private static volatile WebViewAssetLoader localAssetLoader;\n\n    private static WebViewAssetLoader getLocalAssetLoader(Context context) {\n        if (localAssetLoader == null) {\n            synchronized (RNCWebViewClient.class) {\n                if (localAssetLoader == null) {\n                    final Context appContext = context.getApplicationContext();\n                    localAssetLoader = new WebViewAssetLoader.Builder()\n                            .setDomain(LOCAL_ASSET_HOST)\n                            .addPathHandler("/", new WebViewAssetLoader.PathHandler() {\n                                @Override\n                                public WebResourceResponse handle(String path) {\n                                    String assetPath = path == null ? "" : path;\n                                    if (assetPath.isEmpty() || assetPath.endsWith("/") || !assetPath.contains(".")) {\n                                        assetPath = "index.html";\n                                    }\n                                    if (assetPath.startsWith("/") || assetPath.contains("..")) {\n                                        return notFound();\n                                    }\n                                    try {\n                                        InputStream stream = appContext.getAssets().open("webapp/" + assetPath);\n                                        String mime = localMimeType(assetPath);\n                                        String charset = mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json") || mime.contains("svg") ? "UTF-8" : null;\n                                        return new WebResourceResponse(mime, charset, stream);\n                                    } catch (IOException missingAsset) {\n                                        return notFound();\n                                    }\n                                }\n                            })\n                            .build();\n                }\n            }\n        }\n        return localAssetLoader;\n    }\n\n    private static String localMimeType(String path) {\n        String lower = path.toLowerCase(java.util.Locale.ROOT);\n        if (lower.endsWith(".html")) return "text/html";\n        if (lower.endsWith(".js")) return "text/javascript";\n        if (lower.endsWith(".css")) return "text/css";\n        if (lower.endsWith(".json")) return "application/json";\n        if (lower.endsWith(".svg")) return "image/svg+xml";\n        if (lower.endsWith(".png")) return "image/png";\n        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";\n        if (lower.endsWith(".webp")) return "image/webp";\n        if (lower.endsWith(".ico")) return "image/x-icon";\n        if (lower.endsWith(".ttf")) return "font/ttf";\n        if (lower.endsWith(".woff")) return "font/woff";\n        if (lower.endsWith(".woff2")) return "font/woff2";\n        if (lower.endsWith(".wasm")) return "application/wasm";\n        return "application/octet-stream";\n    }\n\n    private static WebResourceResponse notFound() {\n        return new WebResourceResponse(\n                "text/plain", "UTF-8", 404, "Not Found", Collections.<String, String>emptyMap(),\n                new java.io.ByteArrayInputStream(new byte[0]));\n    }\n\n    private WebResourceResponse interceptLocalAsset(WebView view, Uri uri) {\n        if (uri == null || !LOCAL_ASSET_HOST.equalsIgnoreCase(uri.getHost())) return null;\n        return getLocalAssetLoader(view.getContext()).shouldInterceptRequest(uri);\n    }\n\n    @Override\n    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {\n        WebResourceResponse local = interceptLocalAsset(view, request.getUrl());\n        return local != null ? local : super.shouldInterceptRequest(view, request);\n    }\n\n    @Override\n    public WebResourceResponse shouldInterceptRequest(WebView view, String url) {\n        WebResourceResponse local = interceptLocalAsset(view, Uri.parse(url));\n        return local != null ? local : super.shouldInterceptRequest(view, url);\n    }\n`;

if (!source.includes(anchor)) {
  throw new Error('Unexpected react-native-webview source layout; refusing to patch.');
}
source = source.replace(anchor, implementation);
await writeFile(clientPath, source);
console.log('Patched Android WebView to serve local SPA routes from a same-origin HTTPS asset URL.');
