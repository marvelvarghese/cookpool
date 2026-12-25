# CookPool for Android

A native app in Kotlin, Jetpack Compose and Material 3. It uses the same API as
the website and changes nothing on the server. CI does not build or deploy it:
there is no `component.yaml` here on purpose.

- `android/` — the app. `core` is data, API and sums; `design` is the theme,
  motion, haptics and shared parts; `screens` is one file per area.
- `dev/` — CookPool's Workers on this machine with six made-up people, for
  development and tests. See [dev/README.md](dev/README.md).

## Build and test

```
cd apps/native/android
./build.sh :app:testDebugUnitTest :app:assembleSmooth
```

| Build | For | Server |
|---|---|---|
| `debug` | working on it | the local one, with test sign-in |
| `smooth` | judging speed: optimised like a release | the local one, with test sign-in |
| `release` | people | cookpool.store, no test sign-in; unsigned |

`LocalServerTest` is skipped unless `COOKPOOL_LOCAL=http://127.0.0.1:8788` is
set and the local server runs.

## Needed before a release

On the server:

1. **Sign-in.** An address SplitEco may return to for the app, and a one-use
   code the app exchanges for its session. The app assumes
   `https://cookpool.store/auth/app`; `Way` in `SignIn.kt` holds it, and its
   `RETURNS` turns it on. Until then nobody can sign in to a release build.
2. **Links.** `/.well-known/assetlinks.json` with the app ID and the signing
   key's fingerprint, or links keep opening the website.
3. **Deleting an account.** There is no route, and Google Play requires one.
4. **Push.** Registering an Android phone, and a Firebase project for it.
5. **Terms and a privacy notice** at an address, for the app and the store.

For the app: the owner's word on the icon, a signing key, and a pass on real
phones for haptics, TalkBack, the camera and paying by UPI.

The app ID is `cookpool.spliteco.app`, chosen by the owner; test builds add
`.dev`. The Kotlin package is still `store.cookpool.app`, which nobody sees.

## What the app says it can't do

The server has no route for these, and the pages say so: reading food from a
photo (bills only), marking a payment as paid, a Personal activity log, and
exporting your data.
