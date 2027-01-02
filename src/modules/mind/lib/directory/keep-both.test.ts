import { expect, it } from "vitest";
import { keepBoth } from "./keep-both";

const WAS = "# Trip\n\nBook the train.\n\nPack light.";

it("leaves a text alone that only one of them changed", () => {
  expect(keepBoth(WAS, WAS, `${WAS} Soon.`)).toBe(`${WAS} Soon.`);
  expect(keepBoth(WAS, `${WAS} Soon.`, WAS)).toBe(`${WAS} Soon.`);
  expect(keepBoth(WAS, "Same", "Same")).toBe("Same");
});

it("puts changes in different places where each was made", () => {
  expect(keepBoth(WAS, WAS.replace("train", "night train"), WAS.replace("light", "very light"))).toBe("# Trip\n\nBook the night train.\n\nPack very light.");
  expect(keepBoth(WAS, WAS.replace("light", "very light"), WAS.replace("train", "night train"))).toBe("# Trip\n\nBook the night train.\n\nPack very light.");
});

it("keeps what both added at the same place", () => {
  expect(keepBoth("The start.", "The start. From the phone.", "The start. From the computer.")).toBe("The start. From the computer. From the phone.");
  expect(keepBoth("", "Milk", "Eggs")).toBe("Eggs\nMilk");
});

it("has a line twice that both changed, and the rest once", () => {
  expect(keepBoth(WAS, WAS.replace("the train", "a bus"), WAS.replace("the train", "a flight"))).toBe("# Trip\n\nBook a flight.\n\nBook a bus.\n\nPack light.");
});

it("never loses a word, whatever the two did", () => {
  const words = "ab cd\nef gh\n\nij".split("");
  let seed = 7;
  const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  const edited = (mark: string) => {
    const at = random(words.length);
    return words.slice(0, at).join("") + mark + words.slice(at + random(4)).join("");
  };
  for (let i = 0; i < 2000; i++) {
    const [mine, theirs] = [edited("MINE"), edited("THEIRS")];
    const both = keepBoth(words.join(""), mine, theirs);
    expect(both).toContain("MINE");
    expect(both).toContain("THEIRS");
  }
});
