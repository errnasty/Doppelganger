import { expect, it } from "vitest";
import { linkPictures } from "./link-pictures";

it("turns every picture into a link, and changes nothing else", () => {
  expect(linkPictures("Look! ![a](https://x.test/a.png) and [b](https://x.test) ![c][r] !![d](https://x.test/d.png)")).toBe(
    "Look! [a](https://x.test/a.png) and [b](https://x.test) [c][r] [d](https://x.test/d.png)",
  );
});
