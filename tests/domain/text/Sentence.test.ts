import { describe, it, expect } from "vitest";
import { sentenceAround, SENTENCE_MAX } from "../../../src/domain/text/Sentence";

describe("sentenceAround", () => {
  it("gives the sentence the command sits in, with the typed command replaced by the marked query", () => {
    const line = "It rained all night. She felt a /th::saudade for the house by the sea. Then she slept.";
    const from = line.indexOf("/th::"), to = from + "/th::saudade".length;
    expect(sentenceAround(line, from, to, "saudade")).toBe("It rained all night. She felt a ⟦saudade⟧ for the house by the sea.");
  });
  it("keeps the sentence before for context, not the ones after", () => {
    const line = "One. Two. Three is ⟦here⟧. Four.";
    const from = line.indexOf("here") - 1, to = from + 6;
    expect(sentenceAround(line, from, to, "here")).toBe("Two. Three is ⟦here⟧.");
  });
  it("works for a word picked from the text, at the very start or end of a paragraph", () => {
    expect(sentenceAround("quiet room", 0, 5, "quiet")).toBe("⟦quiet⟧ room");
    expect(sentenceAround("A room so quiet", 10, 15, "quiet")).toBe("A room so ⟦quiet⟧");
  });
  it("trims a very long sentence around the query", () => {
    const line = `${"word ".repeat(200)}quiet ${"more ".repeat(200)}`;
    const from = line.indexOf("quiet");
    const out = sentenceAround(line, from, from + 5, "quiet");
    expect(out.length).toBeLessThanOrEqual(SENTENCE_MAX + 2);
    expect(out).toContain("⟦quiet⟧");
  });
  it("drops Markdown line markers so the model reads prose", () => {
    expect(sentenceAround("> - It was quiet", 11, 16, "quiet")).toBe("It was ⟦quiet⟧");
  });
});
