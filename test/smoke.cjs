const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {select} = require('../src/setup.cjs');
const plan = select(process.env.EXPECTED_VERSION);
assert.equal(process.env.INSTALLED_VERSION, plan.version);
assert.equal(process.env.INSTALLED_TARGET, plan.target);
assert.equal(process.env.DIGEST, plan.sha256);
assert.equal(execFileSync('cerune',['--version'],{encoding:'utf8'}).trim(),'cerune ' + plan.version);
for (const [route,...args] of [['run'],['run-mir'],['run-mir','--ssa'],['run-vm']]) {
  const out = execFileSync(process.env.COMPILER, [route,'test/hello.ceru',...args], {encoding:'utf8'});
  assert.equal(out, '水色\n');
}
