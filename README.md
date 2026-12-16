# 読書カレンダー（読書記録アプリ）

何日に何の本を何ページまで読んだかを記録する、シンプルな読書PWAです。
Mac（ブラウザ）とiPhone（ホーム画面に追加）の両方で使えます。

## 機能

- **ポモドーロ**：1/5/15/25/50分プリセット、集中→休憩の自動切替、終了音・バイブ
- **PWA**：オフライン動作、ホーム画面に追加可能
- **データ**：localStorageに自動保存、JSONエクスポート／インポートで端末間移行

## 使い方

- Mac：ブラウザで公開URLを開く（または `index.html` を開く）
- iPhone：Safariで公開URLを開き、共有メニューから「ホーム画面に追加」

ローカルで確認する場合:

```bash
cd ~/MyProjects/reading-quest
python3 -m http.server 8000
# http://localhost:8000 を開く
```

## ファイル構成

- `index.html` / `style.css` / `app.js` — アプリ本体
- `manifest.webmanifest` / `sw.js` / `icon.svg` — PWA用
