const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {select} = require('../src/setup.cjs');
const plan = select('0.11.0');
assert.equal(process.env.DIGEST, plan.sha256);
assert.equal(execFileSync('cerune',['--version'],{encoding:'utf8'}).trim(),'cerune 0.11.0');
for (const [route,...args] of [['run'],['run-mir'],['run-mir','--ssa'],['run-vm']]) {
  const out = execFileSync(process.env.COMPILER, [route,'test/hello.ceru',...args], {encoding:'utf8'});
  assert.equal(out, '水色\n');
}
