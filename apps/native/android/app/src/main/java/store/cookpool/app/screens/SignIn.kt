package store.cookpool.app.screens

import android.net.Uri
import android.util.Base64
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import java.security.MessageDigest
import java.security.SecureRandom
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import store.cookpool.app.BuildConfig
import store.cookpool.app.core.*
import store.cookpool.app.design.*

/**
 * Signing in is SplitEco's: its page in a browser tab, and back through a link of ours.
 *
 * The link is https://cookpool.store/auth/app, whose origin the identity worker
 * already accepts. Until the site publishes assetlinks.json for this app, Android
 * leaves that link in the browser. Today the server puts the session after the #;
 * the PKCE challenge goes along already, and once the server answers with a
 * one-use code instead (proposed), Store.finishSignIn exchanges it.
 */
@Composable fun SignIn() {
    val s = LocalStore.current; val context = LocalContext.current; val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }; var problem by remember { mutableStateOf<ApiError?>(null) }
    fun fail(e: Exception) { if (e is CancellationException) throw e; Haptics.error(); problem = e as? ApiError ?: ApiError("unknown", "Something went wrong. Try again.", 0) }
    fun run(block: suspend () -> Unit) { if (busy) return; busy = true; problem = null; scope.launch { try { block(); Haptics.save() } catch (e: Exception) { fail(e) } finally { busy = false } } }
    fun start() {
        problem = null
        fun b64(b: ByteArray) = Base64.encodeToString(b, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
        val verifier = b64(ByteArray(48).also { SecureRandom().nextBytes(it) }); Prefs.verifier = verifier
        val u = Uri.parse(BuildConfig.API_BASE + "/v1/auth/oauth/spliteco/start").buildUpon().appendQueryParameter("return_to", "https://cookpool.store/auth/app").appendQueryParameter("native", "1")
            .appendQueryParameter("challenge", b64(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray()))).build()
        runCatching { CustomTabsIntent.Builder().setShareState(CustomTabsIntent.SHARE_STATE_OFF).build().launchUrl(context, u) }.onFailure { fail(ApiError("browser", "No browser found to sign in with.", 0)) }
    }
    LaunchedEffect(Unit) { s.returned.collect { back -> s.returned.resetReplayCache(); run { s.finishSignIn(back) } } }

    Column(Modifier.fillMaxSize().background(P.page).systemBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Spacer(Modifier.height(120.dp))
        Logo(96.dp)
        Text("Cook together.\nPay for what you use.", Modifier.padding(top = 32.dp).semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineLarge, textAlign = TextAlign.Center)
        Text("CookPool uses your SplitEco account, so what you share is split there.", Modifier.padding(top = 12.dp, bottom = 48.dp).widthIn(max = 320.dp), P.muted, style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center)
        problem?.let { Text(it.message, Modifier.padding(bottom = 12.dp).semantics { liveRegion = LiveRegionMode.Polite }, P.owe, style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center) }
        MainButton("Continue with SplitEco", Modifier.widthIn(max = 420.dp).shake(problem), busy = busy) { start() }
        // Only in builds that talk to a server on this machine; the release address is https, so this is compiled out.
        if (BuildConfig.API_BASE.startsWith("http://")) {
            Small("Local test people", Modifier.padding(top = 28.dp, bottom = 4.dp))
            @OptIn(ExperimentalLayoutApi::class) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)) { for (p in listOf("nila", "dev", "meera", "asha", "ben")) Chip(p.replaceFirstChar(Char::uppercase)) { run { s.testSignIn(p) } } }
        }
        Spacer(Modifier.height(24.dp))
    }
}
