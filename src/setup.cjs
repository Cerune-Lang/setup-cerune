'use strict';
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const kits = require('../kits.json');

const targets = new Map([
  ['linux-x64', 'x86_64-unknown-linux-gnu'],
  ['linux-arm64', 'aarch64-unknown-linux-gnu'],
  ['darwin-arm64', 'aarch64-apple-darwin'],
  ['win32-x64', 'x86_64-pc-windows-msvc'],
]);

function select(input, platform = process.platform, arch = process.arch) {
  if (typeof input !== 'string' || !/^v?\d+\.\d+\.\d+$/.test(input)) {
    throw Error('Specify an exact release, for example 0.11.0');
  }
  const target = targets.get(platform + '-' + arch);
  if (!target) throw Error('Unsupported runner OS or architecture');
  const version = input.replace(/^v/, '');
  const pin = kits[version]?.[target];
  if (!pin) throw Error('No reviewed kit for this version and target');
  const file = 'cerune-kit-' + version + '-' + target + '.tar.gz';
  const url = 'https://github.com/Cerune-Lang/Cerune/releases/download/v' + version + '/' + file;
  return {version, target, file, url, ...pin};
}

async function download(plan, request = fetch) {
  const signal = AbortSignal.timeout(120000);
  let url = new URL(plan.url);
  for (let attempt = 0; attempt < 4; ++attempt) {
    if (url.protocol !== 'https:' || url.username || url.password ||
        !['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(url.host)) {
      throw Error('Unexpected release redirect');
    }
    const response = await request(url, {redirect: 'manual', signal});
    if ([301,302,303,307,308].includes(response.status)) {
      await response.body?.cancel();
      const location = response.headers.get('location');
      if (!location) throw Error('Missing release redirect');
      url = new URL(location, url);
      continue;
    }
    if (response.status !== 200 || !response.body) throw Error('Kit download failed');
    const chunks = [];
    let total = 0;
    for await (const chunk of response.body) {
      total += chunk.byteLength;
      if (total > plan.size) throw Error('Kit exceeds its recorded size');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  throw Error('Too many release redirects');
}

const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// execve can return ENOENT for a verified ELF file when its interpreter is absent.
function checkVersion(plan, compiler, opts, run = execFileSync) {
  let version;
  try {
    version = run(compiler, ['--version'], opts).trim();
  } catch (error) {
    if (plan.target.endsWith('-linux-gnu') && (error.code === 'ENOENT' || error.status === 127)) {
      throw Error('Kit compiler failed to start. Check the glibc ELF loader and shared libraries in the job environment, or use a glibc Linux runner such as ubuntu-24.04.');
    }
    throw error;
  }
  if (version !== 'cerune ' + plan.version) throw Error('Compiler version mismatch');
}

function extractKit(archive, opts, platform = process.platform, run = execFileSync, stat = fs.statSync) {
  let tar = platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : '/usr/bin/tar';
  // Minimal Linux images can provide only the BusyBox applet at /bin/tar.
  if (platform === 'linux' && !stat(tar, {throwIfNoEntry:false})) tar = '/bin/tar';
  try {
    run(tar, ['-xzf', archive], opts);
  } catch (error) {
    if (platform === 'linux' && (error.code === 'ENOENT' || error.code === 'EACCES')) {
      throw Error('Kit extraction requires an executable tar at /usr/bin/tar or /bin/tar. Check the Linux job environment.');
    }
    throw error;
  }
}

function install(plan, bytes, env) {
  if (bytes.length !== plan.size || digest(bytes) !== plan.sha256) {
    throw Error('Kit size or SHA-256 mismatch');
  }
  const {RUNNER_TEMP: temp, GITHUB_PATH: addPath, GITHUB_OUTPUT: output} = env;
  for (const name of [temp, addPath, output]) {
    if (!name || !path.isAbsolute(name) || /[\0\r\n]/.test(name)) throw Error('Invalid runner file path');
  }
  if (temp.includes(path.delimiter)) throw Error('Invalid runner directory');
  const dir = fs.mkdtempSync(path.join(temp,'cerune-'));
  const archive = path.join(dir, plan.file);
  const kit = path.join(dir, 'cerune-kit');
  const windows = process.platform === 'win32';
  const exe = windows ? 'cerune.exe' : 'cerune';
  const cerune = path.join(kit, exe);
  try {
    fs.writeFileSync(archive, bytes, {flag:'wx'});
    const opts = {cwd:dir, timeout:30000, stdio:['ignore', 'pipe', 'pipe'], encoding:'utf8'};
    extractKit(archive, opts);
    fs.unlinkSync(archive);
    const record = JSON.parse(fs.readFileSync(path.join(kit, 'cerune-kit.json'),'utf8'));
    if (record.schema !== 'cerune-kit-v1' || record.version !== plan.version ||
        record.target !== plan.target || !fs.lstatSync(cerune).isFile() ||
        digest(fs.readFileSync(cerune)) !== record.files[exe]) throw Error('Kit manifest mismatch');
    checkVersion(plan, cerune, opts);
    const result = {version:plan.version, target:plan.target, sha256:plan.sha256, kit, cerune};
    fs.appendFileSync(output, Object.entries(result).map(([k,v]) => k+'='+v+'\n').join(''));
    fs.appendFileSync(addPath, kit+'\n');
    return result;
  } catch (error) {
    fs.rmSync(dir, {recursive:true, force:true});
    throw error;
  }
}

async function main() {
  const plan = select(process.env.INPUT_VERSION);
  const result = install(plan, await download(plan), process.env);
  console.log('Installed Cerune ' + result.version + ' for ' + result.target + ' (SHA-256 '+result.sha256+')');
}
if (require.main === module) main().catch(error => {
  // Keep signed redirect URLs, process output and input text out of runner logs.
  const known = /^(Specify an exact|Unsupported runner|No reviewed|Kit |Invalid runner|Compiler version|Unexpected release|Too many release|Missing release)/;
  console.error('::error::' + (known.test(error.message) ? error.message : 'Could not fetch or install the verified Cerune kit'));
  process.exitCode = 1;
});
module.exports = {select, download, install, checkVersion, extractKit};
