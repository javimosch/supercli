"use strict";

test("loading the executor does not load vm2", () => {
  jest.isolateModules(() => {
    jest.doMock("vm2", () => { throw new Error("vm2 was loaded at startup"); });
    expect(() => require("../cli/executor")).not.toThrow();
  });
});
