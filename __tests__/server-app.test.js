var mockApp
const express = require("express")

const mockStorage = {
  get: jest.fn(),
  set: jest.fn(),
  listKeys: jest.fn().mockResolvedValue([])
}

jest.mock("../server/storage/adapter", () => ({
  getStorage: jest.fn(() => mockStorage)
}))

jest.mock("../server/services/pluginResourceService", () => ({
  syncPluginResources: jest.fn().mockResolvedValue({ removedMcp: [], removedSpecs: [], errors: [] }),
  registerAllPluginResources: jest.fn().mockResolvedValue({ plugins: {}, totalErrors: 0, registeredMcp: 0, registeredSpecs: 0 })
}))

jest.mock("express", () => {
  const mApp = {
    locals: {},
    use: jest.fn(),
    set: jest.fn(),
    get: jest.fn(),
    listen: jest.fn((port, host, cb) => {
      if (cb) cb();
    }),
    post: jest.fn()
  }
  mockApp = mApp;
  const mExpress = jest.fn(() => mApp)
  mExpress.json = jest.fn(() => (req, res, next) => next())
  mExpress.urlencoded = jest.fn(() => (req, res, next) => next())
  mExpress.static = jest.fn(() => (req, res, next) => next())
  mExpress.Router = jest.fn(() => ({
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
    use: jest.fn(),
    stack: []
  }))
  return mExpress
})

describe("server app", () => {
  // Keeps start() from writing an admin key file into the checkout
  beforeAll(() => { process.env.SUPERCLI_ADMIN_KEY = "unit-test-admin-key-0123456789" })
  afterAll(() => { delete process.env.SUPERCLI_ADMIN_KEY })

  beforeEach(() => {
    jest.clearAllMocks()
    jest.resetModules()
    jest.spyOn(console, "log").mockImplementation()
    jest.spyOn(console, "error").mockImplementation()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  test("initializes app and starts listening", async () => {
    const { start } = require("../server/app")
    await start()
    expect(mockApp.listen).toHaveBeenCalledWith(expect.anything(), "127.0.0.1", expect.any(Function))
  })

  test("handles start-up error", async () => {
    const { getStorage } = require("../server/storage/adapter")
    getStorage.mockImplementationOnce(() => { throw new Error("fatal") })
    const mockExit = jest.spyOn(process, "exit").mockImplementation(() => {})
    
    const { start } = require("../server/app")
    await start()
    
    expect(mockExit).toHaveBeenCalledWith(1)
    mockExit.mockRestore()
  })
})
