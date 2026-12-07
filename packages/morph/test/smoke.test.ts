import { expect, test } from "vitest";
import { MORPH_VERSION } from "../src/index";

test("sdk entry loads", () => {
  expect(MORPH_VERSION).toBe("0.0.1");
});
