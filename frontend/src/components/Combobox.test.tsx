import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ComboboxField, type ComboboxOption } from "./Combobox";

const options: ComboboxOption[] = [
  { value: "1", label: "Alimentação", group: "Despesas" },
  { value: "2", label: "Mercado", group: "Despesas" },
  { value: "3", label: "Saúde", group: "Despesas" },
  { value: "4", label: "Salário", group: "Receitas" },
];

function setup(initial = "", props: Partial<Parameters<typeof ComboboxField>[0]> = {}) {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  function Form() {
    const [value, setValue] = useState(initial);
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <ComboboxField
          id="category"
          label="Categoria"
          value={value}
          options={options}
          onChange={(next) => {
            onChange(next);
            setValue(next);
          }}
          {...props}
        />
        <button type="submit">Salvar</button>
      </form>
    );
  }
  render(<Form />);
  return { user: userEvent.setup(), field: screen.getByRole("combobox", { name: "Categoria" }), onChange, onSubmit };
}

const listed = () => within(screen.getByRole("listbox")).queryAllByRole("option").map((o) => o.textContent);

describe("Campo de escolha com busca", () => {
  it("filtra sem ligar para acentos e maiúsculas, e clicar escolhe", async () => {
    const { user, field, onChange } = setup();

    await user.click(field);
    expect(listed()).toEqual(["Alimentação", "Mercado", "Saúde", "Salário"]);
    expect(screen.getByText("Receitas")).toBeInTheDocument();

    await user.type(field, "ALIMENTACAO");
    expect(listed()).toEqual(["Alimentação"]);
    await user.click(screen.getByRole("option", { name: "Alimentação" }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith("1");
    expect(field).toHaveValue("Alimentação");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("pelo teclado: setas andam pela lista e Enter escolhe sem enviar o formulário", async () => {
    const { user, field, onChange, onSubmit } = setup();

    await user.type(field, "sa");
    expect(listed()).toEqual(["Saúde", "Salário"]);
    expect(field).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: "Saúde" }).id);
    await user.keyboard("{ArrowDown}");
    expect(field).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: "Salário" }).id);
    await user.keyboard("{Enter}");

    expect(onChange).toHaveBeenCalledExactlyOnceWith("4");
    expect(onSubmit).not.toHaveBeenCalled();
    // Com a lista fechada, Enter volta a enviar
    await user.keyboard("{Enter}");
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("Tab depois de digitar escolhe a primeira que combina", async () => {
    const { user, field, onChange } = setup();
    await user.type(field, "merc");
    await user.tab();
    expect(onChange).toHaveBeenCalledExactlyOnceWith("2");
  });

  it("sair ou apertar Esc sem escolher mantém o valor de antes", async () => {
    const { user, field, onChange } = setup("2");

    await user.click(field);
    await user.keyboard("xyz");
    expect(screen.getByText("Nada encontrado com “xyz”.")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(field).toHaveValue("Mercado");

    await user.click(field);
    await user.keyboard("sau");
    await user.click(document.body);
    expect(field).toHaveValue("Mercado");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("a ação do fim da lista continua lá mesmo sem resultado na busca", async () => {
    const onSelect = vi.fn();
    const { user, field, onChange } = setup("", { action: { label: "Nova categoria…", onSelect } });
    await user.type(field, "xyz");
    await user.click(screen.getByRole("option", { name: "Nova categoria…" }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
  });
});
