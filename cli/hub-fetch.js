"use strict"

/**
 * fetch() for requests to the SuperCLI server: adds X-API-Key from
 * SUPERCLI_API_KEY. Only use it with SUPERCLI_SERVER URLs.
 */
function hubFetch(url, init) {
  const key = process.env.SUPERCLI_API_KEY
  if (!key) return init === undefined ? fetch(url) : fetch(url, init)
  return fetch(url, {
    ...init,
    headers: { ...((init && init.headers) || {}), "X-API-Key": key },
    // A redirect could carry the key to another host
    redirect: "error"
  })
}

module.exports = { hubFetch }
