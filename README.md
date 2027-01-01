# マチュピチュ

実測の標高と遺構の配置から組み立てたマチュピチュを、リャマで駆け抜けるスマホ用のゲーム「リャマ便」。https://techgymjp.github.io/machu/

- 動かす：`npm start` を実行し、http://localhost:8000 を開く（ビルド不要）
- `index.html`：リャマ便（リャマで町を駆け抜けるランゲーム。町と山は実測、道と橋と障害物とコインは創作。インカに貨幣はなかったとされる）
  - 7つの便（`?b=1`〜`?b=7`：朝、夕焼け、霧、山道、雨、星空、帰り）。便は前の便を完走すると開く。見せ場は、朝＝石の門、霧＝草の縄の吊り橋、雨＝水路、夕焼け＝段々畑の飛び降り、山道＝岩のトンネル、星空＝天の川のリャマと流れ星、帰り＝石が転がる大階段（どれも形と大きさは創作）。山道の便は町の外の実測の山腹を走る。最初の画面は、見張り小屋の上の斜面から見た町とワイナピチュの全景。見どころの名前とひとこと、星3つ、着がえ、黄金のトウモロコシ（全力）、コンドル、ギリギリでよけるボーナス。記録は遊ぶ人の端末の中だけに残る
- `town.html`：町の再現（ゲームなし。時刻と霧を変えて眺める）
- `llama.html`：前のURLから `index.html` へ移す入口
- 中止した試作（霧の案内人、太陽を回す、山を写す石、天空の町を築く、石のすき間）は、git の履歴 `ca5a252` に残っている
- テスト：`npm test`（コース、障害物、曲の計算）

| ファイル | 中身 |
|---|---|
| `tools/build_data.py` | 標高と配置を取得し、`data/site.json` を作る |
| `js/site.js` | 山、段々畑、石の家、神殿、木 |
| `js/air.js` | 空、太陽（6月21日ごろの実際の位置）、霧 |
| `js/day.js`、`js/noise.js` | 時刻ごとの色と日ざし、なめらかな乱数 |
| `js/textures.js` | 石組み、岩、草の模様（すべて計算。写真は使わない） |
| `js/town.js` | 町の再現の画面と操作 |
| `js/run-config.js` | リャマ便の、調整する数字とコース、障害物の並びのすべて |
| `js/run.js` | リャマ便の画面、操作、進み方 |
| `js/course.js` | コース、障害物、当たり判定、自動で走るお手本の計算（画面に触らない） |
| `data/music/`、`tools/make_music.cjs`、`tools/andes.mjs` | アンデス風のオリジナル曲と、それを計算で作る道具 |
| `js/ads.js` | アプリの広告（Web 版では何もしない） |
| `scripts/build-web.js` | アプリに入れるファイルを `www/` にまとめる |
| `js/llama.js` | リャマの形と動き |
| `js/run-sound.js` | ひづめ、コイン、鳴き声、風、雨 |

## Android 版
[Capacitor](https://capacitorjs.com/) でゲームのファイルをアプリに同梱しているので、ネットにつながっていなくても遊べる。構成は techgymjp/jet-fighter と同じ。

- パッケージ名：`jp.techgym.machu`（Google Play に一度公開すると変えられない）　画面：縦に固定、全画面
- 動作確認用の APK：https://github.com/techgymjp/machu/releases/tag/android-latest （直接：https://github.com/techgymjp/machu/releases/latest/download/machu.apk ）

<img src="docs/apk-qr.png" alt="リリース画面の QR コード" width="180">

- `main` に push すると、`.github/workflows/android.yml` がテスト広告の APK を作り、上の Release を差し替える。アップロード鍵の Secrets 4つがあれば、Google Play 用の署名付き AAB（本番の広告）も作り、Actions の Artifacts に `machu-release-aab` として置く
- 手元で作る：`npm ci` → `npm run android:sync` → `npm run android:open`
- 戻るボタン：走っている間はひと休み、そのほかの画面ではアプリを終わる

### 広告（アプリだけ。Web 版には出ない）
| 種類 | 出す場面 |
|---|---|
| バナー | 最初の画面、ひと休み、結果の画面の下。走っている間は出さない |
| 全画面 | 「走る」「つづける」「もう一度」「もどる」「やめる」「次の便へ」のたび（次の便へ進んだ直後の「走る」では、続けて出さない） |
| ごほうび | 荷物が全部なくなった時、見ると荷物を1つ取り戻して、その場から続けられる（1回の配達で1度だけ。案内は8秒で消える） |

- 広告ユニット ID は `js/ads.js` の `production`、AdMob のアプリ ID は `android/app/src/main/res/values/strings.xml`
- 本番の広告を自分でタップしない
- アイコンは `docs/store/icon-source.png` から `tools/make_icons.py` で作る。画面の文字を変えたら `tools/make_font.py` で書体を作り直す
- 15言語に対応（`js/i18n.js`、文言は `js/lang/`）。文言を変えたら `tools/make_lang_fonts.py` で書体を作り直す
- ストアの掲載文は `tools/store/text/` を直して `python3 tools/store/make_listings.py`、画像は `tools/store/shots.cjs` で撮り直す（`docs/store/play/`）
- Google Play への登録と申請は、techgymjp/play-publisher の Actions から行う

## データの出典
- 標高：NASA SRTM（[AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)）
- 配置：© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)、[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。`data/site.json` も同じ条件で使える

## 実測ではない所
- ワイナピチュの頂上の位置と高さ（衛星標高の誤差を、登山道の位置と既知の標高 約2,693m で補正）、ワチュイピチュの高さ
- 家の壁の高さ、戸口、窓、切妻、石の1つずつの形、木の位置
- 太陽の神殿、インティワタナ、聖なる岩の形（位置は地図、形は簡略）

## ライセンス
著作権はテックジム株式会社に帰属し、許可のない複製、改変、公開、販売を禁止している（受講生の学習目的は可）。詳しくは `LICENSE`。Three.js、しっぽり明朝、地図のデータは、それぞれのライセンスに従う
