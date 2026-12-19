# sabera-event

SABERA GLASS イベント参加システム（ハッカソン向けプロトタイプ）。

状態: 企画・設計段階。接続検証ページのみ実装。**実機では未検証。**

企画は `docs/concept.md`、SABERA の仕様は `docs/sabera-sdk-notes.md`、実機検証の項目と結果は `docs/hardware-validation.md`。

## 接続検証ページ（spike/）

ブラウザの Web Bluetooth から、公式 SDK を使わずに公開 Bluetooth コマンド仕様で直接グラスと通信できるかを確かめるページ。
公式ドキュメントは直接送信を自己責任・サポート対象外としている。

### 起動

Mac の Chrome で実行する（Safari と iPhone のブラウザは Web Bluetooth 非対応）。

```bash
npm run spike
```

Chrome で http://localhost:8080 を開く。`localhost` か HTTPS でないと Web Bluetooth は使えない。

公式アプリがグラスに接続中の場合は、先に公式アプリ側の接続を外す。

### 確認すること

結果は `docs/hardware-validation.md` に記録する。

- 接続できるか。ペアリング要求の有無。ログに出る各 Characteristic の属性
- 日本語の表示。1行に入る文字数、折り返し
- タップ、ダブルタップ、長押しの通知。ダブルタップ時にタップも届くか
- IMU の件数/秒。うなずき・首振りの記録（CSV 保存）
- マイクを開いたときの受信バイト数/秒と、先頭バイト列（形式の手がかり）

### テスト

```bash
npm test
```

パケット生成・解析が公式ドキュメント記載の例と一致することを確認する。
