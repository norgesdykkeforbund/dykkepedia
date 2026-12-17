import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { FactsPanel, FactsProvider } from "@/components/detail/facts-panel";

function view(page: string, editing: boolean) {
  return (
    <FactsProvider key={page}>
      <FactsPanel key={editing ? "editor" : "reader"}>
        {editing ? <input aria-label="Verft" /> : "Verft"}
      </FactsPanel>
    </FactsProvider>
  );
}

it("keeps one disclosure across read and edit, preserving a draft while folded and resetting for another page", () => {
  const { rerender } = render(view("A", false));
  const button = () => screen.getByRole("button", { name: "Fakta" });
  expect(button().getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(button());
  rerender(view("A", true));
  expect(button().getAttribute("aria-expanded")).toBe("true");
  fireEvent.change(screen.getByLabelText("Verft"), { target: { value: "Bergen" } });
  fireEvent.click(button());
  fireEvent.click(button());
  expect(screen.getByDisplayValue("Bergen")).toBeTruthy();
  expect(document.querySelectorAll("#fakta")).toHaveLength(1);
  rerender(view("A", false));
  expect(button().getAttribute("aria-expanded")).toBe("true");
  rerender(view("B", false));
  expect(button().getAttribute("aria-expanded")).toBe("false");
});
