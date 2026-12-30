import { createElement, type ImgHTMLAttributes } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import MarkdownImpl from "./markdown-impl";

const draw = (children: string, components?: object) => renderToStaticMarkup(createElement(MarkdownImpl, { children, components } as never));

it("turns a picture into a link, so reading an answer loads nothing from elsewhere", () => {
  const html = draw("Before ![a chart](https://pictures.test/a.png?q=words) after ![x](javascript:alert(1)) ![][r]\n\n[r]: https://pictures.test/b.png");
  expect(html).not.toContain("<img");
  expect(html).toContain('href="https://pictures.test/a.png?q=words"');
  expect(html).toContain("a chart</a>");
  expect(html).not.toContain("javascript:");
});

it("shows pictures where the screen asks for them, as someone's own notes do", () => {
  const img = ({ src }: ImgHTMLAttributes<HTMLImageElement>) => createElement("img", { src });
  expect(draw("![a](https://pictures.test/a.png)", { img })).toContain('<img src="https://pictures.test/a.png"/>');
});
