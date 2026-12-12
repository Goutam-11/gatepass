import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { usePopoverPlacement } from "../lib/usePopoverPlacement";
import { CheckIcon, ChevronDownIcon } from "./icons";
import { popoverSideClass } from "./popoverSideClass";

export type SelectOption = {
  readonly value: string;
  readonly label: string;
};

export type SelectFieldProps = {
  /** The control's accessible name, and the listbox's. */
  label?: string;
  value: string;
  options: readonly SelectOption[];
  onChange(value: string): void;
  /** `Field`'s `<label htmlFor>` target, so the visible label still applies. */
  id?: string;
  "aria-label"?: string;
  /** Cloned in by `Field` when the field has an error; must reach the trigger. */
  "aria-invalid"?: boolean;
  /** Cloned in by `Field` for its hint and error text. */
  "aria-describedby"?: string;
};

function optionClass(active: boolean): string {
  return active
    ? "flex cursor-pointer items-center justify-between gap-2 rounded-[0.4375rem] bg-surface-2 px-2.5 py-1.5 text-[0.8125rem] text-ink"
    : "flex cursor-pointer items-center justify-between gap-2 rounded-[0.4375rem] px-2.5 py-1.5 text-[0.8125rem] text-ink-2";
}

/**
 * The form-shaped cousin of `FilterMenu`: a full-width `.field` trigger that
 * opens a listbox instead of the browser's native `<select>`, so a form never
 * drops an operating-system menu over the page's own surfaces. The trigger is
 * a real `<button>`; the listbox marks the current option, moves a visible
 * active row with the keyboard, and returns focus on a choice or Escape.
 *
 * `aria-invalid` and `aria-describedby` are forwarded onto the trigger because
 * `Field` clones its child to add them — the error text must describe the
 * button the way it described the select.
 */
export function SelectField({
  label,
  value,
  options,
  onChange,
  id,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: SelectFieldProps) {
  const listboxId = useId();
  const optionId = (index: number): string => `${listboxId}-option-${index}`;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLUListElement>(null);
  const placement = usePopoverPlacement(triggerRef, listboxRef, open);

  const name = ariaLabel ?? label;
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const selected = options[selectedIndex];

  function close(focusTrigger: boolean): void {
    setOpen(false);
    if (focusTrigger) {
      triggerRef.current?.focus();
    }
  }

  function openMenu(): void {
    setActiveIndex(selectedIndex);
    setOpen(true);
  }

  // Focus lands in the list; a pointer press anywhere else closes it.
  useEffect(() => {
    if (!open) {
      return;
    }

    listboxRef.current?.focus({ preventScroll: true });

    function onPointerDown(event: PointerEvent): void {
      const target = event.target;
      if (
        rootRef.current !== null &&
        target instanceof Node &&
        !rootRef.current.contains(target)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function choose(index: number): void {
    const option = options[index];
    if (option === undefined) {
      return;
    }

    onChange(option.value);
    close(true);
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLUListElement>): void {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((index) => (index + 1) % options.length);
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((index) => (index - 1 + options.length) % options.length);
        break;
      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        event.preventDefault();
        setActiveIndex(options.length - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        choose(activeIndex);
        break;
      case "Escape":
        event.preventDefault();
        // A dialog behind this popover listens for Escape on the document; the
        // list closes, the dialog it lives in must not.
        event.stopPropagation();
        close(true);
        break;
      case "Tab":
        close(false);
        break;
      default:
        break;
    }
  }

  return (
    <div ref={rootRef} className="relative w-full">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="field flex w-full items-center justify-between gap-2 text-left"
        aria-label={name}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        onClick={() => {
          if (open) {
            close(true);
          } else {
            openMenu();
          }
        }}
      >
        <span className="truncate">{selected?.label ?? label ?? value}</span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted" />
      </button>

      {open ? (
        <ul
          ref={listboxRef}
          id={listboxId}
          role="listbox"
          aria-label={name}
          tabIndex={-1}
          aria-activedescendant={optionId(activeIndex)}
          onKeyDown={handleKeyDown}
          style={{ maxHeight: placement.maxHeight }}
          className={`absolute left-0 z-40 max-h-[calc(100dvh-2rem)] w-full min-w-[7rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-[var(--radius-control)] border border-line bg-surface p-1 shadow-lift ${popoverSideClass(placement.side)}`}
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              id={optionId(index)}
              role="option"
              aria-selected={option.value === value}
              data-active={index === activeIndex}
              className={optionClass(index === activeIndex)}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(index)}
            >
              <span>{option.label}</span>
              {option.value === value ? <CheckIcon className="size-3.5" /> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
