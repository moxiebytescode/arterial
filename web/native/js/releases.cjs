// Release numbers for the checks, counted from the one that this page carries: at(1) is running, at(2) is the next.
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const found = /^pub const DESKTOP_BUILTIN: u64 = ([1-9]\d*)$/m.exec(readFileSync(join(__dirname,"../../desktop_release.blood"),"utf8"));
if (!found) throw Error("No built-in desktop release");
module.exports = n => Number(found[1]) + n - 1;
