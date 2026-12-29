"use strict";

const os = require("os");
const path = require("path");

function getSupercliHome() {
  return process.env.SUPERCLI_HOME || path.join(os.homedir(), ".supercli");
}

module.exports = { getSupercliHome };
