const {test} = require('node:test');
const assert = require('node:assert/strict');
const {select, download, install, checkVersion, extractKit} = require('../src/setup.cjs');
const kits = require('../kits.json');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

test('only supported exact releases and native hosts', () => {
  for (const version of [undefined,'latest','main','0.11.0\n','0.11.0\r\nX=bad','0.11.0;x','1.0.0','../0.11.0']) {
    assert.throws(() => select(version));
  }
});

for (const [version, pins] of Object.entries(kits)) {
  test('select verified kits for ' + version, () => {
    assert.throws(() => select(version, 'darwin', 'x64'));
    const targets = [];
    for (const [platform, arch] of [['linux','x64'],['linux','arm64'],['win32','x64'],['darwin','arm64']]) {
      const p = select(version, platform, arch);
      assert.deepEqual(select('v' + version, platform, arch), p);
      assert.equal(p.version, version);
      assert.match(p.sha256, /^[a-f0-9]{64}$/);
      assert.ok(Number.isSafeInteger(p.size) && p.size > 0);
      assert.deepEqual({size:p.size, sha256:p.sha256}, pins[p.target]);
      assert.equal(p.url, 'https://github.com/Cerune-Lang/Cerune/releases/download/v' + version +
        '/cerune-kit-' + version + '-' + p.target + '.tar.gz');
      targets.push(p.target);
    }
    assert.deepEqual(targets.sort(), Object.keys(pins).sort());
  });
}

test('refuse foreign redirects, excess data and corrupt archives before extraction', async () => {
  const p = {...select('0.11.0'),size:3};
  let calls = 0;
  await assert.rejects(download(p, async () => {
    ++calls;
    return Response.redirect('https://example.org/not-a-kit');
  }), /redirect/);
  assert.equal(calls,1);
  await assert.rejects(download(p,async () => new Response('long')), /size/);
  assert.throws(() => install(p, Buffer.from('bad'), {}), /SHA-256/);
});

test('use fixed tar paths and prefer /usr/bin/tar on Linux', () => {
  const options = {cwd:'temp'};
  for (const [platform, present, expected] of [
    ['linux', true, '/usr/bin/tar'], ['linux', false, '/bin/tar'], ['darwin', false, '/usr/bin/tar'],
  ]) {
    const calls = [];
    extractKit('archive', options, platform, (...args) => calls.push(args), (file, opts) => {
      assert.equal(platform, 'linux');
      assert.equal(file, '/usr/bin/tar');
      assert.equal(opts.throwIfNoEntry, false);
      return present ? {} : undefined;
    });
    assert.deepEqual(calls, [[expected, ['-xzf', 'archive'], options]]);
  }
});

test('report missing Linux tar and never retry a failed extraction', () => {
  for (const [present, failure] of [[false, {code:'ENOENT'}], [true, {code:'EACCES'}], [true, {status:2}]]) {
    const calls = [];
    const error = Object.assign(Error('private path'), failure);
    const run = file => { calls.push(file); throw error; };
    assert.throws(() => extractKit('archive', {}, 'linux', run, () => present ? {} : undefined), err => {
      if (failure.status) return err === error;
      assert.match(err.message, /^Kit extraction requires .*\/usr\/bin\/tar or \/bin\/tar/);
      assert.doesNotMatch(err.message, /private/);
      return true;
    });
    assert.deepEqual(calls, [present ? '/usr/bin/tar' : '/bin/tar']);
  }
});

test('diagnose a missing GNU kit loader only after trying the verified compiler', () => {
  for (const arch of ['x64', 'arm64']) {
    const plan = select('0.12.0', 'linux', arch);
    const options = {encoding:'utf8'};
    checkVersion(plan, 'compiler', options, (file, args, opts) => {
      assert.equal(file, 'compiler');
      assert.deepEqual(args, ['--version']);
      assert.equal(opts, options);
      return 'cerune 0.12.0\n';
    });
    for (const failure of [{code:'ENOENT'}, {status:127}]) {
      const run = () => { throw Object.assign(Error('private path'), failure, {stderr:'sensitive output'}); };
      assert.throws(() => checkVersion(plan, 'compiler', options, run), err => {
        assert.match(err.message, /^Kit compiler .*glibc ELF loader.*ubuntu-24\.04/);
        assert.doesNotMatch(err.message, /private|sensitive/);
        return true;
      });
    }
  }
});

test('retain version checks and distinguish other launch failures', () => {
  const linux = select('0.12.0', 'linux', 'x64');
  assert.throws(() => checkVersion(linux, 'compiler', {}, () => 'cerune 0.11.0\n'), /version mismatch/);
  for (const [plan, code] of [[linux, 'EACCES'], [linux, 'ETIMEDOUT'],
    [select('0.12.0', 'darwin', 'arm64'), 'ENOENT'], [select('0.12.0', 'win32', 'x64'), 'ENOENT']]) {
    const failure = Object.assign(Error('launch failure'), {code});
    assert.throws(() => checkVersion(plan, 'compiler', {}, () => { throw failure; }), e => e === failure);
  }
});

test('install the real kit in a directory with spaces', {skip:!process.env.CERUNE_TEST_ARCHIVE}, t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'cerune action '));
  t.after(() => fs.rmSync(tmp,{recursive:true,force:true}));
  const env = {RUNNER_TEMP:tmp,GITHUB_PATH:path.join(tmp,'paths'),GITHUB_OUTPUT:path.join(tmp,'outputs')};
  const archive = fs.readFileSync(process.env.CERUNE_TEST_ARCHIVE);
  const p = select(process.env.CERUNE_TEST_VERSION ?? '0.11.0');
  assert.throws(() => install(p,archive,{...env, RUNNER_TEMP: tmp+'\nextra'}));
  assert.deepEqual(fs.readdirSync(tmp), []);
  const r = install(p,archive,env);
  assert.equal(fs.readFileSync(env.GITHUB_PATH,'utf8'),r.kit+'\n');
  assert.ok(fs.readFileSync(env.GITHUB_OUTPUT,'utf8').includes('cerune='+r.cerune+'\n'));
  const source = path.join(tmp,'hello.ceru');
  fs.writeFileSync(source,'print("水色");\n');
  for (const args of [['run'],['run-mir'],['run-mir','--ssa'],['run-vm']]) {
    assert.equal(execFileSync(r.cerune,[args[0],source,...args.slice(1)],{encoding:'utf8'}),'水色\n');
  }
});
