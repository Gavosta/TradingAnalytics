# Guide Application Windows (.exe) — TradingAnalytics

L'application de bureau Windows est intégrée via **Electron** + **electron-updater** et embarque son propre serveur local en arrière-plan pour les données de marché en temps réel (Yahoo Finance, calendrier macro, actualités).

## 1. Télécharger l'installateur `.exe` automatiquement via GitHub

À chaque envoi sur la branche `main` (ou via **Actions → Run workflow** sur `Gavosta/TradingAnalytics`), GitHub Actions compile automatiquement :
- `TradingAnalytics-Windows-Setup-v1.0.x.exe` (installateur Windows 64-bit)
- `latest.yml` et `.blockmap` (utilisés pour la mise à jour automatique intégrée)

Vous pouvez récupérer l'installateur dans la section **Releases** du dépôt GitHub (ou directement depuis la fenêtre **Mises à jour** dans l'application).

## 2. Mises à jour sans désinstaller

- L'application vérifie automatiquement GitHub Releases au démarrage.
- Vous pouvez aussi cliquer à tout moment sur le bouton **Mises à jour** (icône de téléchargement dans l'en-tête) pour vérifier manuellement.
- Si une nouvelle version est disponible : cliquez sur **Télécharger & Installer**, puis **Installer & Redémarrer**. La mise à jour s'installe par-dessus l'ancienne version sans désinstaller et **conserve toutes vos données locales et votre compte Google**.

## 3. Session Google Drive persistante

L'application Windows utilise un port local fixe (`localhost:43120`) et un profil persistant (`%APPDATA%\TradingAnalytics`). Votre compte Google Firebase reste mémorisé entre chaque ouverture et chaque mise à jour (le domaine `localhost` est autorisé par défaut dans Firebase Authentication).

## 4. Compiler le `.exe` en local sur Windows

Prérequis : **Node.js 20+** ou **22**.

```bash
npm install
npm run windows:build
```

L'installateur généré se trouve dans : `electron/release/TradingAnalytics-Windows-Setup-v*.exe`.
