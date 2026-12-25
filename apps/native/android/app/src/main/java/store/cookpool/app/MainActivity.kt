package store.cookpool.app

import android.app.Application
import android.content.Intent
import android.graphics.Color as AColor
import android.net.ConnectivityManager
import android.net.Network
import android.os.Build
import android.os.Bundle
import androidx.activity.*
import androidx.activity.compose.setContent
import androidx.compose.animation.*
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import kotlinx.coroutines.launch
import store.cookpool.app.core.*
import store.cookpool.app.design.*
import store.cookpool.app.screens.Bars
import store.cookpool.app.screens.Main
import store.cookpool.app.screens.SignIn

class App : Application() {
    lateinit var store: Store
    override fun onCreate() { super.onCreate(); Prefs.open(this); Catalogue.open(this); Photos.open(this); Bench.open(); CookTimers.open(this); store = Store(this) }
}

class MainActivity : ComponentActivity() {
    private val store get() = (application as App).store

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        store.launch()
        if (savedInstanceState == null && intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0) opened(intent)
        setContent { CookPoolTheme(Prefs.appearance) { CompositionLocalProvider(LocalStore provides store) {
            val dark = P.dark; val view = LocalView.current
            LaunchedEffect(view) { Haptics.attach(view) }
            val white = dark || Bars.over > 0
            LaunchedEffect(dark, white) {
                fun bar(dark: Boolean) = AColor.TRANSPARENT.let { if (dark) SystemBarStyle.dark(it) else SystemBarStyle.light(it, it) }
                enableEdgeToEdge(bar(white), bar(dark))
                if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
            }
            Box(Modifier.fillMaxSize().background(P.page)) {
                AnimatedContent(store.phase, label = "phase", transitionSpec = { fadeIn(Motion.page()) togetherWith fadeOut(Motion.fade()) }) { when (it) {
                    Store.Phase.Launching -> Splash()
                    Store.Phase.SignedOut -> Box(Modifier.fillMaxSize()) { SignIn(); Snackbars(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().imePadding().padding(bottom = 90.dp)) }
                    Store.Phase.Ready -> Main()
                } }
            }
        } } }
    }
    /** The network is back: what was shown from the phone is read again. */
    private val online = object : ConnectivityManager.NetworkCallback() { override fun onAvailable(network: Network) { store.scope.launch { if (store.offline || store.failed != null) store.wake() } } }
    override fun onStart() { super.onStart(); runCatching { getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(online) } }
    override fun onResume() { super.onResume(); store.wake() }
    /** The app may not come back: requests that wait for a snackbar go now. */
    override fun onStop() { super.onStop(); runCatching { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(online) }; store.rest() }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); opened(intent) }

    private fun opened(i: Intent?) {
        // A notification carries the page it is about.
        i?.getStringExtra("url")?.let { store.link = it; return }
        val u = i?.data ?: return
        if (u.scheme != "https" || u.host != "cookpool.store") return
        // What follows the # is a session: it is handed over and never logged, and the intent forgets it.
        if (u.path == "/auth/app") { i.data = null; store.returned.tryEmit(SignInReturn.of(u.query, u.encodedFragment)) } else store.link = listOfNotNull(u.path, u.encodedQuery).joinToString("?")
    }
}
