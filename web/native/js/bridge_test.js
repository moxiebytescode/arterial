// What bridge.js says of a Tor line that is not up, for the panel in the bar.
//   node --test web/native/js/bridge_test.js
const {test} = require("node:test"), assert = require("node:assert"), {readFileSync} = require("node:fs"), {join} = require("node:path");
const source = /function nativeAttempt[^]*?\n}/.exec(readFileSync(join(__dirname,"bridge.js"),"utf8"))[0];
const nothing = {stage:"",retry:false};
// A line that was never there, one without a client yet, one that tries, one that gave up, and one that is up.
const LINES = [[null,nothing],[false,nothing],[{up:false},nothing],[{up:false,client:{stage:"Looking"}},{stage:"Looking",retry:false}],
  [{up:false,client:{stage:"Gave up",canRetry:true}},{stage:"Gave up",retry:true}],[{up:true,client:{stage:"Looking",canRetry:true}},nothing]];
const holds = text => { const say = eval("(" + text + ")"); for (const [line,words] of LINES) assert.deepStrictEqual(say(line),words); };

test("an attempt is told while there is one, and a retry only while it can start",() => holds(source));
for (const [what,old,now] of [["a line that is up",'!!line && !line.up','!!line'],["a retry that cannot start",'!!line.client?.canRetry','true'],["no stage",'line.client?.stage || ""','""']])
  test("caught: " + what,() => { assert.equal(source.split(old).length,2); assert.throws(() => holds(source.replace(old,now)),assert.AssertionError); });
