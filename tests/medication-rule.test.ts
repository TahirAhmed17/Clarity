import { describe, expect, it } from "vitest";
import { isMedicationQuestion } from "@/server/ai/medication-handoff";

describe("medicine, supplement and dose questions never reach an AI engine", () => {
  it.each([
    "Should I increase my dose?",
    "Can I stop my statin?",
    "How many IU of vitamin D should I take each day, and do I have anaemia?",
    "How much iron should I take?",
    "Is 60,000 IU a week safe?",
    "Can I take 4000iu?",
    "How much vitamin D do I need?",
    "Should I take magnesium for sleep?",
    "Can I combine ashwagandha with my other herbs, is it safe?",
    "Is 200 µg of selenium too much?",
    "Should I take a supplement or just eat iron-rich foods?",
    "How much creatine per day?",
    "stop taking fish oil?",
    "Can I take B12 daily",
  ])("hands off: %s", (q) => expect(isMedicationQuestion(q)).toBe(true));

  it.each([
    null,
    "",
    "Give me an overview of my results",
    "Why am I tired in the afternoons?",
    "How much sleep do I need?",
    "How much water should I drink a day?",
    "How many steps should I take each day?",
    "Which foods are a good source of iron?",
    "How much calcium is in yoghurt?",
    "What does low ferritin mean?",
    "What does my vitamin D result mean?",
    "How has my cholesterol changed?",
    "Is walking daily safe?",
  ])("still answers: %s", (q) => expect(isMedicationQuestion(q)).toBe(false));
});
