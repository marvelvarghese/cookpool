package store.cookpool.app.core

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Small things kept on this phone. */
object Prefs {
    private var store: SharedPreferences? = null
    fun open(c: Context) { store = c.getSharedPreferences("cookpool", Context.MODE_PRIVATE); appearance = store?.getString("appearance", null) ?: "system" }
    /** system, light, gray or black. */
    var appearance by mutableStateOf("system"); private set
    fun appear(v: String) { appearance = v; store?.edit { putString("appearance", v) } }
    /** The kitchen you were last in: "org_…" or PERSONAL. */
    var kitchen: String? get() = text("kitchen"); set(v) = text("kitchen", v)
    /** What is being cooked, so it is still there after the app was closed. */
    var cooking: String? get() = text("cooking"); set(v) = text("cooking", v)
    /** Kept while the browser is open: Android may drop the app from memory meanwhile. */
    var verifier: String? get() = text("verifier"); set(v) = text("verifier", v)
    /** For a screen's own small choices; prefix the name with the screen's. */
    fun text(k: String): String? = store?.getString(k, null)
    fun text(k: String, v: String?) { store?.edit { putString(k, v) } }
    fun flag(k: String, or: Boolean = false) = store?.getBoolean(k, or) ?: or
    fun setFlag(k: String, v: Boolean) { store?.edit { putBoolean(k, v) } }
    /** Signing out: the look stays, everything of yours goes. */
    fun forget() { val a = appearance; store?.edit { clear(); putString("appearance", a) } }

    /** The session, sealed with a key that never leaves the phone's keystore. */
    var token: String?
        get() = runCatching {
            val (iv, sealed) = store!!.getString("token", null)!!.split(".").map { Base64.decode(it, Base64.NO_WRAP) }
            String(Cipher.getInstance(AES).apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, iv)) }.doFinal(sealed))
        }.getOrNull()
        set(v) {
            if (v == null) { store?.edit { remove("token") }; return }
            val c = Cipher.getInstance(AES).apply { init(Cipher.ENCRYPT_MODE, key()) }
            val text = listOf(c.iv, c.doFinal(v.toByteArray())).joinToString(".") { Base64.encodeToString(it, Base64.NO_WRAP) }
            store?.edit { putString("token", text) }
        }
    private const val AES = "AES/GCM/NoPadding"
    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey("session", null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder("session", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        }.generateKey()
    }
}
