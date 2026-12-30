# setup-cerune

[日本語](README.md) | English

Use a [published Cerune compiler](https://github.com/Cerune-Lang/Cerune/releases/tag/v0.13.0) in GitHub Actions and skip compiling it with Rust.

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

Put `print("Hello, Cerune!");` in `hello.ceru` at the repository root. The final step prints `Hello, Cerune!`. Replace the filename to run your own program.

## Choose a version and runner

Set `version` to an exact release listed in [kits.json](kits.json) at the action revision you use. `0.13.0` and `v0.13.0` select the same release. Use `0.12.0` or `0.11.0` to reproduce earlier runs. For ongoing use, replace `main` in `@main` with the SHA of a reviewed commit that includes your version.

If you see `No reviewed kit for this version and target`, check that the selected commit lists your release and target in `kits.json`.

Supported runners are glibc Linux (x64 and ARM64), Windows x64 and Apple Silicon macOS. On every OS, the action downloads a kit over HTTPS from GitHub Releases, checks its size and SHA-256, then extracts it with the system `tar` into a fresh temporary directory. It checks the bundled manifest, executable hash and `cerune --version` before adding the kit to `PATH`.

Later steps can read the outputs `version` (without the leading `v`), `target` (target triple), `sha256` (archive hash), `kit` (extracted directory) and `cerune` (absolute path to the compiler).

## When Linux kit extraction or startup fails

If you see `Kit extraction requires`, install `tar` in the job environment and check its execute permissions. On Linux the action uses `/usr/bin/tar` or, when that path is absent, `/bin/tar`. It runs `tar` by absolute path, independent of `PATH`.

If you see `Kit compiler failed to start`, check the glibc ELF loader and shared libraries in the job environment. For example, on a musl-based Alpine image, the x64 `cerune` file can be present but [launching it can return ENOENT](https://man7.org/linux/man-pages/man2/execve.2.html) if `/lib64/ld-linux-x86-64.so.2` is missing.

You can run directly on `ubuntu-24.04` as shown above. Docker is optional. With `jobs.<job_id>.container`, check for glibc inside the job container. The action runs `cerune --version` and adds the kit to PATH only after the output matches the requested version.

## Verification and updates

Run `node --test test/setup.test.cjs` to check version and target selection, redirects, size limits and corruption detection. To test a real kit, set `CERUNE_TEST_VERSION` to a release such as `0.13.0` and `CERUNE_TEST_ARCHIVE` to the path of the official archive for your OS and CPU. Run the same command to extract the kit to a path with spaces and check that HIR, MIR, SSA and the VM each print `水色`.

To add a release, download all four published `cerune-kit-<version>-<target>.tar.gz` files using the [distribution guide](https://github.com/Cerune-Lang/Cerune/blob/master/docs/distribution/compiler/README.en.md). Check each archive against its matching `.sha256`, then add its byte count and SHA-256 to `kits.json`. [CI](.github/workflows/check.yml) checks the new release on all four hosts and earlier releases on Ubuntu x64. Keep source builds for jobs that need development features or extra build settings.
