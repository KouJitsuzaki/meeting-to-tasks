# SETUP.md — Claude がこのリポジトリをセットアップする手順

> この文書は、ユーザーから「このリポジトリをセットアップして」と頼まれた Claude が読む手順です。
> ユーザーへの返事・質問はすべて日本語で行ってください。
> 途中で聞くのは最小限にし、聞く時は1回にまとめてください。

## 0. 前提を確かめる（聞かずに調べる）

- 使える道具を確かめる：
  - シェル（Bash / PowerShell）と `git` が使えるか
  - Google ドライブ／スプレッドシートのコネクタ（MCP）があるか（例：Google Sheets の `append_values`・`get_values`、Google Drive の `create_file`、Composio の Google Sheets）
- スキルの置き場：ユーザーのホームの `~/.claude/skills/`（Windows は `%USERPROFILE%\.claude\skills\`）

## 1. リポジトリを取ってきて、スキルを入れる

```bash
git clone https://github.com/KouJitsuzaki/meeting-to-tasks.git ~/.claude/meeting-to-tasks-src
mkdir -p ~/.claude/skills
cp -r ~/.claude/meeting-to-tasks-src/skills/meeting-to-tasks ~/.claude/skills/
```

（Windows の PowerShell なら `Copy-Item -Recurse` を使う。既に同名フォルダがある時は、上書きする前にユーザーに一言伝える。）

## 2. ユーザーに1回だけ聞く

次をまとめて1回で聞く（分かる物は先に埋めて「これで合っていますか」の形にする）。

1. あなたの呼び名（タスク表の「本人」として使う）
2. よく出るプロジェクト名（3〜10個。後から足せる）
3. 今追っているゴール（1〜5個。「何のためにやるか」を紐づける先。無ければ空でよい）
4. タスク表：**新しく作る**（推奨）か、既にある表のURLを使うか
5. よく一緒に仕事をする人の名前（「他の人」に振り分ける時に使う。任意）

## 3. タスク表を用意する

### A. 新しく作る（推奨）

コネクタでスプレッドシートを1つ作り（名前：`タスク表（meeting-to-tasks）`）、次の4つのシートを作る。

| シート名 | 1行目（見出し） |
|---|---|
| `タスク` | `ID, 登録日, 状態, タスク, 期日, 期日の根拠, プロジェクト, 何のために, つながるゴール, やる人, 本人がやる必要, 判断の理由, AIの次の一手, 会議名, 会議日, 議事録リンク, 元の発言` |
| `決定事項` | `ID, 登録日, 会議名, 会議日, 決まったこと, 決めた人, プロジェクト, 議事録リンク` |
| `会議` | `登録日, 会議名, 会議日, 参加者, 要約, 議事録リンク, タスク数, 本人のタスク数` |
| `設定` | A列 `プロジェクト`、B列 `ゴール`、C列 `人`（2行目から、手順2の答えを縦に並べる） |

見栄えと入力規則（状態・やる人・本人がやる必要のプルダウン、本人のタスクに色）は、
`apps-script/Code.gs` の `setupSheet()` を表の Apps Script に貼って1回実行すると付く。
コネクタで作れない時は、ユーザーに次をお願いする（ここだけ手作業）：

1. https://sheets.new で空の表を作る
2. 「拡張機能 → Apps Script」を開き、`apps-script/Code.gs` の中身を貼って保存
3. 関数 `setupSheet` を選んで「実行」（初回だけ Google の許可画面が出る）
4. 表のURLを Claude に貼る

### B. 既存の表を使う

URLを受け取り、上の `タスク` シートの見出しと列を照らす。足りない列は末尾に足す案を見せ、OKをもらってから足す（既存の列は消さない・並べ替えない）。

## 4. 設定ファイルを作る

`~/.claude/skills/meeting-to-tasks/config.example.json` を写して `config.json` を作り、手順2・3の答えを入れる。

- `spreadsheet_id`：表のURLの `/d/` と `/edit` の間
- `owner_name`・`projects`・`goals`・`people`
- `minutes_folder_id`：議事録を Google ドキュメントにして置くフォルダ（任意。空なら議事録はチャットに返すだけ）
- `webhook_url`・`webhook_token`：コネクタが無い時だけ（下の5）

## 5. コネクタが無い環境（Apps Script の受け口）

1. 表の Apps Script（手順3）で、`Code.gs` の先頭の `TOKEN` を長いランダムな文字列に変える
2. 「デプロイ → 新しいデプロイ → 種類：ウェブアプリ」、実行ユーザー＝自分、アクセス＝全員
3. 出たURLを `webhook_url`、`TOKEN` を `webhook_token` に入れる

> URLとトークンを知っている人は誰でも行を足せるので、トークンは人に見せない。`config.json` は公開しない。

## 6. 試す

`samples/sample_transcript.md`（架空の会議）を入力にして、スキル `meeting-to-tasks` を1回動かす。

- 議事録がチャットに出る
- `タスク` シートに行が入る（`会議名` は `【試し】` で始まる）
- 確認できたら、試しの行を消してよいかユーザーに聞き、OKなら消す

## 7. 終わりの報告（日本語・短く）

- タスク表のURL
- 毎回の使い方：「会議の後に `議事録にして <リンク>` と送るだけ」
- `docs/利用マニュアル.md` の場所
- うまく行かなかった所があれば、その所と代わりにやったこと
