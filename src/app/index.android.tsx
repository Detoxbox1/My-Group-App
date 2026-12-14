import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

/** Android shell: run the React DOM/web build locally inside the APK. */
export default function AndroidDomApp() {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: '#07132B', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text style={{ color: 'white', fontSize: 18, fontWeight: '700', marginBottom: 8 }}>My Group could not start</Text>
        <Text style={{ color: '#B9C7E0', textAlign: 'center', marginBottom: 20 }}>Please close and reopen the app. If this keeps happening, reinstall the latest build.</Text>
        <Pressable onPress={() => setFailed(false)} style={{ backgroundColor: '#086BFA', borderRadius: 24, paddingHorizontal: 24, paddingVertical: 12 }}>
          <Text style={{ color: 'white', fontWeight: '700' }}>Try again</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: '#07132B' }}>
      <WebView
        source={{ uri: 'https://appassets.androidplatform.net/' }}
        originWhitelist={['*']}
        injectedJavaScriptBeforeContentLoaded="window.__MY_GROUP_ANDROID_WEBVIEW__ = true; true;"
        javaScriptEnabled
        domStorageEnabled
        sharedCookiesEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        mixedContentMode="compatibility"
        onError={() => setFailed(true)}
        onHttpError={(event) => {
          if (event.nativeEvent.statusCode >= 500) setFailed(true);
        }}
        style={{ flex: 1, backgroundColor: '#07132B' }}
      />
    </SafeAreaView>
  );
}
