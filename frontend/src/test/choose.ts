import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

// Escolhe uma opção num campo com busca (ComboboxField), como a pessoa faria:
// abre a lista e clica na opção
export async function choose(user: UserEvent, field: HTMLElement, option: string) {
  await user.click(field);
  await user.click(await within(await screen.findByRole("listbox")).findByRole("option", { name: option }));
}
