# setup-cerune

[日本語](README.md) | English

Use a [published Cerune compiler](https://github.com/Cerune-Lang/Cerune/releases/tag/v0.12.0) in GitHub Actions and skip compiling it with Rust.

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

Replace `hello.ceru` with your source and pin `@main` to a reviewed commit SHA in production. Specify `0.12.0` or `v0.12.0`. Use `0.11.0` to reproduce earlier runs. Supported hosts are glibc Linux (x64 and arm64), Windows x64 and Apple Silicon macOS.

The action downloads over HTTPS, compares the size and [SHA-256 pin](kits.json), extracts with the system tar into a fresh temporary directory, checks the manifest, executable hash and actual version, then adds the kit to PATH. Unlisted versions and hosts fail before installation. Outputs are `version`, `target`, `sha256`, `kit` (directory) and `cerune` (executable).

## Verification and updates

Run `node --test test/setup.test.cjs` to exercise input validation, redirect checks, size limits and corruption detection. Set `CERUNE_TEST_VERSION=0.12.0` and point `CERUNE_TEST_ARCHIVE` to the official kit to include installation and four execution routes. Review the sizes and hashes against the [distribution guide](https://github.com/Cerune-Lang/Cerune/blob/master/docs/distribution/compiler/README.en.md) and require CI on supported hosts for new releases. Keep source builds for jobs that require development features or extra compiler flags.
