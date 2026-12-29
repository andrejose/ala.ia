import { Check, ChevronDown, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { matchesSearch } from "../lib/search";
import type { Category } from "../lib/types";
import { CategoryIcon } from "./CategoryIcon";
import { errorBorder, FieldMessage, fieldBox, okBorder } from "./fields";

export interface ComboboxOption {
  value: string;
  label: string;
  /** Título que aparece antes da primeira opção do grupo */
  group?: string;
  icon?: ReactNode;
}

export const categoryOption = (category: Category, group?: string): ComboboxOption => ({
  value: category.id,
  label: category.name,
  group,
  icon: <CategoryIcon icon={category.icon} color={category.color} size="xs" />,
});

export const accountOption = ({ id, name }: { id: string; name: string }): ComboboxOption => ({ value: id, label: name });

// Campo de escolha com busca: digitar filtra a lista, as setas andam por ela e
// Enter (ou Tab, depois de digitar) escolhe. Sair sem escolher mantém o valor.
// Segue o padrão "combobox" da ARIA: o foco fica no campo e a opção ativa é
// anunciada por aria-activedescendant.
export function ComboboxField({
  id,
  label,
  value,
  options,
  onChange,
  placeholder,
  error,
  hint,
  hideLabel = false,
  action,
}: {
  id: string;
  label: string;
  value: string;
  options: ComboboxOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  hint?: string;
  /** Rótulo só para leitores de tela (ex.: um campo por linha de uma lista) */
  hideLabel?: boolean;
  /** Item fixo no fim da lista, que a busca não esconde (ex.: "Nova categoria…") */
  action?: { label: string; onSelect: () => void };
}) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  // null: nada digitado ainda, então mostra tudo
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(-1);

  const selected = options.find((o) => o.value === value);
  const visible = query?.trim() ? options.filter((o) => matchesSearch(o.label, query)) : options;
  const count = visible.length + (action ? 1 : 0);
  const optionId = (index: number) => `${id}-option-${index}`;

  function show() {
    if (open) return;
    setOpen(true);
    setActive(options.findIndex((o) => o.value === value));
  }

  function close() {
    setOpen(false);
    setQuery(null);
    setActive(-1);
  }

  function choose(index: number) {
    if (index < 0 || index >= count) return;
    close();
    if (index === visible.length) action?.onSelect();
    else if (visible[index].value !== value) onChange(visible[index].value);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return show();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (count > 0) setActive((current) => (current === -1 && step === -1 ? count - 1 : (current + step + count) % count));
    } else if (event.key === "Enter" && open) {
      // Com a lista aberta, Enter escolhe em vez de enviar o formulário
      event.preventDefault();
      choose(active);
    } else if (event.key === "Tab" && open && query?.trim() && active < visible.length) {
      choose(active);
    } else if (event.key === "Escape" && open) {
      // Fecha só a lista, não o painel em volta
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }

  return (
    <div>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1.5 block text-sm font-bold"}>
        {label}
      </label>
      <div className="relative">
        <input
          ref={input}
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? `${id}-list` : undefined}
          aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={query ?? selected?.label ?? ""}
          onChange={(event) => {
            const text = event.target.value;
            setOpen(true);
            setQuery(text);
            const first = text.trim() ? options.findIndex((o) => matchesSearch(o.label, text)) : -1;
            setActive(first === -1 ? -1 : 0);
          }}
          onClick={() => {
            // Seleciona o nome atual: digitar já troca o texto pela busca
            if (!open) input.current?.select();
            show();
          }}
          onKeyDown={handleKeyDown}
          onBlur={close}
          className={`${fieldBox} truncate pr-10 placeholder:text-muted ${error ? errorBorder : okBorder}`}
        />
        <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      </div>
      {open && (
        <Popup anchor={input} active={active}>
          <ul id={`${id}-list`} role="listbox" aria-label={label}>
            {visible.map((option, index) => (
              <Item
                key={option.value}
                id={optionId(index)}
                active={index === active}
                selected={option.value === value}
                heading={option.group !== visible[index - 1]?.group ? option.group : undefined}
                onSelect={() => choose(index)}
              >
                {option.icon}
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.value === value && <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />}
              </Item>
            ))}
            {visible.length === 0 && (
              <li role="presentation" className="px-3 py-2.5 text-sm text-muted">
                Nada encontrado{query?.trim() ? ` com “${query.trim()}”` : ""}.
              </li>
            )}
            {action && (
              <Item id={optionId(visible.length)} active={active === visible.length} selected={false} onSelect={() => choose(visible.length)}>
                <Plus className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="font-bold text-primary">{action.label}</span>
              </Item>
            )}
          </ul>
        </Popup>
      )}
      <FieldMessage id={id} error={error} hint={hint} />
    </div>
  );
}

function Item({
  id,
  active,
  selected,
  heading,
  onSelect,
  children,
}: {
  id: string;
  active: boolean;
  selected: boolean;
  heading?: string;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <>
      {heading && (
        <li role="presentation" className="px-3 pt-2 pb-1 text-xs font-bold text-muted">
          {heading}
        </li>
      )}
      <li
        id={id}
        role="option"
        aria-selected={selected}
        data-active={active || undefined}
        onClick={onSelect}
        className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-1.5 ${active ? "bg-surface-2" : "hover:bg-surface-2/60"}`}
      >
        {children}
      </li>
    </>
  );
}

const GAP = 6;
const MAX_HEIGHT = 288;

// A lista fica na camada de cima do navegador (popover), presa ao campo. Assim
// não é cortada por cartões e painéis com rolagem, nem fica atrás do <dialog>.
function Popup({ anchor, active, children }: { anchor: React.RefObject<HTMLInputElement | null>; active: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const popup = ref.current;
    if (!popup) return;
    popup.showPopover?.();

    function place() {
      if (!popup || !anchor.current) return;
      const field = anchor.current.getBoundingClientRect();
      // Com o teclado do celular aberto, só a parte visível conta
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      const below = bottom - field.bottom - GAP * 2;
      const above = field.top - top - GAP * 2;
      const up = below < Math.min(MAX_HEIGHT, 200) && above > below;
      popup.style.left = `${field.left}px`;
      popup.style.width = `${field.width}px`;
      popup.style.maxHeight = `${Math.max(96, Math.min(MAX_HEIGHT, up ? above : below))}px`;
      popup.style.top = up ? "auto" : `${field.bottom + GAP}px`;
      popup.style.bottom = up ? `${window.innerHeight - field.top + GAP}px` : "auto";
    }

    place();
    // capture: pega também a rolagem do painel em volta
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [anchor]);

  // A opção ativa pelas setas fica sempre à vista
  useEffect(() => {
    ref.current?.querySelector("[data-active]")?.scrollIntoView?.({ block: "nearest" });
  }, [active]);

  return (
    <div
      ref={ref}
      popover="manual"
      // Clicar na lista não tira o foco do campo (o blur fecharia a lista antes)
      onMouseDown={(event) => event.preventDefault()}
      className="fixed inset-auto m-0 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface p-1.5 text-base text-ink shadow-card"
    >
      {children}
    </div>
  );
}
