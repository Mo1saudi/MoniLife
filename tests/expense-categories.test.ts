import { it, expect } from "vitest";
import { DEFAULT_EXPENSE_CATEGORIES, addCustomCategory, availableCategories, removeCustomCategory } from "@/lib/expense-categories";

it("adds a custom category once, trimmed", () => {
  const list = addCustomCategory([], "  قهوة   الصبح ");
  expect(list).toEqual(["قهوة الصبح"]);
  expect(addCustomCategory(list, "قهوة الصبح")).toEqual(list);
  expect(addCustomCategory(list, " ")).toEqual(list);
});

it("removes a custom category", () => {
  expect(removeCustomCategory(["قهوة", "مواصلات"], "قهوة")).toEqual(["مواصلات"]);
});

it("the picker shows defaults, custom and already-used categories without duplicates", () => {
  const all = availableCategories(["قهوة"], ["طعام ومشروبات", "بقالة"]);
  expect(all).toContain("قهوة");
  expect(all).toContain("بقالة");
  expect(all.filter((entry) => entry === "طعام ومشروبات")).toHaveLength(1);
  expect(all.length).toBe(DEFAULT_EXPENSE_CATEGORIES.length + 2);
});
