#!/usr/bin/env bash
set -euo pipefail
umask 077
repo=wind9901/Kakeibo
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
if ! command -v gh >/dev/null; then
  sudo apt-get update && sudo apt-get install -y gh
fi
gh auth status --hostname github.com >/dev/null 2>&1 || gh auth login --hostname github.com --web --git-protocol https
gh secret list -R "$repo" >/dev/null
read -rp 'Apps Script 專案設定的指令碼 ID 或編輯器網址：' target
read -rp '原網頁應用程式 /exec 網址或部署 ID：' web
script=${target##*/projects/}
script=${script%%/*}
id=${web##*/s/}
id=${id%%/*}
[[ $script =~ ^[a-zA-Z0-9_-]{20,}$ && $id =~ ^[a-zA-Z0-9_-]{20,}$ ]] || { echo '請檢查網址或 ID'; exit 1; }
echo "請用正式專案擁有者帳號授權。若開啟 localhost 失敗，將完整重新導向網址貼回這個終端機。"
npm install --ignore-scripts --no-audit --no-fund @google/clasp@3.4.1
printf '{"scriptId":"%s","rootDir":"."}\n' "$script" > .clasp.json
echo '{"timeZone":"Asia/Tokyo","oauthScopes":["https://www.googleapis.com/auth/script.projects","https://www.googleapis.com/auth/script.deployments","https://www.googleapis.com/auth/userinfo.email","openid"]}' > appsscript.json
HOME="$work" ./node_modules/.bin/clasp login --no-localhost --use-project-scopes
node - "$script" "$id" > config <<'JS'
const {client_id,client_secret,refresh_token}=require('./.clasprc.json').tokens.default;
if(!client_id || !client_secret || !refresh_token) throw Error('Google 授權不完整');
process.stdout.write(JSON.stringify({script:process.argv[2],id:process.argv[3],credentials:{client_id,client_secret,refresh_token}}));
JS
until CONFIG="$(cat config)" APPLY=false node "$root/backend/deploy.cjs"; do
  read -rp '檢查未通過。按 Enter 重試，輸入 q 結束（等待 10 分鐘）：' -t 600 retry || exit 1
  [[ -z $retry ]] || exit 1
done
read -rp '將授權存入 wind9901/Kakeibo Actions，並啟用 main 後端自動部署？輸入 YES 確認：' answer
[[ $answer == YES ]] || exit 1
gh secret set KAKEIBO_GAS -R "$repo" < config
gh variable set KAKEIBO_AUTO -R "$repo" --body true
gh workflow run backend.yml -R "$repo" --ref main -f deploy=true
echo '已送出部署。請確認結果 https://github.com/wind9901/Kakeibo/actions/workflows/backend.yml'
