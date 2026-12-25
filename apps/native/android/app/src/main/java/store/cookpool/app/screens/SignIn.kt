package store.cookpool.app.screens

import android.content.Context
import android.net.Uri
import android.util.Base64
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.animation.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import androidx.lifecycle.compose.LifecycleResumeEffect
import java.security.MessageDigest
import java.security.SecureRandom
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import store.cookpool.app.BuildConfig
import store.cookpool.app.core.*
import store.cookpool.app.design.*

/**
 * Signing in is SplitEco's: its page in a browser tab, and back through a link of ours.
 *
 * [ADDRESS] is where the browser is asked to come back to. It is assumed: the live server has no
 * such page and no exchange for a one-use code yet, so a sign-in finished in the browser stays
 * there, and the page says so. What it takes: the identity worker accepts this address and answers
 * with ?code=…, cookpool.store publishes assetlinks.json for this app, and Store.finishSignIn
 * swaps the code, with the PKCE verifier kept here, for the session. Then set [RETURNS] to true.
 */
private object Way {
    const val ADDRESS = "https://cookpool.store/auth/app"
    const val RETURNS = false
    fun open(c: Context) {
        fun b64(b: ByteArray) = Base64.encodeToString(b, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
        val verifier = b64(ByteArray(48).also { SecureRandom().nextBytes(it) }); Prefs.verifier = verifier
        val u = Uri.parse(BuildConfig.API_BASE + "/v1/auth/oauth/spliteco/start").buildUpon().appendQueryParameter("return_to", ADDRESS).appendQueryParameter("native", "1").appendQueryParameter("challenge", b64(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray()))).build()
        CustomTabsIntent.Builder().setShareState(CustomTabsIntent.SHARE_STATE_OFF).build().launchUrl(c, u)
    }
}

@Composable fun SignIn() { val s = LocalStore.current; LaunchedEffect(Unit) { forgetSocial() }
    AnimatedContent(s.nameless, Modifier.fillMaxSize().background(P.page), { fadeIn(Motion.page()) togetherWith fadeOut(Motion.fade()) }, contentKey = { it == null }, label = "signin") { guess -> if (guess == null) Welcome() else FirstName(guess) } }

@Composable private fun Welcome() {
    val s = LocalStore.current; val context = LocalContext.current; val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }; var problem by remember { mutableStateOf<ApiError?>(null) }; var help by remember { mutableStateOf(false) }; var terms by remember { mutableStateOf(false) }
    // The browser is open; whoever comes back without an answer is told so.
    var away by rememberSaveable { mutableStateOf(false) }
    fun fail(e: Exception) { if (e is CancellationException) throw e; Haptics.error(); problem = e as? ApiError ?: ApiError("unknown", "Something went wrong. Try again.", 0) }
    fun run(block: suspend () -> Unit) { if (busy) return; busy = true; away = false; problem = null; scope.launch { try { block(); Haptics.save() } catch (e: Exception) { fail(e) } finally { busy = false } } }
    fun start() { problem = null; runCatching { Way.open(context) }.onSuccess { away = true }.onFailure { Prefs.verifier = null; fail(ApiError("browser", "No browser found to sign in with.", 0)) } }
    LaunchedEffect(Unit) { s.returned.collect { back -> s.returned.resetReplayCache(); run { s.finishSignIn(back) } } }
    LifecycleResumeEffect(away) { val wait = if (!away) null else scope.launch { delay(1_200); if (away && !busy) { away = false; fail(ApiError("sign_in", if (Way.RETURNS) "Sign-in didn’t finish. Press Continue to try again." else "Sign-in didn’t come back to the app. CookPool’s server can’t send you back here yet, so for now you can only sign in on cookpool.store.", 0)) } }; onPauseOrDispose { wait?.cancel() } }

    BoxWithConstraints(Modifier.fillMaxSize().systemBarsPadding()) { val tall = maxHeight; Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).heightIn(min = tall).padding(horizontal = 24.dp), Arrangement.SpaceBetween, Alignment.CenterHorizontally) {
        Column(Modifier.padding(top = tall * 0.17f, bottom = 32.dp), horizontalAlignment = Alignment.CenterHorizontally) { Logo(96.dp)
            Text("Cook together.\nPay for what you use.", Modifier.padding(top = 28.dp).semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineLarge, textAlign = TextAlign.Center) }
        Column(Modifier.widthIn(max = 420.dp).padding(bottom = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            problem?.let { Text(it.message, Modifier.padding(bottom = 12.dp).semantics { liveRegion = LiveRegionMode.Polite }, P.owe, style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center) }
            MainButton(if (away) "Opening SplitEco…" else "Continue with SplitEco", Modifier.shake(problem), enabled = !away, busy = busy) { start() }
            Small("Your SplitEco account signs you in. New here? The same button makes your CookPool account.", Modifier.padding(top = 12.dp), lines = 6, align = TextAlign.Center)
            LinkButton("Can’t sign in?") { help = true }
            Small("By continuing you agree to the Terms and Privacy.", Modifier.heightIn(min = 48.dp).clickable(onClickLabel = "Read about them", role = Role.Button) { terms = true }.wrapContentHeight(), lines = 3, align = TextAlign.Center)
            // Only in builds for a server on this machine; a release has none of it.
            if (BuildConfig.TEST_PEOPLE) { Small("Local test people", Modifier.padding(top = 8.dp))
                @OptIn(ExperimentalLayoutApi::class) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)) { for (p in listOf("nila", "dev", "meera", "asha", "ben", "anu")) Chip(p.replaceFirstChar(Char::uppercase)) { run { s.testSignIn(p) } } } }
        }
    } }
    if (help) Sheet({ help = false }, "Can’t sign in?") { HelpAnswers() }
    if (terms) Sheet({ terms = false }, "Privacy and terms") { Terms() }
}

/** The first time: what your groups will call you. A save that fails never keeps anyone out. */
@Composable private fun FirstName(guess: String) { val s = LocalStore.current; var name by rememberSaveable { mutableStateOf(guess) }; var wrong by remember { mutableStateOf<String?>(null) }; var busy by remember { mutableStateOf(false) }; var later by rememberSaveable { mutableStateOf(false) }; val once = remember { Once() }
    fun save() { if (busy) return; val n = Names.clean(name); wrong = Names.problem(name); if (wrong != null) { Haptics.error(); return }; busy = true
        s.scope.launch { try { once.send(n) { s.api.rename(n, it) }; s.renamed(n); Haptics.save(); s.begin() } catch (e: CancellationException) { throw e } catch (e: Exception) { Haptics.error(); later = true; wrong = if ((e as? ApiError)?.status == 422) "That name can’t be used. Try another." else "Couldn’t save your name. Try again, or do this later under Account." } finally { busy = false } } }
    Column(Modifier.fillMaxSize().systemBarsPadding().imePadding()) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) { Avatar(s.data.me.id, Names.clean(name).ifEmpty { "You" }, 84.dp, Modifier.padding(top = 60.dp, bottom = 16.dp))
            Text("Welcome to CookPool", Modifier.semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineLarge, textAlign = TextAlign.Center); Text("What should your groups call you?", Modifier.padding(top = 6.dp, bottom = 14.dp), P.muted, style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center)
            NameForm(s.data.me.id, name, wrong, { name = it; wrong = null }, ::save) }
        Column(Modifier.padding(16.dp, 8.dp), horizontalAlignment = Alignment.CenterHorizontally) { MainButton("Continue", Modifier.shake(wrong), busy = busy) { save() }; if (later) LinkButton("Do this later") { s.begin() } }
    }
}
