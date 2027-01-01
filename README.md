# マチュピチュ

実測の標高と遺構の配置から組み立てた、マチュピチュの3D再現。ゲーム「霧の案内人」を試作中。

- 動かす：`npm start` を実行し、http://localhost:8000 を開く（ビルド不要）
- `llama.html`：リャマ便（リャマで町を駆け抜けるランゲーム。町と山は実測、道と橋と障害物とコインは創作。インカに貨幣はなかったとされる）
- `tenku.html`：天空の町を築く（試作1。段と家は実測の配置、建てる順番と雨の強さは演出）
- `yama.html`：山を写す石（試作1。岩の輪郭は実測の稜線から作った演出で、実物の測量ではない。岩の両わきの小屋は省いている）
- `taiyo.html`：太陽を回す（試作1。影絵の石は創作で、実在しない）
- `kiri.html`：霧の案内人（試作1）　`index.html`：町の再現　`stone.html`：最初の試作（石のすき間の光を消す。中止）
- テスト：`npm test`（道の計算、最初の試作の計算）

| ファイル | 中身 |
|---|---|
| `tools/build_data.py` | 標高と配置を取得し、`data/site.json` を作る |
| `js/site.js` | 山、段々畑、石の家、神殿、木 |
| `js/air.js` | 空、太陽（6月21日ごろの実際の位置）、霧 |
| `js/textures.js` | 石組み、岩、草の模様（すべて計算。写真は使わない） |
| `js/town.js` | 町の再現の画面と操作 |
| `js/run-config.js` | リャマ便の、調整する数字とコース、障害物の並びのすべて |
| `js/run.js` | リャマ便の画面、操作、進み方 |
| `js/course.js` | コース、障害物、当たり判定、自動で走るお手本の計算（画面に触らない） |
| `js/llama.js` | リャマの形と動き |
| `js/run-sound.js` | ひづめ、コイン、鳴き声、オリジナルの曲 |
| `js/tenku-config.js` | 天空の町を築くの、調整する数字のすべて |
| `js/tenku.js` | 天空の町を築くの操作と進み方 |
| `js/land.js` | 町の前の尾根、水の流れ、なぞった所の計算（画面に触らない） |
| `js/tenku-sound.js` | 石、雨、土の音 |
| `js/yama-config.js` | 山を写す石の、調整する数字のすべて |
| `js/yama.js` | 山を写す石の操作と進み方 |
| `js/ridge.js` | 稜線と、それを写した岩の輪郭の計算（画面に触らない） |
| `js/chord.js` | 合うほど澄む和音（太陽を回す、山を写す石で使う） |
| `data/ridge.json` | 聖なる岩から見える、谷の向こうの山の標高 |
| `js/taiyo-config.js` | 太陽を回すの、調整する数字と問題のすべて |
| `js/taiyo.js` | 太陽を回すの操作と進み方 |
| `js/shadow-art.js` | 影から石の形を決める計算（画面に触らない） |
| `js/kiri-config.js` | 霧の案内人の、調整する数字のすべて |
| `js/kiri.js` | 霧の案内人の操作と進み方 |
| `js/route.js` | 歩ける道の計算（画面に触らない） |

## データの出典
- 標高：NASA SRTM（[AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)）
- 配置：© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)、[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。`data/site.json` も同じ条件で使える

## 実測ではない所
- ワイナピチュの頂上の位置と高さ（衛星標高の誤差を、登山道の位置と既知の標高 約2,693m で補正）、ワチュイピチュの高さ
- 家の壁の高さ、戸口、窓、切妻、石の1つずつの形、木の位置
- 太陽の神殿、インティワタナ、聖なる岩の形（位置は地図、形は簡略）
