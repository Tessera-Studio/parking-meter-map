# Google マップ（試作）

iPhone のアプリの地図を、これまでの地図（Leaflet＋MapLibre・OpenFreeMap）から **Google マップ（ネイティブ）** に変える試作。目的は、地図を Google にして、あとで Google の場所検索（「銀座 レストラン」など）を規約どおりに使えるようにすること（Google の場所検索の結果は、Google の地図以外の上に出せない）。

- 使うもの：[`@capacitor/google-maps`](https://github.com/ionic-team/capacitor-google-maps) 8.0.1（Capacitor 8 用）。iPhone の本物の Google マップ（Maps SDK for iOS）を、画面の地図の場所に描く。
- 料金：Maps SDK for iOS の地図の表示は、回数に関係なく無料（2026年12月時点。Google の料金ページで確かめる）。
- 切り替え：`config.js` の `googleMapsKey` にキーを入れたときだけ、**iPhone のアプリ**で Google マップになる。空のとき・ブラウザ・Android は、これまでの地図のまま。

## 1. Google Cloud の準備（最初の1回）

1. [Google Cloud コンソール](https://console.cloud.google.com/) でプロジェクトを作る（例「メーターマップ」）。
2. 請求先アカウントを付ける（地図の表示は無料でも、付けないと使えない）。
3. 「API とサービス」→「ライブラリ」→ **Maps SDK for iOS** を有効にする。
4. 「認証情報」→「認証情報を作成」→「API キー」。作ったキーを次のように制限する：
   - アプリケーションの制限：**iOS アプリ**、バンドル ID `jp.tesseras.parkingmetermap`
   - API の制限：**Maps SDK for iOS** だけ
5. キーを `config.js` の `googleMapsKey` に入れる。キーはアプリの中に入るので秘密にはできない。上の制限で、ほかのアプリから使えないようにする。

## 2. 動かす（Mac）

```
npm install
npm run ios        # www/ を作り、ios/ に写し、Xcode を開く
```

- Xcode が Swift Package（GoogleMaps・GoogleMapsUtils）を初めて読み込むので、少し時間がかかる。
- シミュレーターでも実機でも動く。現在地はシミュレーターの「Features → Location」で決められる。

## 3. 作り

| ファイル | 役目 |
|---|---|
| `gmap.js` | Google マップを作り、Leaflet の地図と同じ形（`getZoom`・`setView`・`flyToBounds`・`on` など）で app.js に渡す。区間の線・Pマーク・行き先・車の印を描く（`drawZones`・`setDest`・`setCar`） |
| `vendor/google-maps.js` | プラグインの JavaScript を1つにまとめたもの（`npm run vendor:gmaps` で作り直す。元は `scripts/google-maps-entry.js`） |
| `img/map/*.png` | 地図の印の画像（ネイティブの印は HTML・SVG を使えない）。`tools/map-icons/make.mjs` で作る |
| `app.js` | `GMap.on` のときだけ、地図を `GMap.create` で作り、線・印を `gmap.js` に任せる。ほかは同じ |

- 見えている範囲（上の検索欄・下のカード・詳細のシートに隠れていないところ）を地図の padding にしている。だからカメラの中心が「見えている範囲のまん中」になり、Google のロゴもカードの上に出る。
- 線・印は、区間ごとに見た目が変わったものだけ描き直す（ネイティブとのやりとりを減らすため）。地図の外の区間は描かない。
- 地図の配色：お店・施設のアイコンを消し、道路を白・灰色にした（区間の線とPマークを目立たせるため。`gmap.js` の `STYLES`）。

## 4. 試作で確かめること

- [ ] 地図が出て、指で動かす・拡大縮小ができる。検索欄・カード・右下のボタンが地図の上に出て、押せる
- [ ] 区間の線（緑・赤・グレー）と、寄ったときのPマークが出る。線やPを押すと、その区間のカード・詳細になる
- [ ] 選んだ区間が黄色の線と大きいPになる。詳細を開くと、区間がシートの上に収まる
- [ ] 行き先を探すと、黒い旗と半径400mの円が出る
- [ ] タイマーを動かすと、車の印が出る。「車の場所」で寄る
- [ ] 現在地が青い点で出る。右下の現在地ボタンで寄る
- [ ] Google のロゴがカードに隠れていない
- [ ] 動き（線の多いところでのなめらかさ、描き直しの速さ）

## 5. わかっている違い・まだやっていないこと

- 線の見え方（`gmap.js` の `linesOf`）：Google マップは下地の情報が多いので、緑（使える）は白い縁を付けて太く（7pt＋縁11pt、引いた地図では4pt＋縁7pt）、赤（時間外）は細く半透明（3pt・不透明度55%、引いた地図では1.5pt）にして、緑だけが目立つようにした（2026-12-13、実機で赤が強すぎたため）。
- 時間不明の区間は、ネイティブの線が破線にできないので、赤よりさらに細く薄いグレーの線（2.5pt・60%）にした。
- 地図の上の「半径400m」の札と、行き先の名前の札は出していない（名前は検索欄とカードの上の札に出ている）。
- 詳細を閉じたとき、見えている範囲が広がるので、地図が少し動く。
- Pマークを押すと、Google マップの決まりで地図がその印へ動くことがある。
- Android はまだ（キーを `AndroidManifest.xml` に入れる作業が要る）。
- 場所の検索（Places API）はまだ。地図を Google にしたあと、別に入れる（料金がかかる。月の無料分を超えたら1,000回ごとに数ドル〜30ドル程度）。
- 公開する前に：「？」のメニューの地図の出典、プライバシーポリシー、App Store の「App のプライバシー」を Google マップに合わせて直す。

## 6. 試した結果（2026-12-13、実機）

- 地図が Google マップで出た。区間の線・選んだ区間のPマーク・カードの上の Google のロゴの位置は、ねらいどおり。
- 地名が英語（Shibuya など）で出た。アプリが英語のアプリとして登録されていたため（Info.plist の `CFBundleDevelopmentRegion` が `en`）。
  日本語（`ja`、`CFBundleLocalizations` も `ja`）に直した。iPhone が出す画面（位置情報の許可・購入の確認など）も日本語になる。
