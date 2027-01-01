// Google AdMob 広告（Android アプリのときだけ動く。Web 版では何もしない）
// 出す場面の決まりは、techgymjp/jet-fighter の docs/ANDROID_PORTING.md「広告の基本ルール」と同じ
const UNITS = {
  // Google 公式のテスト用広告ユニット
  test: { banner: 'ca-app-pub-3940256099942544/9214589741', interstitial: 'ca-app-pub-3940256099942544/1033173712', rewarded: 'ca-app-pub-3940256099942544/5224354917' },
  // リャマ便の広告ユニット。空の種類は、本番では出さない
  production: { banner: 'ca-app-pub-6411535997477460/1193270819', interstitial: 'ca-app-pub-6411535997477460/2835111819', rewarded: 'ca-app-pub-6411535997477460/3320052343' },
};
const RETRY = 20000, cap = globalThis.Capacitor, native = !!cap?.isNativePlatform?.(), AdMob = native ? cap.Plugins?.AdMob : null;
const testing = globalThis.AD_MODE !== 'production', ids = UNITS[testing ? 'test' : 'production'];
let ready = false, showing = false, privacy = false, wanted = false, created = false, visible = false, height = 0, waiter = null, hush = () => {}, wake = () => {};
const slots = {
  inter: { id: ids.interstitial, load: a => AdMob.prepareInterstitial(a), show: () => AdMob.showInterstitial() },
  reward: { id: ids.rewarded, load: a => AdMob.prepareRewardVideoAd(a), show: () => AdMob.showRewardVideoAd() },
};
// 先に読み込んでおく。失敗したら、少し待ってもう一度
function prepare(kind) {
  const s = slots[kind]; if (!ready || !s.id || s.loaded || s.busy) return; s.busy = true;
  s.load({ adId: s.id, isTesting: testing }).then(() => { s.loaded = true; }, () => setTimeout(() => prepare(kind), RETRY)).finally(() => { s.busy = false; });
}
function finish(result) { if (!showing) return; showing = false; wake(); const w = waiter; waiter = null; banner(); w?.(result); }
// 全画面広告を出し、閉じたら結果を返す。読み込めていなければ、出さずにすぐ返す
function show(kind) {
  const s = slots[kind]; if (!AdMob || !ready || !s.loaded || showing) return Promise.resolve(false);
  showing = true; s.loaded = false; banner(); hush();
  return new Promise(ok => { waiter = v => { prepare(kind); ok(v); }; s.show().catch(() => finish(false)); });
}
const space = () => document.documentElement.style.setProperty('--banner', `${visible ? height : 0}px`);
function banner() {
  if (!AdMob || !ready || !ids.banner) return; const on = wanted && !showing; if (on === visible) return; visible = on; space();
  if (!on) AdMob.hideBanner().catch(() => {});
  else if (created) AdMob.resumeBanner().catch(() => {});
  else { created = true; AdMob.showBanner({ adId: ids.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: testing }).catch(() => { created = visible = false; space(); }); }
}
async function init() {
  const on = (name, f) => AdMob.addListener(name, f); let got = false;
  on('bannerAdSizeChanged', i => { height = i?.height || 0; space(); }); on('bannerAdFailedToLoad', () => { height = 0; space(); });
  on('interstitialAdDismissed', () => finish(true)); on('interstitialAdFailedToShow', () => finish(false));
  on('onRewardedVideoAdShowed', () => { got = false; }); on('onRewardedVideoAdReward', () => { got = true; });
  on('onRewardedVideoAdDismissed', () => finish(got)); on('onRewardedVideoAdFailedToShow', () => finish(false));
  try { await AdMob.initialize({ initializeForTesting: testing }); } catch { return; }
  try { await AdMob.removeBanner(); } catch {}   // 便を変えるとページが新しくなるので、前のページのバナーを片づける
  // EU などで必要な同意の確認。確認そのものに失敗しても、広告は止めない
  try { let c = await AdMob.requestConsentInfo(); if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = await AdMob.showConsentForm(); ready = c.canRequestAds !== false; privacy = c.privacyOptionsRequirementStatus === 'REQUIRED'; } catch { ready = true; }
  prepare('inter'); prepare('reward'); banner();
}
export const ads = {
  native, available: !!AdMob, ready: AdMob ? init() : Promise.resolve(),
  get rewardReady() { return !!AdMob && ready && !!slots.reward.loaded; },
  get privacy() { return privacy; },
  sound(off, on) { hush = off; wake = on; },
  banner(on) { wanted = on; banner(); },
  interstitial: () => show('inter'), reward: () => show('reward'),
  options: () => AdMob?.showPrivacyOptionsForm().catch(() => {}),
};
