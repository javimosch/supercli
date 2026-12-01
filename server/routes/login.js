"use strict";

const express = require("express");
const { createSession, endSession } = require("../middleware/auth");

const router = express.Router();
const form = express.urlencoded({ extended: false, limit: "4kb" });

const page = (error) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>SuperCLI sign in</title>
<style>body{font-family:system-ui,sans-serif;max-width:22rem;margin:15vh auto;padding:0 1rem}input,button{width:100%;box-sizing:border-box;padding:.6rem;margin-top:.6rem;font:inherit}.error{color:#b00020}</style>
</head><body><h1>SuperCLI server</h1>
${error ? `<p class="error">${error}</p>` : ""}
<form method="post" action="/login"><label>API key<input type="password" name="key" autocomplete="current-password" required autofocus></label><button>Sign in</button></form>
</body></html>`;

router.get("/login", (req, res) => res.type("html").send(page()));

router.post("/login", form, async (req, res, next) => {
  try {
    const cookie = await createSession(req, req.body && req.body.key);
    if (!cookie) return res.status(401).type("html").send(page("That key is not valid."));
    res.setHeader("Set-Cookie", cookie);
    res.redirect("/");
  } catch (err) {
    next(err);
  }
});

router.post("/logout", (req, res) => {
  res.setHeader("Set-Cookie", endSession(req));
  res.redirect("/login");
});

module.exports = router;
