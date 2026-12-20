# setup-cerune

日本語 | [English](README.en.md)

GitHub Actions で [Cerune の公開版](https://github.com/Cerune-Lang/Cerune/releases/tag/v0.12.0) を使います。Rust でコンパイラをビルドする時間を省けます。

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
          version: '0.12.0'
      - run: cerune run hello.ceru
```

`hello.ceru` をプロジェクトのファイルに置き換え、継続して使うときは `@main` を確認済みのコミット SHA に固定します。`version` は `0.12.0` と `v0.12.0` のどちらでも指定できます。過去の実行を再現する場合は `0.11.0` も選べます。Linux glibc（x64・arm64）、Windows x64、macOS Apple Silicon に対応します。

公開キット → [サイズと SHA-256 の照合](kits.json) → 一時フォルダに展開 → 同梱された情報で実行ファイルと版を確認 → PATH に追加

出力は `version`、`target`、`sha256`、`kit`（ディレクトリ）、`cerune`（実行ファイル）です。毎回新しい場所に展開します。GitHub の公開配布先への HTTPS 接続と OS 付属の tar を使います。未登録の版と OS はインストール前にエラーになります。

## 動作確認と更新

`node --test test/setup.test.cjs` で入力の検証、転送先、サイズ、改変の検出を試せます。`CERUNE_TEST_VERSION=0.12.0` と `CERUNE_TEST_ARCHIVE`（公式キットのパス）を設定すると展開と4経路も検査します。版を追加する際は [配布手順](https://github.com/Cerune-Lang/Cerune/blob/master/docs/distribution/compiler/README.md) に従って公開されたキットのサイズとハッシュを照合し、対応ホストで CI を通してください。開発中のコンパイラや追加機能が必要なジョブは引き続きソースからビルドします。
