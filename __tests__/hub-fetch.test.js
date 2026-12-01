"use strict"

const { hubFetch } = require("../cli/hub-fetch")

describe("hubFetch", () => {
  const original = { fetch: global.fetch, key: process.env.SUPERCLI_API_KEY }
  beforeEach(() => { global.fetch = jest.fn(async () => ({})); delete process.env.SUPERCLI_API_KEY })
  afterAll(() => {
    global.fetch = original.fetch
    if (original.key === undefined) delete process.env.SUPERCLI_API_KEY
    else process.env.SUPERCLI_API_KEY = original.key
  })

  test("passes the request through untouched without a key", async () => {
    await hubFetch("http://hub/api/config")
    expect(global.fetch).toHaveBeenCalledWith("http://hub/api/config")
  })

  test("adds the key, keeps other headers, and refuses redirects", async () => {
    process.env.SUPERCLI_API_KEY = "k"
    await hubFetch("http://hub/api/x", { method: "POST", headers: { Accept: "application/json" } })
    expect(global.fetch).toHaveBeenCalledWith("http://hub/api/x",
      { method: "POST", headers: { Accept: "application/json", "X-API-Key": "k" }, redirect: "error" })
  })
})
