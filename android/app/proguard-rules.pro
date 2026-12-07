# Keep @JavascriptInterface annotations and bridge methods intact under R8/ProGuard
-keepattributes *Annotation*
-keepclassmembers class com.ojussinghal.learnmusic.AndroidJsBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.ojussinghal.learnmusic.AndroidJsBridge { *; }

