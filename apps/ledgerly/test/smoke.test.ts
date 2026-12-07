import { expect, test } from "vitest";
import { App } from "../src/App";

test("app component exists", () => {
  expect(typeof App).toBe("function");
});
