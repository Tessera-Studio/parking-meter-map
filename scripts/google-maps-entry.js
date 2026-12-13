// vendor/google-maps.js の元。@capacitor/google-maps（iPhone のネイティブの Google マップ）を、
// バンドラーを使わない画面から使えるように1つのファイルにまとめる。作り直し：npm run vendor:gmaps
import { GoogleMap } from '@capacitor/google-maps';
window.CapGoogleMap = GoogleMap;
