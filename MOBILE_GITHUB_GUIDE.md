# Guide Mobile & GitHub — Android (.apk) & Apple iOS (.ipa)

Ce dépôt est configuré avec **Capacitor 7**, **Vite PWA** et **GitHub Actions** pour fonctionner à la fois sur le Web, sur **Android (`.apk`)** et sur **Apple iOS (`.ipa` / Xcode / Safari PWA)**.

---

## 1. Envoyer le projet sur GitHub

```bash
git init
git add .
git commit -m "Configuration mobile Android, Apple iOS et PWA"
git branch -M main
git remote add origin https://github.com/VOTRE_COMPTE/VOTRE_REPO.git
git push -u origin main
```

> Les fichiers sensibles (`.env*`, `*.keystore`, `*.jks`, `node_modules/`, `dist/`, `android/app/build/`) sont automatiquement exclus via `.gitignore`.

---

## 2. Générer le `.apk` Android et le build Apple iOS directement sur GitHub (Automatique)

Dès que vous faites un `git push` sur `main` (ou cliquez sur **Run workflow** dans l'onglet **Actions** de GitHub) :

1. Ouvrez votre dépôt sur GitHub → onglet **Actions**.
2. Sélectionnez le workflow **Build Android APK & Apple iOS**.
3. À la fin de l'exécution, téléchargez directement dans **Artifacts** :
   - **`TradingHub-Android-Debug-APK`** → contient `app-debug.apk` (installable directement sur téléphone Android).
   - **`TradingHub-Android-Release-Unsigned-APK`** → APK Release prêt à être signé pour le Play Store.
   - **`TradingHub-Apple-iOS-Unsigned-IPA`** → contient `TradingHub-iOS-Unsigned.ipa` (compilé sur macOS Xcode, prêt pour signature / AltStore / Sideloadly ou distribution Apple Developer).

### Optionnel : Relier l'application mobile à votre serveur API (`/api/*`)
Dans GitHub → **Settings → Secrets and variables → Actions → Variables**, ajoutez :
- `VITE_API_BASE_URL` = l'URL publique de votre serveur Node/Express (ex. `https://votre-domaine.run.app`).

---

## 3. Compiler en local sur votre ordinateur

### Prérequis communs
- Node.js **20+** ou **22** (`npm install`)

### Android (`.apk`) — Windows / macOS / Linux
1. Installez **Android Studio** (avec Android SDK 35 + JDK 21).
2. Exécutez :
   ```bash
   npm run cap:android
   ```
   Ou générez directement le `.apk` en ligne de commande :
   ```bash
   npm run android:apk
   ```
   Le fichier généré se trouve dans : `android/app/build/outputs/apk/debug/app-debug.apk`.

### Apple iOS (`.ipa` / iPhone / iPad) — macOS requis
1. Installez **Xcode** depuis l'App Store Mac.
2. Exécutez :
   ```bash
   npm run cap:ios
   ```
3. Dans Xcode : sélectionnez votre **Team** dans *Signing & Capabilities*, branchez votre iPhone/iPad (ou lancez un simulateur) et cliquez sur **Play (▶)** ou **Product → Archive** pour exporter l'`.ipa`.

---

## 4. Installation directe sans store (PWA Android & iOS)

L'application web intègre également un **Service Worker** et un **Manifest PWA** :
- **Sur Android (Chrome)** : cliquez sur le bouton **Installer App** dans l'en-tête.
- **Sur iPhone / iPad (Safari)** : touchez **iOS App** (ou *Partager → Sur l'écran d'accueil*).

---

## 5. Note Firebase Authentication sur mobile natif

Dans la console Firebase (**Authentication → Settings → Authorized domains**), vérifiez que `localhost` est autorisé. Sur Android/iOS natif, la connexion par **Email / Mot de passe** fonctionne immédiatement ; pour Google Sign-In natif sur Play Store/App Store, ajoutez votre empreinte SHA-1 Android (`google-services.json`) ou `GoogleService-Info.plist` iOS si souhaité.
