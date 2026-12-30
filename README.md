# setup-cerune

日本語 | [English](README.en.md)

GitHub Actions で [Cerune の公開版](https://github.com/Cerune-Lang/Cerune/releases/tag/v0.13.0) を使います。Rust でコンパイラをビルドする時間を省けます。

```yaml
permissions:
  contents: read
jobs:
  verify:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v6
        with:
          persist-credentials: false
      - uses: Cerune-Lang/setup-cerune@main
        with:
          version: '0.13.0'
      - run: cerune run hello.ceru
```

リポジトリのルートに `print("Hello, Cerune!");` と書いた `hello.ceru` を置くと、最後のステップで `Hello, Cerune!` と表示されます。自分のアプリを試すときはファイル名を置き換えてください。

## バージョンと実行環境を選ぶ

`version` には、使うアクションの [kits.json](kits.json) に登録された版を指定します。`0.13.0` と `v0.13.0` は同じ版を指します。過去の実行を再現するには `0.12.0` または `0.11.0` を指定します。継続して使うときは、`@main` の `main` を、必要な版が登録されていることを確認したコミットの SHA に置き換えます。

`No reviewed kit for this version and target` と表示されたら、指定したコミットの `kits.json` にその版と対象があるか確認してください。

Linux glibc（x64・ARM64）、Windows x64、macOS Apple Silicon に対応します。どの OS でも、GitHub の公開配布先から HTTPS でキットを取得し、サイズと SHA-256 を照合します。OS 付属の `tar` で新しい一時フォルダーに展開し、同梱の目録、実行ファイルのハッシュ、`cerune --version` の表示を確認してからキットを `PATH` に追加します。

後続のステップでは `version`（先頭の `v` を除いた版）、`target`（対象の OS と CPU を表す名前）、`sha256`（キットのハッシュ）、`kit`（展開先）、`cerune`（実行ファイルの絶対パス）を出力として参照できます。

## Linux でキットの展開や起動に失敗したとき

`Kit extraction requires` と出たら、ジョブの実行環境に `tar` を用意し、実行権限を確認します。Linux では `/usr/bin/tar` を優先し、そこにないときは `/bin/tar` を使います。どちらも `PATH` に依存せず、絶対パスで起動します。

`Kit compiler failed to start` と出たら、ジョブの実行環境で glibc 用の ELF ローダーと共有ライブラリを確認します。例えば Alpine の musl 環境では、x64 版の `cerune` が展開済みでも `/lib64/ld-linux-x86-64.so.2` が見つからず、[起動時に ENOENT になる](https://man7.org/linux/man-pages/man2/execve.2.html)場合があります。

上の例のように `ubuntu-24.04` で直接実行できます。Docker は任意です。`jobs.<job_id>.container` を使う場合は、そのコンテナに glibc があるかを確認します。アクションは実際に `cerune --version` を実行し、指定した版が返ったときに PATH を設定します。

## 動作確認と更新

`node --test test/setup.test.cjs` で版と対象の選択、ダウンロードの転送先、サイズ、改変の検出を試せます。実際のキットを試すときは、`CERUNE_TEST_VERSION` に `0.13.0` などの版番号、`CERUNE_TEST_ARCHIVE` に手元の OS と CPU に合う公式キットのパスを設定し、同じコマンドを実行します。空白を含むパスに展開し、HIR・MIR・SSA・VM のすべてで `水色` と表示されることを確認します。

新しい版を追加するときは、[配布手順](https://github.com/Cerune-Lang/Cerune/blob/master/docs/distribution/compiler/README.md)に従って公開された `cerune-kit-<version>-<target>.tar.gz` を 4 種類とも取得します。同名の `.sha256` と照合し、各アーカイブのバイト数と SHA-256 を `kits.json` に追加します。[CI](.github/workflows/check.yml) は新しい版を 4 環境で、旧版を Ubuntu x64 で検査します。開発中の機能や追加のビルド設定が必要なジョブではソースをビルドします。
