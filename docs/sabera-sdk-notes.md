# SABERA の仕様メモ

2026-12-19 に公式ドキュメント https://sdk.sabera.glass/ （全ページ）を読んだ結果。すべてドキュメント上の記載で、実機では未確認。公式サンプル https://github.com/jig-SABERA/sabera-sdk-samples は未読。

## ハードウェア

| 項目 | 値 |
|---|---|
| 表示 | 右目単眼 640×480。緑の単色、明るさ8段階 |
| 通信 | Bluetooth Low Energy 5.3 |
| 入力 | タッチセンサー1つ。タップ、ダブルタップ、長押し |
| マイク | 2個 |
| IMU | 6DoF |
| カメラ、スピーカー | なし |

## 公式 SDK

- 現行 1.3.1。Android と iOS で同じ API。サンプルは Flutter 版と KMP 版
- Android: `jp.jig.sabera.app.sdk:sabera-app-core:1.3.1`、Maven は https://sdk.sabera.glass/maven （認証不要）。compileSdk 37 以上、Kotlin 2.4.20 以上
- iOS: Swift Package（上記サンプルリポジトリの URL）、製品 `SaberaIOS`。起動時に `SaberaIOS.initialize(productImage:)` が必要
- 流れ: `getGlassManager` → `connectedDevice` を購読 → `showAutomaticSelectionDialog` → `client.createCommandManager()`
- 1アプリが同時に扱うグラスは1台。前回接続の自動復元あり
- 送信メソッドはキューに積んで戻るだけで、グラスが受け取ったかは分からない。未接続時は送信されない
- 公式アプリと併用するには `pauseConnection` / `resumeConnection` で接続を譲る。事前に公式アプリ側でペアリング解除が必要な場合がある

## 表示

今回は自由配置キャンバスを使う。

- 576×360、左上原点。テキスト要素は ID 0〜7 の最大8個
- 表示制御とテキスト要素を合わせて1パケット190バイトまで。1要素だけなら本文178バイト、全消去と同時なら173バイト。日本語は1文字3バイトなので約60文字
- 矩形内で左揃え、自動折り返し、はみ出しは非表示。フォントやサイズの指定はない
- `sendCanvas()` で全体を置き換え、`sendCanvasElements()` で指定 ID だけ更新。空文字でその要素を消す
- ファームウェアの FEATURE_VERSION 1.2.0 以上が必要。満たさないと何も反映されない
- 画像は3ビット RLE、ID 0〜7。低フレームレートの動画も可能だが BLE 転送が遅い

代替: 汎用テキスト画面（位置指定なし、1パケット200バイト、SDK は自動分割）、分割レイアウト（全画面、上下、左右、4分割）。

## 入力

- SDK の `gestureEvents` は `SINGLE_TAP` / `DOUBLE_TAP` / `HOLD` の3種。どの画面でも、アプリがバックグラウンドでも届く
- SDK 1.1.4 で、直前のダブルタップから400ms未満の重複通知を除外するようになった
- ダブルタップ時にシングルタップも届くかは記載なし
- 長押しは1回の通知のみ。押下開始・終了は取れない
- 低レベルの受信パケットには 上、下、左、右、決定、戻る のキー値がある（リモコン用と見られる）。SDK の `gestureEvents` には出ない

## マイク

- `micAudio` を購読してから `startMicStreaming()`。PCM16 リトルエンディアン、16kHz、モノラル、1チャンク640バイト（20ms）
- SDK が音量を3倍にして渡す
- 購読が遅れると古いデータから捨てる。毎秒32,000バイトに満たなければ BLE で取りこぼしている
- `stopMicStreaming()` を呼ぶまでマイクは開いたまま
- グラスからは Ogg Opus または record stream という形式で届き、SDK が判別して復号する。形式の詳細は記載なし
- マイクチャンネルは 0、1、2。既定は 2。各値の意味は記載なし

## IMU

- `startImuData()` で開始し、`imuData` で受信。切断すると止まるので再接続後に再度開始する
- 1サンプル: 起動からの経過ms、加速度 XYZ（mg）、角速度 XYZ（0.1度/秒）、pitch と yaw（0.1度）
- 送信周期は記載なし。グラスの送信キューが詰まるとサンプルを捨てる。間隔の計算には受信時刻でなくタイムスタンプを使う
- FEATURE_VERSION 1.2.0 以上が必要

## 状態

- `requestSystemStatus()` で電池残量、装着状態、充電状態が取れる
- 画面キャプチャは開発ファームウェア限定

## Bluetooth の直接通信

公式ドキュメントはパケット仕様を公開しているが、直接送信は自己責任でサポート対象外。SDK が接続時に行う初期化の有無は不明。

| 用途 | Service | Characteristic |
|---|---|---|
| コマンド送信 | F48A23C0-F69A-11E8-8EB2-F2801F1B9FD1 | F48A24C1-F69A-11E8-8EB2-F2801F1B9FD1 |
| コマンド受信 | 同上 | F48A25C2-F69A-11E8-8EB2-F2801F1B9FD1 |
| 音声受信 | E49A3001-F69A-11E8-8EB2-F2801F1B9FD1 | E49A3003-F69A-11E8-8EB2-F2801F1B9FD1 |

パケットは `01` → コマンドID → `80` → 長さ（2バイト LE）→ 内側 TLV（Type 1バイト、長さ2バイト LE、値）。

| ID | 向き | 用途 |
|---|---|---|
| 0x05 | 送信 | 画面遷移（ホーム 0x0032、汎用テキスト 0x0047） |
| 0x09 | 送信 | マイクを開く（チャンネル指定）、閉じる |
| 0x0A | 送信 | システム状態要求 |
| 0x16 | 送信 | 汎用テキスト |
| 0x19 | 送信 | IMU 開始、停止 |
| 0x1B | 送信 | キャンバス |
| 0x80 | 受信 | 汎用応答（対象コマンドと成否） |
| 0x82 | 受信 | キー・ジェスチャー |
| 0x87 | 受信 | システム状態 |
| 0x89 | 受信 | IMU データ |

実装は `spike/packets.js`。ドキュメント記載の例と一致することをテストしている。

Web Bluetooth は Mac・Windows・Android の Chrome 系で動く。iPhone の Safari は非対応。`localhost` か HTTPS が必要。
