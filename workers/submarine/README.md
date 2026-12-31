# 無音潜航の通信対戦サーバー

「無音潜航」（`apps/submarine/`）の1対1の対戦を取りもつ、小さなサーバー。Cloudflare Workers と Durable Objects で動く。

| ファイル | 中身 |
| --- | --- |
| `room.js` | 1つの部屋の進行。席・準備・対戦・終わり。だれに何を見せるかも、ここで決める |
| `worker.js` | Cloudflare の入り口。合言葉ごとに部屋を1つ作り、2人の線（WebSocket）をつなぐ |
| `check.mjs` | 2人分の対戦を自動で動かし、サーバーがとぎれず動くかを確かめる（置いたあとに毎回20秒だけ動く） |
| `wrangler.toml` | Cloudflare に置くときの設定 |

海戦の計算は、ゲーム本体の `engine.js` と `ai.js` をそのまま読みこんで使う。だから、ゲームの釣り合いを変えたら、サーバーも置き直す（main に入ると自動で置き直される）。

## 置き方

GitHub の Settings → Secrets and variables → Actions に、次の2つを入れておく。あとは `.github/workflows/deploy-submarine-duel.yml` が自動で置く。

- `CLOUDFLARE_DEPLOY_TOKEN` … Cloudflare の「API トークン」で、テンプレート「Cloudflare Workers を編集する」から作ったもの（アクセスの記録で使う `CLOUDFLARE_API_TOKEN` とは別の鍵）
- `CLOUDFLARE_ACCOUNT_ID` … Cloudflare の管理画面を開いたときの、アドレス `dash.cloudflare.com/` のすぐ後ろの英数字

鍵はコードにも会話にも書かない。やめるときは、Cloudflare の管理画面で `submarine-duel` を削除し、トークンも取り消す。

## 費用

無料プランで動かす。無料プランは、上限（1日あたり10万リクエスト、13,000 GB秒）を超えるとその日は止まるだけで、請求は来ない。
5分の対戦なら、上限までは1日およそ300回分。ただし見積もりで、実測ではない。
有料プランに変えるときは、`data/costs.json` に費用を記録する仕組みとセットにすること（`CLAUDE.md`）。

## あずかる情報

名前やメールアドレスは受け取らない。部屋の中身はメモリの上だけにあり、対戦が終わって2人が出ると消える。

- hbarcg.github.io から開いたページだけを通す
- 1部屋2人まで。長すぎる合図、多すぎる合図は受け取らない
- 対戦が10分始まらない部屋は閉じる。対戦中に切れた人は45秒待ち、そのあいだは副長が代わりに操艦する。始まる前の部屋なら、5分待つ（さそいを送るために別のアプリを開くと、線が切れるため）

## 手元で試す

1. リポジトリのいちばん上で `python3 -m http.server`
2. このフォルダで `npx wrangler@4 dev --port 8787`
3. ブラウザの窓を2つ開き、どちらも `http://localhost:8000/apps/submarine/#test` を見る（`#test` のときだけ、手元のサーバーにつながる）
